# Upgrade Plan: billing (20261215233057)

- **Generated**: 2026-12-16
- **HEAD Branch**: N/A
- **HEAD Commit ID**: N/A

## Available Tools

**JDKs**
- JDK 21.0.13.1: `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot\bin` (current project JDK; baseline)
- JDK 25: **<TO_BE_INSTALLED>** (required for upgrade and final validation)

**Build Tools**
- Maven Wrapper: 3.10.2 (backend wrapper; sufficient for Java 25)
- Standalone Maven: not installed; not required because the project wrapper is present

## Guidelines

> Note: You can add any specific guidelines or constraints for the upgrade process here if needed, bullet points are preferred.

## Options

- Working branch: appmod/java-upgrade-20261215233057
- Run tests before and after the upgrade: true

## Upgrade Goals

- Java runtime/build target: 25 (latest LTS as of 2026-12-16)

## Technology Stack

| Technology/Dependency | Current | Min Compatible Version | Why Incompatible |
| --------------------- | ------- | ---------------------- | ---------------- |
| Java | 21 | 25 | User requested latest LTS |
| Spring Boot parent | 4.2.0 | 4.2.0 | Supports Java 17 through 27; compatible with Java 25 |
| Maven Wrapper | 3.10.2 | 3.6.3 | Current wrapper exceeds Spring Boot 4.2's documented minimum and supports Java 25 |
| Spring Boot Maven plugin | Parent-managed by Spring Boot 4.2.0 | Current | Parent-managed; no incompatibility identified |
| Spring Boot starters (JPA, validation, MVC, H2 console and test starters) | Parent-managed by Spring Boot 4.2.0 | Current | Framework-managed versions; no Java 25 incompatibility identified |
| H2, MySQL Connector/J | Parent-managed by Spring Boot 4.2.0 | Current | Runtime drivers are framework-managed; no Java 25 incompatibility identified |

## Derived Upgrades

- Install JDK 25 and set the Maven `java.version` property to 25. Spring Boot 4.2.0 supports Java 25; no framework or dependency upgrade is required.
- Keep Maven Wrapper 3.10.2; Spring Boot 4.2.0 requires Maven 3.6.3 or later.
- No Kotlin is present; no Kotlin upgrade is needed.

## Impact Analysis

### Dependency Changes

| File | Dependency | Current | Action | Target | Reason |
|------|------------|---------|--------|--------|--------|
| None | — | — | — | — | Existing Spring Boot 4.2.0 and wrapper versions support Java 25; dependency changes are not needed. |

### Source Code Changes

| File | Location | Current | Required Change | Reason |
|------|----------|---------|-----------------|--------|
| None | — | — | — | Compatibility scan found no JDK-internal imports, reflective access to JDK internals, or removed Java APIs in application source. |

### Configuration Changes

| File | Property/Setting | Current | Required Change | Reason |
|------|------------------|---------|-----------------|--------|
| backend/pom.xml | `properties/java.version` | 21 | Change to 25 | Compile and run against the requested Java LTS. |

### CI/CD Changes

| File | Location | Current | Required Change |
|------|----------|---------|-----------------|
| None found | — | No Java version pins found outside the Maven property | None |

### Risks & Warnings

- **Runtime/environment alignment**: Build target changes do not install Java 25 on deployment hosts. **Mitigation**: Deploy/run the application with a Java 25 runtime and verify the host/container configuration outside this repository if applicable.
- **Java 25 runtime-only behavior**: Compilation and the existing context-load test cannot exercise every production integration path. **Mitigation**: Run representative deployment and database flows on Java 25 after upgrade; no reflection/internal API risk was found in source.

## Upgrade Steps

- Step 1: Setup Environment
  - **Rationale**: The target JDK is not installed; Java 25 is needed for upgrade and final verification.
  - **Changes to Make**: Install JDK 25; retain Maven Wrapper 3.10.2.
  - **Verification**: List installed JDKs; expected Java 25 is available. Wrapper is `backend/mvnw.cmd`.
- Step 2: Setup Baseline
  - **Rationale**: Establish current compilation and test pass rate using the available Java 21 JDK.
  - **Changes to Make**: No project file changes; record baseline results.
  - **Verification**: `mvnw.cmd clean compile test-compile -q` then `mvnw.cmd clean test -q`, using JDK 21; both expected to pass.
- Step 3: Set Java target to 25
  - **Rationale**: Update the sole detected Java target while keeping the already compatible Spring Boot and Maven wrapper versions.
  - **Changes to Make**: Apply the Configuration Changes entry in `backend/pom.xml`.
  - **Verification**: `mvnw.cmd clean test-compile -q`, using JDK 25; expected compilation success.
- Step 4: CVE Validation & Fix
  - **Rationale**: Validate the resolved direct dependency versions and remediate any reported known vulnerabilities.
  - **Changes to Make**: Scan resolved direct dependencies; make minimal patched-version changes only if vulnerabilities are reported.
  - **Verification**: Rescan after any fixes and compile with JDK 25; expected no unresolved fixable findings and successful compilation.
- Step 5: Final Validation
  - **Rationale**: Confirm all target goals and the full test suite on the target runtime.
  - **Changes to Make**: Resolve any test/build failures; no further changes expected if verification passes.
  - **Verification**: `mvnw.cmd clean test-compile -q` and `mvnw.cmd clean test -q`, using JDK 25; expected compile success and 100% test pass rate (or at least baseline pass rate).

> Version control is unavailable because the backend directory is not a Git repository; upgrade changes will remain uncommitted in the working directory.
