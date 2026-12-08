# Actual v0.1 implementation and test checklist

This document records the original v0.1 baseline. See the current README for the reference-style screens, additional workflows, and integration test entry point.

This document supersedes conflicting *target-state* decisions in 01–05. The implementation deliberately uses a compact catalog-driven modular monolith, JavaScript, mysql2 parameterized SQL, Node scrypt salted hashes, CSS animations, integer paise and fixed role permissions. Prisma, TypeScript, shadcn, Motion, Argon2id, a dedicated worker and typed domain-specific tables remain future architectural improvements. No external dependencies are required beyond Next, React and mysql2. No claims of exact legacy parity.

## Coverage
| Area | Current baseline | Not implemented |
|---|---|---|
| Platform | Company registration, memberships, enable/disable 29 modules | Subscription billing, global support grants, disable company UI |
| Security | Company-level scope, admin/maker/checker/viewer, sessions, CSRF, email login throttling, audit | Fine-grained permissions, branch/project scope, MFA, password reset/rotation UI, distributed rate limiting |
| Pre-sales | Leads, stage field, follow-ups, site visits, quotes | Kanban drag/drop, dedup, lead assignment, email/SMS, bulk import, automated reminders |
| Inventory | Project/tower/unit records, locked approved booking claim | Floor master, holds/expiry, price books, unit release/cancel/transfer |
| Sales | Customer records, quotations, approvals, single-unit booking | KYC upload, contracts, multiple buyers, discounts, detailed price schedule |
| Billing | Approved booking-linked demands and demand-linked receipts, aggregate bounds | Tax, installment automation, payment reconciliation, refund/reversal, printable receipt |
| Accounts | Finance register with amount and approval | Double-entry journals, trial balance, GST, AP/AR, period close, bank reconciliation |
| Procurement | Vendors, requisitions, PO register | RFQ, quote comparison, item lines, goods receipt, three-way matching |
| Stores | Movement register | Stock-on-hand ledger, warehouses, transfer, negative stock enforcement |
| Construction | Work/progress register | BOQ, budget, measurements, retention, RA bill computations |
| HR | Employees, attendance, payroll register | Leave, salary calculations, tax, payslips |
| Partner | Partner/commission registers | Commission rule engine, payouts, partner portal |
| Service | Tickets, document metadata, tasks | File attachments, messaging, SLA, external customer portal |
| Reporting | Dashboard counts and approved amounts, current-page CSV | Full MIS, filters across modules, Excel/PDF, scheduled reporting |
| Workflow | Fixed maker/checker approvals on configured registers, version checks | Multi-level workflow designer, delegation, escalation, rejection reason |

## API contract
All routes `/api/<path>`, JSON responses; POST/PATCH require matching APP_ORIGIN, JSON content-type, and X-CSRF-Token from GET /api/me (except login). Cookie crm_session is HttpOnly, SameSite Strict. Error response `{ "error": "message" }`. HTTP 401/403/404/409/429 handled as appropriate.

| Method | Route | Purpose |
|---|---|---|
| POST | login | authenticate |
| GET | me | identity, selected company, module list and CSRF |
| POST | switch | switch to authorized company |
| POST | logout | revoke session |
| GET | platform | company and entitlement list |
| POST | platform/companies | create tenant and administrator |
| POST | platform/entitlements | toggle module |
| GET/POST/PATCH | users | list/upsert/deactivate membership |
| GET | audit | latest 200 tenant audit events |
| GET | dashboard | grouped company counts and approved sums |
| GET/POST | records/:module | page list/create |
| PATCH | records/:module/:id | update with version |
| POST | records/:module/:id/action | submit/approve/reject/archive/restore |

Create body: `{ "title": "Sample", "data": { ...module fields... }, "amount": "100.00" }`. Edit also requires `version`. Action body: `{ "action": "submit", "version": 1 }`. Field configuration in lib/catalog.js. Search `?q=...&offset=0`. All mutation authorization enforced server side. Related record IDs verified by company and expected target module, backed by composite foreign keys. No caller-supplied company ID accepted for ordinary records.

## Validation performed
- `node --test tests/*.test.mjs`: six tests for catalog references, fixed role permissions, exact money parser, booking data validation, state transitions, and password/token hashing: passed.
- `node --check`: API route, DB helpers and seed script checked.
- TypeScript parser checked JSX syntax in app/page.js and app/layout.js; no parse errors.
- Legacy URL DNS resolution failed within the authoring environment. No login performed. No external records or credentials included.
- MySQL and package-install access unavailable in authoring environment; import, Next build, integration and UI tests were NOT run.

## Local acceptance tests (not yet executed)
1. `npm install`, `npm run build`, schema import, `npm run db:seed`, `npm test`, `npm run dev`.
2. Login all five demo identities; invalid password and ninth login attempt on same email should fail. Sign out and revisit API: 401. Mutate without CSRF or wrong Origin: 403.
3. Admin switches companies; use a record ID from A while in B and confirm 404 or invalid reference. Compare dashboard and CSV before/after switch. Disable a module as platform admin; direct access should return 403. Refresh UI to pick up entitlement changes.
4. Maker creates booking, submits; maker cannot approve. Checker cannot create/edit. Separate checker approves; second booking of same unit must fail even when approvals are simultaneous. Validate DB unique claim and audit rows.
5. Create two demands that together exceed booking amount; approve one, second should fail. Repeat with two receipts exceeding demand; reject stale version and simultaneous approval.
6. Admin edits record from two browser profiles; stale version should fail with 409. Archive referenced master must fail. View-only role cannot mutate. CSV cells starting with formula prefixes are escaped.
7. Test with MariaDB 10.4 and/or your exact MySQL version; check JSON and FK support, locks, UTC time, queries, browser console and responsive layout. Test backup/restore in a separate database.
8. Review accessibility (focus handling, keyboard navigation), load tests, dependency vulnerabilities, DB error redaction, login enumeration, brute force and abuse protection, session lifecycle, administrative operations and domain invariants with a qualified reviewer. Do not use on Internet or live personal/financial data until hardened.

## Deployment boundary
Local only. Use a dedicated isolated DB; no legacy imports. Production requires HTTPS, secret rotation, per-user credentials, full access controls, stronger audit immutability, restore drills, monitoring, error handling, tested migration and backup, statutory domain review, and parity signoff. No cancel/refund reversal is implemented, so approved bookings and transactions cannot be reversed via this app. Do not manually alter claims/amounts to bypass controls.
