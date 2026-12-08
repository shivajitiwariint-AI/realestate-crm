# EstateFlow 360 / CRM and ERP

Local Next.js / React / MySQL implementation using fictional demo data. The sign-in screen, menu structure, and dashboard layout were rebuilt from the authorized reference site. The original booking, receipt, inventory, project, and collection screens were inspected. The parity matrix tracks observed screens and workflows that still require comparison.

## Start on Windows (XAMPP + phpMyAdmin)

1. Install Node.js 22 LTS (or supported Node >=20.9), XAMPP, and unzip to a local folder, e.g. `E:\Demo Website\EstateFlow`.
2. Start Apache and MySQL in XAMPP. Open `http://localhost/phpmyadmin`, Import `database/schema.sql` using a local administrative database user. The script creates `realestate_crm`. Do not run it against your existing CRM database. Verify server version; XAMPP commonly bundles MariaDB.
3. In phpMyAdmin SQL tab, create a dedicated development account (replace the placeholder with your own unique password):
   ```sql
   CREATE USER 'erp_app'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_YOUR_PASSWORD';
   GRANT SELECT, INSERT, UPDATE, DELETE ON realestate_crm.* TO 'erp_app'@'127.0.0.1';
   ```
   If your local server maps loopback to localhost, configure the corresponding localhost account instead. Do not grant global privileges. Schema imports use your separate administrative account.
4. Open PowerShell in the project directory. Keep the existing `.env` if it already points to your local database.
   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   notepad .env
   npm install
   npm run db:seed
   npm test
   npm run dev
   ```
   In `.env`, set DB_USER, DB_PASSWORD, DB_PORT and SEED_PASSWORD (a new password of at least 12 characters). Keep APP_ORIGIN as `http://127.0.0.1:3000` and open exactly that URL. Do not use the legacy credentials. `npm install` requires internet on first installation; dependencies are not bundled. A lockfile will be created; retain it after verifying the build. Seed is intended only for a new demo database and does not overwrite existing accounts. Remove SEED_PASSWORD from .env after seeding.
5. Open `http://127.0.0.1:3000` in browser.

## Fictional demo logins
All use your own `SEED_PASSWORD` entered before seeding. The five demo accounts accept the email address or its prefix in the User Name field.

| Email | Role |
|---|---|
| platform@example.test | Platform admin, register companies / toggle modules |
| admin@example.test | Company admin, switch between two demo companies |
| maker@example.test | Create records and submit for approval |
| checker@example.test | Approve or reject other users' transactions |
| viewer@example.test | Read-only |

Use different browser profiles or private windows for maker/checker. Demo data contains no actual customers.

## First end-to-end demonstration

1. Sign in as company admin, inspect both companies and switch back to Demo Realty.
2. As maker, open Bookings, create a booking against Demo Customer and an available unit, enter a date and price, save and submit.
3. As checker, open Bookings and approve. Unit register marks the unit booked. A second booking cannot be approved against that same unit.
4. As maker, create a Payment Demand against the approved booking; submit, then approve as checker. Total approved demands cannot exceed the booking value.
5. Create and submit a Payment Receipt against the approved demand. Approve as checker. Approved receipts cannot exceed the demand balance. Dashboard updates approved collection totals.
6. Try self-approval, stale version, disabled module, and cross-tenant IDs as described in docs/07-Implementation-and-Testing.md.

## What is implemented
The sign-in screen and desktop navigation follow the reference layout. Dashboard panels display demand notices, pending approvals, daily sales and collections, parking, upcoming dues, and tasks using company-scoped records.

- Sales includes lead assignment and conversion, approved unit holds and quotations, bookings, transfers, cancellations, and customer handover.
- Collections includes installment scheduling, demand generation, receipt approval and reversal, demand voiding, current aging, and collection summaries by project, tower, unit, or broker.
- Parking includes project-level capacity, approved allotments and releases, and balances. Warehouse movements include approved receipts, issues and transfers with stock checks.
- Workspace controls include company onboarding and switching, roles, membership management, module entitlements, audit history and rejection reasons, paginated search, CSV export and printable reports. Amounts are stored as integer paise.

Existing companies inherit the new registers from their related module entitlements. Platform administrators can override the inherited settings. These workflows use the existing schema and apply to previously seeded databases.

The reference ERP contains hundreds of menu entries. Full parity remains open for detailed booking and applicant forms, specialized reports and printing, document handling, banking, messaging delivery, accounting, payroll, statutory calculations and other legacy workflows. The Email / SMS menu records delivery details entered by staff.

## Documentation
- docs/01-HLD.md — target high-level architecture
- docs/02-LLD.md — target low-level design, logical data model and APIs
- docs/03-Workflows.md — target business processes
- docs/04-UI-UX.md — target UI/UX design
- docs/05-Implementation.md — future delivery roadmap (commands here supersede its planning-only setup)
- docs/06-Parity-Matrix.csv — reference screen observations and remaining verification
- docs/07-Implementation-and-Testing.md — actual implementation, testing and limitations
- docs/08-Architecture-and-ERD.md — actual v0.1 architecture / Mermaid ER diagram
- database/schema.sql — executable schema for v0.1

## Verification

`npm test` runs the isolated tests and `npm run build` builds the Next.js app. The MariaDB integration script exercises approvals, record links, tenant isolation, sales, billing, parking, reports and concurrent stock approvals. Run it against a disposable seeded database with the application already running, for example `node --env-file=tests/.env.local tests/workflows.integration.mjs`.
