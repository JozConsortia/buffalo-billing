# Buffalo Business Enterprise – Stock, Quotations & Invoices

Backend: Java 21 + Spring Boot 4 (`backend/`) · Frontend: TypeScript + React + Vite (`frontend/`) · Database: MySQL

## What it does

- **Parts & Stock**: add parts with a code, price and quantity available. Each part shows **In stock**, **Low stock** (at or below its warning level) or **Out of stock**. Use **+ / − Stock** for deliveries and damaged or lost items. **History** shows every stock change and its reason.
- **Quotations**: only parts that are in stock (in the quantity quoted) can go on a quotation. A quotation does **not** take stock.
- **Invoices**: saving an invoice **takes the parts out of stock**. Editing it only moves the difference. Cancelling or deleting it puts the parts back. An invoice can't sell more than is in stock.
- **Quote → Invoice**: one click. Stock is checked and taken at that moment.
- **Service / labour lines** (not from stock) can be added to both.
- The printed A4 layout matches the original Buffalo design. Use "Save as PDF" in the print window.

## Logins and roles

On first start the system creates one super admin: username **`admin`**, password **`admin123`**. It must be changed at first login. To use a different first password, start with `--app.admin.initial-password=...`.

| | Super admin | Cashier / sales |
|---|---|---|
| Quotations & invoices (create, edit, print, mark paid, cancel, convert) | ✅ | ✅ |
| Add parts, edit parts, add/remove stock | ✅ | ✅ |
| Delete parts or documents | ✅ | ❌ |
| Users (add, disable, reset passwords) | ✅ | ❌ |
| Settings (company, banking, numbering) | ✅ | ❌ |

- The super admin adds users under **Users** and gives each one a temporary password. Each person must choose their own password at first login.
- Unticking "Account active" logs that person out immediately. Changing their role does the same.
- Documents and stock changes record who made them (the "By" column).
- The system always keeps at least one active super admin.
- Passwords are stored as BCrypt hashes.

## Running

### First time: MySQL
1. Install MySQL Server 8 and create a database user (already done on this PC – see "On this PC" below).
2. Put the database user and password in `start.bat` (`set DB_USERNAME=...`, `set DB_PASSWORD=...`).
3. Double-click **start.bat**. The `buffalo_billing` database and its tables are created automatically.
4. Open http://localhost:8080

### Without MySQL (demo)
Double-click **start-demo.bat**. It uses a local test database in `backend/data/`.

### For developers
```
cd backend  && mvnw spring-boot:run -Dspring-boot.run.profiles=dev   # API on :8080
cd frontend && npm run dev                                            # UI on :5173 (proxies /api)
cd backend  && mvnw test                                              # stock rule tests
```
`npm run build` writes the UI into `backend/src/main/resources/static`, so the backend serves everything on port 8080.

DB settings can also come from environment variables: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`.
The first admin password (used only when the database has no users) comes from `APP_ADMIN_INITIALPASSWORD`, default `admin123`.

### On this PC
MySQL 8.4 runs as the Windows service **MySQL84** from `D:\MySQL` (data in `D:\MySQL\data`).
Passwords are in `D:\MySQL\PASSWORDS.txt`. `start.bat` reads the database login from `start.local.bat` (not in Git).

## Docker

One image holds the whole system (the React UI is built into the Spring Boot app).

```
copy .env.example .env          # then set real passwords in .env
docker compose up -d --build    # app + MySQL 8.4
```
Open http://localhost:8080 and log in as `admin` with the `APP_ADMIN_PASSWORD` from `.env`
(you are asked to change it). Data lives in the `mysql-data` volume; `docker compose down`
keeps it, `docker compose down -v` deletes it.

Build the image on its own: `docker build -t buffalo-billing:1.0.0 .`

Health check: `GET /actuator/health` (also `/liveness` and `/readiness`). No other actuator
endpoints are exposed.

## Kubernetes

Manifests are in `k8s/` (namespace, MySQL StatefulSet with a 10 Gi disk, app Deployment +
Service, optional Ingress).

```
docker build -t <registry>/buffalo-billing:1.0.0 .
docker push  <registry>/buffalo-billing:1.0.0
#   -> put <registry>/buffalo-billing in k8s/kustomization.yaml (images.newName)

kubectl apply -f k8s/namespace.yaml
kubectl -n buffalo-billing create secret generic buffalo-billing-secrets \
  --from-literal=mysql-root-password='...' \
  --from-literal=db-password='...' \
  --from-literal=admin-initial-password='...'
kubectl apply -k k8s/

kubectl -n buffalo-billing get pods                       # wait for Running / Ready
kubectl -n buffalo-billing port-forward svc/billing 8080:80   # then open http://localhost:8080
```
To publish it on a web address, set the host in `k8s/ingress.yaml`, add TLS, and
uncomment it in `kustomization.yaml`.

Notes
- Keep the app at **1 replica**: logins are held in the app's memory. More replicas need the
  sticky-session settings already in `ingress.yaml`.
- Back up the database regularly, e.g.
  `kubectl -n buffalo-billing exec mysql-0 -- sh -c 'mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" buffalo_billing' > backup.sql`

## API
| Method | Path | |
|---|---|---|
| GET/POST | `/api/parts` | list (`?inStockOnly=true`) / add |
| PUT/DELETE | `/api/parts/{id}` | edit / delete |
| POST | `/api/parts/{id}/stock` | `{change, reason}` add/remove stock |
| GET | `/api/parts/{id}/movements` | stock history |
| GET/POST | `/api/documents` | list / create invoice or quote |
| GET/PUT/DELETE | `/api/documents/{id}` | |
| PATCH | `/api/documents/{id}/status` | `{status}` e.g. PAID, CANCELLED |
| POST | `/api/documents/{id}/convert` | quotation → invoice |
| GET | `/api/dashboard` | totals |
| GET/PUT | `/api/settings` | company, banking, numbering (PUT: super admin) |
| POST | `/api/auth/login` · `/api/auth/logout` | form fields `username`, `password` (session cookie + CSRF token) |
| GET / POST | `/api/auth/me` · `/api/auth/password` | current user / change own password |
| GET/POST/PUT | `/api/users`, `/api/users/{id}`, `/api/users/{id}/reset-password` | super admin only |

All `/api/**` calls except login need a logged-in user. Write calls need the `X-XSRF-TOKEN` header, copied from the `XSRF-TOKEN` cookie.

`old-version/` holds the earlier single-page version (browser storage only).
