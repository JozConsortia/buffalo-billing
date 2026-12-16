# syntax=docker/dockerfile:1
# ------------------------------------------------------------------
# Buffalo Automotive Emporium – billing system
# One image: React frontend is built and served by the Spring Boot app.
#
#   docker build -t buffalo-billing:1.0.0 .
# ------------------------------------------------------------------

# ---- 1. build the frontend (writes into backend/src/main/resources/static) ----
FROM node:22-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- 2. build the Spring Boot jar ----
FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /src/backend
COPY backend/pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY backend/src ./src
COPY --from=frontend /src/backend/src/main/resources/static ./src/main/resources/static
RUN mvn -B -q -DskipTests package \
 && cp target/billing-*.jar /app.jar

# ---- 3. small runtime image ----
FROM eclipse-temurin:21-jre-alpine
LABEL org.opencontainers.image.title="buffalo-billing" \
      org.opencontainers.image.description="Stock, quotations and invoices for Buffalo Automotive Emporium"

RUN addgroup -S app && adduser -S -G app -u 10001 app
WORKDIR /app
COPY --from=backend --chown=app:app /app.jar /app/app.jar
USER 10001

ENV TZ=Africa/Johannesburg \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -Duser.timezone=Africa/Johannesburg"

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health/liveness || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
