# Database — realestate_crm (MariaDB/MySQL)

Local database used by EstateFlow CRM. Engine: MariaDB 10.4 (XAMPP) locally, InnoDB, `utf8mb4`.
Fresh-install script: `database/schema.sql` (idempotent `CREATE ... IF NOT EXISTS`).
App connects as the dedicated `erp_app` user (DML only, no DDL); schema imports use a separate admin account.

## Tables (11)

| Table | Purpose | Key points |
|---|---|---|
| `companies` | Tenant companies + Company Master profile | `slug` UNIQUE; CompanyMaster fields: `code`, `group_name`, `address1..3`, `city`, `state`, `country`, `pin_code`, `phone`, `fax`, `email`, `website`, `ci_no`, `service_tax_no`, `pan_no`, `vat_no`, `region_state` (dropdown state), `payable_at`, `logo_url` (URL or data-URL, 145x72 logo) |
| `users` | Login accounts (incl. platform admin) | `email` UNIQUE; `password_hash` = scattered-salt scrypt (`salt:hash`, see `lib/security.js`); `platform_admin` flag |
| `memberships` | Company ↔ user access with role | PK `(company_id, user_id)`; role ENUM `admin/maker/checker/viewer`; `active` toggle |
| `entitlements` | Which modules a company may use | PK `(company_id, module)`; `enabled` flag; 41 catalog modules, backfilled for seeded companies |
| `sessions` | Hashed login sessions + CSRF | PK `token_hash`; `csrf` per session; `expires_at` (8h); cookie is HttpOnly/SameSite=Strict |
| `login_limits` | Login throttling | PK `bucket` (hash of e-mail); max 8 attempts / 15 min window |
| `records` | All 41 business registers (leads, projects, units, bookings, demands, receipts, …) | `data` JSON holds module fields; `amount_minor` = integer paise (never floats); `status` workflow draft→pending→approved/rejected, or active→archived; `maker_id`; `version` optimistic locking; UNIQUE `(company_id, id)` so other tables can FK to a record inside the same tenant |
| `record_links` | Typed references between records (e.g. booking→unit, demand→booking) | Composite FKs to `records(company_id, id)` on both sides → cross-tenant links are impossible at DB level; used for validation and report joins |
| `unit_claims` | Approved-booking unit claim | PK `(company_id, unit_id)`, UNIQUE `(company_id, booking_id)` — a unit can be claimed by only one approved booking |
| `audit_events` | Audit trail | actor, action, module, record, JSON detail (incl. rejection reasons); latest 200 shown to company admins |
| `legacy_entries` | Saved entries from the 320 generated legacy-replica pages | `page_path` (e.g. `Payment.aspx`), `company_id` (nullable for platform admin), `user_id`, `data` JSON (form fields + calculated values), index `(page_path, company_id, id)` |

## Relationships (simplified)

```mermaid
erDiagram
    companies ||--o{ memberships : grants
    users ||--o{ memberships : has
    companies ||--o{ entitlements : enables
    companies ||--o{ records : owns
    users ||--o{ records : creates
    records ||--o{ record_links : references
    records ||--o{ unit_claims : claimed_by
    users ||--o{ sessions : logs_in
    companies ||--o{ audit_events : audited
    companies ||--o{ legacy_entries : page_entries
    users ||--o{ legacy_entries : submits
```

All foreign keys are InnoDB `RESTRICT` (no implicit deletes) — test/demo cleanup must delete children
(`audit_events`, `sessions`, `entitlements`, `memberships`) before parent `companies`/`users` rows.

## Money & JSON conventions

- Amounts are stored as **integer paise** (`amount_minor` BIGINT UNSIGNED) and formatted only for display (INR).
- Module-specific fields live in `records.data` (JSON) validated by `lib/catalog.js`; frequently joined
  references are duplicated into `record_links` and enforced by composite FKs.
- `legacy_entries.data` is free-form JSON from the fetched legacy forms, validated per-field
  length/format at save time (`lib/legacy-knowledge.js` rules + server caps).

## Seed data (local demo)

`npm run db:seed` (needs `SEED_PASSWORD` ≥12 chars in `.env` for the run):
companies *Demo Realty* + *Sample Builders*, 5 demo users (platform + admin/maker/checker/viewer),
memberships, **all 41 module entitlements enabled for both companies**, and starter records
(branch, project, tower, unit, customer, …). Re-running is safe (`INSERT IGNORE` for accounts/entitlements;
records are only seeded into empty companies) and does not overwrite existing passwords.

## Existing-install migrations applied here

- `companies`: widened `name` to VARCHAR(200) and added all CompanyMaster columns (see schema.sql).
- `entitlements`: backfilled missing catalog modules for existing companies (41/company).
- `legacy_entries`: new table for replica-page entries.

## Backup (local XAMPP)

```powershell
& "C:\xampp\mysql\bin\mysqldump.exe" -h 127.0.0.1 -u root realestate_crm > backup.sql
```

## Legacy host data

The legacy website’s own database was **not** migrated: only its web login was provided, not a DB
export/dump. All pages in this app read/write this MySQL database. Migrating legacy customer/booking
data would require an export (SQL dump/CSV) from the legacy host, which can then be imported into
`records`/`companies` through the same structures above.
