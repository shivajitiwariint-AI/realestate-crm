# Implementation roadmap and quality gates
> Target-state design (not all implemented). See 07-Implementation-and-Testing.md and 08-Architecture-and-ERD.md for the actual v0.1 source and limitations.

## Gate 0 — authorized discovery and signoff
Capture module menu per role and per enabled company, each screen and submenu, filters, columns, fields/types/defaults/mandatory rules, action buttons, statuses, allowed transitions, approvals, calculations, validation, error paths, import templates, export formats and printed reports. Prefer sanitized screenshots/screen recordings and sample documents; never upload live PII or passwords. Use a read-only temporary account over HTTPS if interactive review is available. Do not submit live business transactions. Obtain permitted exports or schema documentation only from an authorized administrator. For every feature fill 06-Parity-Matrix.csv with evidence, entitlement, priority, test ID and verification. Signoff required before claiming full parity.

## Delivery phases (sequence, not time promises)
1. Foundation: Next.js setup, DB compatibility check, migrations, platform admin, company onboarding, roles, sessions, scopes, entitlements, audit, UI shell and CI.
2. Pre-sales: masters, leads, assignment, follow-ups, visits, import, Kanban, inventory hierarchy, pricing and hold.
3. Sales/post-sales: quote, booking, KYC, plans, agreement, cancellation/transfer, demand and receipts.
4. Finance: chart of accounts, journal rules, receivable/payable, reconciliation, reports, accounting signoff; basic posting kernel is required before phase 3 receipts go live.
5. Purchase and stores: vendors, requisitions, RFQs, PO, GRN, stock, returns and three-way matching.
6. Construction: WBS, BOQ, budgets, work orders, measurements, RA bills, retention and progress.
7. HR, payroll, broker, customer and partner portals; statutory signoff as applicable.
8. Parity closure: outstanding forms/reports, import/migration reconciliation, permissions review, load testing, restore drill, UAT per role and release checklist.

Each phase must include migration, seeded fictional records, service/API tests, permission and cross-tenant tests, UI states, audit, docs, acceptance demo and rollback/roll-forward notes. No placeholder buttons presented as implemented.

## Local setup for future implementation
Install supported Node.js LTS, Git and XAMPP. Verify actual engine with SELECT VERSION(); XAMPP may include MariaDB rather than Oracle MySQL. Confirm ORM supports exact server version and transaction/index requirements; if not, upgrade local DB or select compatible driver. Start database, use phpMyAdmin to create utf8mb4 database and dedicated local user with least privilege (separate migration user). Bind to loopback. Example environment (placeholder only):
```
DATABASE_URL=mysql://erp_app:REPLACE_WITH_LOCAL_SECRET@127.0.0.1:3306/realestate_erp
APP_URL=http://localhost:3000
PRIVATE_UPLOAD_DIR=./private-data
```
Future app commands after code exists: npm ci; npm run db:migrate; npm run db:seed; npm run dev; npm run worker. These commands are not runnable from this design package. Create first platform admin via interactive secure bootstrap, not static shared credentials. Separate dev/test/prod DB. Do not store credentials in Git. Test backup with mysqldump or mariadb-dump appropriate to installed engine, plus private documents. Never restore over live data without verified backup and authorization.

## Critical acceptance matrix
| Test | Expected |
|---|---|
| TEN-01: company A user requests company B ID via API/export/file | No data leak, no mutation |
| TEN-02: switch company while request pending | Stale result discarded; permission recalculated |
| RBAC-01: disabled module or revoked role | Server denies action, including background export |
| WF-01: maker attempts own approval | Denied and audited |
| WF-02: two checkers simultaneously act on same step | One valid transition, other conflict |
| SALES-01: concurrent booking same unit | Exactly one active claim; other 409 |
| SALES-02: hold expiry racing approval | No release of confirmed booking |
| FIN-01: duplicate receipt or job retry | One posting; same idempotent response |
| FIN-02: over-allocation, unbalanced or closed-period posting | Transaction rolled back |
| FIN-03: approved cancellation with payment | Traceable reversal/refund and balance reconciliation |
| STOCK-01: concurrent issue exceeds stock | No negative stock, one conflict |
| CON-01: duplicate measurement on RA bills | Reject duplicate billing |
| SEC-01: CSRF, forged tenant, SQL injection, unauthorized file | Denied; no PII leakage |
| SEC-02: spreadsheet formula injection in export | Values safely escaped |
| OPS-01: crash after business commit before job completion | Outbox resumes; no duplicate effects |
| OPS-02: restore DB and private documents | Reconcile counts, hashes, trial balance, access permissions |
| UI-01: keyboard / reduced motion / mobile / slow API | Usable and honest loading/error states |

## Pending decisions
Exact legacy menu and workflows; company/branch structure; active users and volumes; database engine/version; required Indian tax, RERA and payroll rules with professional review; document retention; reporting/numbering; import formats; integrations and hosted environment; whether rental/leasing or facility management is in scope. Do not assume these from the vendor marketing material.
