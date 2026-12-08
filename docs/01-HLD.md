# High-level design (HLD)
> Target-state design (not all implemented). See 07-Implementation-and-Testing.md and 08-Architecture-and-ERD.md for the actual v0.1 source and limitations.

## 1. Goals and boundaries
A multi-company real estate CRM/ERP serving developers, builders and their sales, finance, purchasing, construction and service teams. Independent UI and code, with business capability parity as a future acceptance goal. Start local; preserve migration path to hosted deployment. No paid dependency or Docker needed locally. Out of scope for v0.1: production go-live, copying legacy records, verified statutory filings, native mobile apps, external payment integrations. Optional features remain behind entitlements.

## 2. Architecture decisions
| Decision | Choice | Rationale / tradeoff |
|---|---|---|
| ADR-01 | Next.js 16 App Router + TypeScript modular monolith | Fast local development, ACID across modules; module boundaries must be enforced |
| ADR-02 | MySQL/InnoDB, managed via phpMyAdmin; Prisma after server compatibility test | Relational finance, foreign keys, transactions; shared DB needs tenant guards |
| ADR-03 | Opaque sessions, Argon2id, CSRF, server-side permissions | Revocable access, immediate permission changes; session lookup overhead |
| ADR-04 | MySQL transactional outbox + separate Node worker | No Redis dependency; poll with backoff, add queue broker only when needed |
| ADR-05 | Local private file storage outside public web root | No cloud costs; backup and authorization mandatory |
| ADR-06 | Tailwind, shadcn/ui, Motion, TanStack Table, Recharts | Consistent and accessible rich UI; use animations sparingly |

```mermaid
flowchart TD
 U[Staff / Admin / External portals] --> W[Next.js application]
 W --> A[API: session, tenant, entitlement, permission, validation]
 A --> D[Domain modules]
 D --> R[Repositories and transaction boundary]
 R --> DB[(MySQL / InnoDB)]
 D --> FS[Private file service]
 DB --> J[Node background worker]
 J --> DB
 J --> FS
 DBA[phpMyAdmin: local DB administration] --> DB
```

## 3. Module map
| Module | Core functions | Principal dependencies |
|---|---|---|
| Platform | Company onboarding, subscriptions/entitlements, activation, support audit | Identity |
| Organization | Branch, department, project scopes, fiscal years, numbering | Platform |
| Identity | Users, memberships, roles, permissions, session management | Organization |
| Masters | Source, stage, tax, charge, payment modes, document templates | Organization |
| CRM | Leads, imports, assignment, deduplication, follow-ups, visits, opportunities | Identity, masters |
| Projects / inventory | Sites, towers, floors, units, price books, availability, holds | Organization |
| Sales | Quotes, discounts, booking, cancellation, unit transfer | CRM, inventory, approval |
| Post-sales | Customer profile, KYC, allotment, agreement, schedule, possession | Sales, documents |
| Collections | Demands, receipts, allocation, overdue, refunds, reconciliation | Post-sales, finance |
| Finance | Chart of accounts, journals, vouchers, AP/AR, period close, reporting | Collections, procurement |
| Procurement | Requisition, RFQ, quote comparison, PO, vendor returns | Inventory, approval |
| Stores | Item master, GRN, stock movements, adjustments, site transfers | Procurement |
| Construction | WBS, BOQ, budgets, work orders, progress, measurement, RA bills | Projects, finance |
| Vendors | Supplier/contractor onboarding, compliance, performance | Documents |
| HR | Employees, attendance, leave, payroll drafts and approvals | Organization, finance |
| Partners | Broker onboarding, attribution, commission eligibility, payout | Sales, finance |
| Service | Tickets, assignment, SLA, escalation, resolution | Customers |
| External portals | Customer and partner self-service, scoped documents | Sales, collections, service |
| Workflow | Versioned rules, sequential approval, escalation, delegation | Identity |
| Shared | Notifications, audit, imports, exports, search, document access | All modules |
| Analytics | Funnel, inventory, aging, budget, procurement, finance | Authorized read models |

## 4. Tenant model and trust boundaries
Company is the tenant. A global identity may belong to multiple companies via membership; roles are company-specific, and branch/project access is explicit. Company switch checks active membership and rotates session tenant context; clear cached data and cancel stale UI requests. Every business row carries non-null company_id. Composite foreign keys bind related rows to the same company. Repository methods require trusted tenant context; no implicit global queries or client-provided tenant authority. Unique business keys include company_id and applicable fiscal year/project. Super admin manages companies without default access to operational records; audited, time-limited, approved support access only. Consolidated reports require explicit authorization per included company. Customers/partners have separate resource ownership guards. For stronger regulatory separation use separate DB deployments in future.

## 5. Cross-cutting quality targets (proposed, not measured)
- Initial load: p95 API list < 500 ms under 100 concurrent representative users on agreed reference hardware, excluding exports. Validate with measured seeded data; revise capacity targets before signoff.
- Pagination default 25, max 100; keyset for deep ordered lists; indexes on company_id + common filters. Cache only tenant/user/permission scoped data; private no-store for sensitive data.
- Critical transactions: atomic business change + audit + outbox; idempotency for money and booking; decimal math; deadlock retry bounded with jitter.
- Jobs: at-least-once delivery, idempotent handlers, lease/heartbeat, retries, dead-letter review; exports and imports chunked.
- Production targets for discussion: 99.9% availability, RPO 24h or better, RTO 4h or better. Local machine cannot guarantee these. Backup database and documents together; test restoration.
- Observability: request ID, sanitized structured logs, latency, job lag, failed approvals, DB connection metrics, slow queries and alerts. Never log passwords, tokens, sensitive documents or payment details.

## 6. Deployment topology
Local: browser -> localhost:3000 Node app -> 127.0.0.1:3306 MySQL/MariaDB (actual port configurable). Worker is a separate process. phpMyAdmin is admin-only; app uses dedicated DB user, never root. Store environment in ignored .env.local and local private files outside public. Production: HTTPS reverse proxy, app instances, supervised workers, private DB, encrypted backup and private object store if needed. No public phpMyAdmin. CI uses disposable DB with production-compatible version. Migrations are reviewed, backup before deploy; expand/contract and roll forward on data changes.
