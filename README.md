# Buffalo Business Enterprise – Stock, Quotations & Invoices

Stock, quotations and invoices for **Buffalo Business Enterprise (Pty) Ltd T/A Buffalo Automotive Emporium**.

🌐 **Live system: [buffalo-billing.onrender.com](https://buffalo-billing.onrender.com)**

| | |
|---|---|
| Backend | Java 21 + Spring Boot 4 (`backend/`) |
| Frontend | TypeScript + React + Vite (`frontend/`), built into the backend |
| Database | **Supabase** (PostgreSQL) in production · MySQL or a local test database also work |
| Hosting | **Render** (Docker), set up by `render.yaml` |

## What it does

- **Parts & Stock**
  - Add parts with a price and quantity available. Each part shows **In stock**, **Low stock** (at or below its warning level) or **Out of stock**.
  - **Part numbers are generated automatically** from the name: *Service kit* → `SK-001`, `SK-002` …; *Gear lever knob* → `GLK-001`. A number is never handed out twice, even after a part is deleted.
  - Use **+ / − Stock** for deliveries and for damaged or lost items. **History** shows every stock change, who made it and why.
  - **Import a price list** from a CSV file (up to 2000 parts at a time).
- **Quotations**
  - Numbered **Q0001, Q0002 …** (a new database starts at Q0001).
  - Only parts that are in stock, in the quantity quoted, can go on a quotation.
  - A quotation does **not** take stock. It has a **Valid until** date.
- **Invoices**
  - Numbered **0001, 0002 …** (a new database starts at 0001).
  - Invoices have **no due date**.
  - Saving an invoice **takes the parts out of stock**. Editing it moves only the difference, and cancelling or deleting it puts the parts back. An invoice can't sell more than is in stock.
  - **Payments**: record full or part payments. The invoice shows *Unpaid*, *Part paid* or *Paid* and the amount outstanding.
- **Quote → Invoice** in one click. Stock is checked and taken at that moment.
- **Service and labour lines** (not from stock), a **discount**, and **VAT** (added on top or included) can be used on both.
- **One button bar**: when you open a quotation or invoice, every action is in the bar at the bottom of the form: **Save**, **Print**, **Download PDF**, **Clear form**, and **Convert to invoice** or **Cancel invoice**.
  - **Print** prints it on paper. **Download PDF** saves an A4 PDF file, for example `Invoice 0001 - Customer.pdf`. Both look exactly like the original Buffalo design.
  - If you have changed something and not saved it, these buttons read **Save & print** and **Save & download PDF**. They save first, so the paper or file always matches what is stored.
- **Company details on every printout**: letterhead, phone (**065 708 3067**), email (**info@bautomotive.co.za**), address and Capitec banking details. A super admin changes them under **Settings**.
- **Dashboard**: shows outstanding money, money received this month, invoiced this month, open quotations and a sales chart.

## Logins and roles

On first start (an empty database) the system creates one super admin, username **`admin`**. The first password comes from `APP_ADMIN_INITIALPASSWORD` and is `admin123` if that isn't set. It **must be changed at first login**.

| | Super admin | Cashier / sales |
|---|---|---|
| Quotations & invoices (create, edit, print, PDF, payments, cancel, convert) | ✅ | ✅ |
| Add parts, edit parts, add/remove stock | ✅ | ✅ |
| Delete parts or documents | ✅ | ❌ |
| Users (add, disable, reset passwords) | ✅ | ❌ |
| Settings (company, banking, numbering, logo) | ✅ | ❌ |

- The super admin adds users under **Users** and gives each one a temporary password. Each person must choose their own password at first login.
- Unticking **Account active** logs that person out immediately. Changing their role does the same.
- Documents and stock changes record who made them (the **By** column).
- The system always keeps at least one active super admin.
- Passwords are stored as BCrypt hashes.

## Production: Supabase + Render

The live system runs on **Render** and keeps its data in **Supabase**. Every push to `main` redeploys it automatically.

### Database settings
The app reads its database from environment variables:

| Variable | Supabase value |
|---|---|
| `DB_URL` | `jdbc:postgresql://<pooler-host>:5432/postgres?sslmode=require` (Supabase → Connect → **Session pooler** → JDBC) |
| `DB_USERNAME` | `postgres.<project-ref>` |
| `DB_PASSWORD` | the Supabase database password |
| `DB_POOL_SIZE` | `5` |

The tables are created automatically on first start.

### Deploying to Render
1. In Render: **New → Blueprint** → pick this repository. Render reads `render.yaml`, which sets up a Docker web service in Frankfurt.
2. Enter `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` when Render asks for them.
3. Click **Deploy Blueprint**. The first build takes 5–10 minutes.

Notes
- On Render's **free** plan the app sleeps after 15 minutes without visitors. The next visit then takes about a minute. The **Starter** plan keeps it always on.
- A free Supabase project pauses after about a week without use.
- **Never put passwords in files in this repository.** Use Render's environment settings, or the local files below, which Git ignores.

## Running on a PC

### Windows (start.bat)
1. To use Supabase, copy `supabase.local.example.bat` to **`supabase.local.bat`** and fill in the password. To use a local MySQL instead, put `set DB_USERNAME=...` and `set DB_PASSWORD=...` in **`start.local.bat`**. Both files stay on the PC: they are in `.gitignore`.
2. Double-click **start.bat**. It builds the frontend, starts the backend and opens http://localhost:8080.

### Without a database server (demo)
Double-click **start-demo.bat**. It uses a local test database in `backend/data/`.

### For developers
```
cd backend  && mvnw spring-boot:run -Dspring-boot.run.profiles=dev   # API on :8080
cd frontend && npm run dev                                            # UI on :5173 (proxies /api)
cd backend  && mvnw test                                              # 25 tests: stock rules, security, startup
cd frontend && npx tsc -b && npm run lint                             # type check + lint (both clean, no warnings)
```
`npm run build` writes the UI into `backend/src/main/resources/static`, so the backend serves everything on port 8080. Without `DB_URL` the app uses MySQL on `localhost:3306/buffalo_billing`.

### Moving data from MySQL to Supabase
`tools/supabase-migrate/` copies every table from MySQL to Supabase and checks the row counts:
```
cd tools/supabase-migrate
npm install
node migrate.mjs          # dry run: only counts rows
node migrate.mjs --go     # empties the Supabase tables, then copies everything
```
It reads `MYSQL_*` and `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` from the environment.

## Docker

One image holds the whole system (the React UI is built into the Spring Boot app).

```
docker build -t buffalo-billing:1.0.0 .
docker run -p 8080:8080 -e DB_URL=... -e DB_USERNAME=... -e DB_PASSWORD=... buffalo-billing:1.0.0
```

With a local MySQL instead:
```
copy .env.example .env          # then set real passwords in .env
docker compose up -d --build    # app + MySQL 8.4
```

Health check: `GET /actuator/health` (also `/liveness` and `/readiness`). No other actuator endpoints are exposed.

## Kubernetes

Manifests are in `k8s/` (namespace, MySQL StatefulSet with a 10 Gi disk, app Deployment + Service, optional Ingress).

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

kubectl -n buffalo-billing get pods                           # wait for Running / Ready
kubectl -n buffalo-billing port-forward svc/billing 8080:80   # then open http://localhost:8080
```
To publish it on a web address, set the host in `k8s/ingress.yaml`, add TLS, and uncomment it in `kustomization.yaml`.

Keep the app at **1 replica**: logins are held in the app's memory. More replicas need the sticky-session settings already in `ingress.yaml`.

## API

| Method | Path | |
|---|---|---|
| GET/POST | `/api/parts` | list (`?inStockOnly=true`) / add |
| GET | `/api/parts/names` · `/api/parts/next-number?name=` | part names for the drop-down / preview of the next part number |
| POST | `/api/parts/price-list` | import parts from a price list |
| GET/PUT/DELETE | `/api/parts/{id}` | view / edit / delete |
| POST | `/api/parts/{id}/stock` | `{change, reason}` add/remove stock |
| GET | `/api/parts/{id}/movements` | stock history |
| GET/POST | `/api/documents` | list / create invoice or quotation |
| GET/PUT/DELETE | `/api/documents/{id}` | |
| PATCH | `/api/documents/{id}/status` | `{status}`, e.g. CANCELLED |
| POST | `/api/documents/{id}/convert` | quotation → invoice |
| POST/DELETE | `/api/documents/{id}/payments`, `/api/documents/{id}/payments/{paymentId}` | record / remove a payment |
| GET | `/api/dashboard` | totals |
| GET/PUT | `/api/settings` | company, banking, numbering, logo (PUT: super admin) |
| POST | `/api/auth/login` · `/api/auth/logout` | form fields `username`, `password` (session cookie) |
| GET | `/api/auth/csrf` · `/api/auth/me` | CSRF token / current user |
| POST | `/api/auth/password` | change own password |
| GET/POST/PUT | `/api/users`, `/api/users/{id}`, `/api/users/{id}/reset-password` | super admin only |

All `/api/**` calls except login need a logged-in user. Write calls need the `X-XSRF-TOKEN` header, copied from the `XSRF-TOKEN` cookie.

`old-version/` holds the earlier single-page version (browser storage only).
