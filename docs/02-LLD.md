# Low-level design (LLD)
> Target-state design (not all implemented). See 07-Implementation-and-Testing.md and 08-Architecture-and-ERD.md for the actual v0.1 source and limitations.

## 1. Code organization
```
src/app/(auth)/login/page.tsx
src/app/(workspace)/[companySlug]/{dashboard,crm,projects,sales,collections,finance,purchase,stores,construction,hr,partners,service,reports,settings}/
src/app/(platform)/platform/
src/app/(external)/portal/
src/app/api/v1/...
src/modules/<domain>/{domain,application,infrastructure,validation,ui,tests}/
src/shared/{auth,tenancy,db,errors,audit,outbox,files,permissions,money}/
prisma/{schema.prisma,migrations,seed.ts}
workers/{main.ts,handlers/}
tests/{integration,e2e,fixtures}/
```
Route -> session + tenant context -> entitlement -> permission + resource scope -> Zod DTO -> application service -> domain invariant -> repository transaction -> sanitized response. No direct DB access from React components. Server actions, if used, have identical guards. Browser routes and module visibility are not security boundaries. Dependency cycles prohibited; cross-domain access via service interfaces and events.

## 2. Logical schema catalog
Naming: singular conceptual groups below, plural snake_case physical tables. Default id BIGINT UNSIGNED, company_id BIGINT UNSIGNED on every tenant row, created_at/updated_at UTC, created_by where relevant, version INT for optimistic updates. External IDs can be separate UUIDs; never rely on unpredictability for access. Money DECIMAL(18,2), quantities DECIMAL(18,4), rates DECIMAL(12,6), currency CHAR(3), business dates DATE. Use soft archive only for non-posted records where appropriate; financial postings immutable. All referenced tenant parents expose UNIQUE(company_id,id); children use composite FK(company_id,parent_id). Explicitly scope bridge tables as well. Field lists are logical, not complete executable DDL.

| Domain | Tables and important fields |
|---|---|
| Platform | companies(id,slug,status,timezone,currency); modules(code); company_modules(company_id,module_code,enabled); platform_roles; platform_user_roles; support_grants(company_id,actor_id,expires_at,reason) |
| Identity | users(email,normalized_email,password_hash,status); memberships(company_id,user_id,status); roles(company_id,code); permissions(code); role_permissions; membership_roles; membership_branches; membership_projects; sessions(token_hash,user_id,active_company_id,expires_at,revoked_at,csrf_secret_hash); password_reset_tokens |
| Organization | branches(code,name); departments(branch_id,name); fiscal_years(start_date,end_date,status); document_sequences(fiscal_year_id,document_type,next_no); company_settings; lookup_values |
| CRM | leads(owner_membership_id,branch_id,source_id,stage,phone,email,version); lead_stage_history; lead_notes; followups(lead_id,due_at,status); site_visits(lead_id,project_id,scheduled_at,status); opportunities(lead_id,value,stage); lead_assignments; campaigns |
| Projects | projects(branch_id,code,name,registration_ref); towers(project_id,code); floors(tower_id,number); units(floor_id,unit_no,area,status,version); unit_types; price_books(project_id,valid_from,valid_to); price_book_items(price_book_id,unit_id,base_price); active_unit_claims(unit_id,claim_type,booking_id nullable,expires_at nullable) |
| Sales | quotes(lead_id,unit_id,price_snapshot,status); quote_lines; bookings(customer_id,unit_id,booking_no,status,total,currency); booking_price_lines; booking_status_history; booking_cancellations; unit_transfers; customer_profiles; customer_contacts; booking_customers |
| Post-sales | allotments(booking_id,status); agreements(booking_id,version,status); payment_plans; payment_plan_items; booking_installments(booking_id,due_date,amount,status); possession_requests; handovers; customer_service_tickets; ticket_messages |
| Billing | demands(booking_id,document_no,status,due_date,total); demand_lines(demand_id,installment_id,charge_code,net,tax); receipts(customer_id,receipt_no,amount,status,external_ref); receipt_allocations(receipt_id,demand_id,amount); refunds; credit_notes; credit_note_lines; bank_reconciliations |
| Finance | accounts(code,type,parent_id); journal_headers(fiscal_year_id,source_type,source_id,status,posting_date); journal_lines(journal_id,account_id,debit,credit); accounting_periods; tax_rules(effective_from,effective_to,rate); bank_accounts; vendor_bills; vendor_bill_lines; vendor_payments; bank_statement_lines |
| Purchasing | vendors(code,status); purchase_requisitions; purchase_requisition_lines; rfqs; rfq_lines; vendor_quotes; vendor_quote_lines; purchase_orders(vendor_id,status,total); purchase_order_lines(po_id,item_id,qty,price); goods_receipts(po_id,status); goods_receipt_lines; purchase_returns |
| Stores | items(sku,uom); warehouses(project_id); stock_balances(warehouse_id,item_id,on_hand,reserved); stock_movements(warehouse_id,item_id,qty_delta,source_type,source_id); stock_transfers; stock_transfer_lines; stock_adjustments |
| Construction | work_packages(project_id,parent_id); boq_items(work_package_id,qty,rate); budgets; budget_lines; work_orders(vendor_id,project_id,status); work_order_lines; measurements(work_order_line_id,qty,status); progress_reports; ra_bills(work_order_id,status); ra_bill_lines; retention_entries |
| HR | employees(branch_id,membership_id nullable); attendance(employee_id,work_date); leave_requests; salary_structures; salary_components; payroll_runs(period,status); payroll_entries; payslips |
| Partner | partners(status); partner_memberships; partner_leads(partner_id,lead_id); commission_rules(effective_from,rate); commission_entries(partner_id,booking_id,status,amount); commission_payouts |
| Workflow | workflow_definitions(entity_type,version,status); workflow_steps(definition_id,step_no,role_id,threshold_min,threshold_max); approval_requests(entity_type,entity_id,definition_id,status,maker_id,current_step,entity_version); approval_actions(request_id,step_no,actor_id,decision,reason); delegations |
| Shared | documents(storage_key,sha256,media_type,size,status); document_links(document_id,entity_type,entity_id); notifications; audit_events(actor_id,action,entity_type,entity_id,request_id,redacted_diff); outbox_events(event_type,payload,status,next_run_at,lease_until,attempts); idempotency_keys(actor_id,operation,key_hash,request_hash,response_ref); import_jobs; export_jobs; job_attempts |

Polymorphic entity references require explicit domain validation in the same transaction (or typed link tables where stronger FK guarantees are required). Financial numbers unique by company, type and fiscal year; stock balance unique by company/warehouse/item; active unit claims unique(company_id,unit_id); source posting unique(company_id,source_type,source_id,posting_kind). Index examples: leads(company_id,owner_membership_id,stage,updated_at,id), followups(company_id,status,due_at), demands(company_id,status,due_date), audit_events(company_id,created_at,id), outbox_events(status,next_run_at,lease_until,id). Ensure foreign-key field types and collations match. Verify schema against exact local engine version before migration.

```mermaid
erDiagram
 COMPANIES ||--o{ MEMBERSHIPS : has
 USERS ||--o{ MEMBERSHIPS : joins
 COMPANIES ||--o{ PROJECTS : owns
 PROJECTS ||--o{ TOWERS : has
 TOWERS ||--o{ FLOORS : has
 FLOORS ||--o{ UNITS : has
 UNITS ||--o| ACTIVE_UNIT_CLAIMS : restricts
 LEADS ||--o{ FOLLOWUPS : schedules
 CUSTOMER_PROFILES ||--o{ BOOKINGS : makes
 UNITS ||--o{ BOOKINGS : history
 BOOKINGS ||--o{ BOOKING_INSTALLMENTS : schedules
 BOOKINGS ||--o{ DEMANDS : generates
 DEMANDS ||--o{ RECEIPT_ALLOCATIONS : receives
 RECEIPTS ||--o{ RECEIPT_ALLOCATIONS : allocates
 JOURNAL_HEADERS ||--|{ JOURNAL_LINES : contains
 ACCOUNTS ||--o{ JOURNAL_LINES : posts
```

## 3. API contracts (proposed)
All under /api/v1. Tenant from validated session, not request body. Lists return {items,nextCursor}; errors {code,message,requestId,fieldErrors?}. 401 unauthenticated; 403 disallowed action; 404 inaccessible resource; 409 conflicting version/state/idempotency; 422 invalid business input; 429 throttled. No GET mutation. PATCH requires version or If-Match. Sensitive operations require explicit permission and audit.

| Method / path | Contract / guard |
|---|---|
| POST /auth/login | email,password; rotate session, throttle; no user enumeration |
| POST /auth/switch-company | companyId; active membership; rotate context and CSRF |
| POST /auth/logout | revoke current session |
| POST /platform/companies | platform.company.create; create admin invitation transactionally |
| GET /me/permissions | current entitlement and role scope |
| GET,POST /leads | crm.lead.read/create; scoped filters; normalized duplicate warning |
| PATCH /leads/:id | crm.lead.update + owner/project scope + version |
| POST /leads/:id/assign | crm.lead.assign; eligible target membership |
| POST /leads/:id/followups | crm.followup.create; dueAt, notes |
| GET /projects/:id/units | inventory.read; scoped status filter |
| POST /units/:id/hold | inventory.hold; expiry, idempotency |
| POST /bookings | sales.booking.create; unitId, customerId, quoteId; idempotency |
| POST /bookings/:id/submit | sales.booking.submit; lock validated version |
| POST /bookings/:id/cancel | sales.booking.cancel; reason, approval policy |
| POST /bookings/:id/demands | collections.demand.create; installmentIds; idempotency |
| POST /receipts | collections.receipt.create; amount, allocations, reference; idempotency |
| POST /receipts/:id/post | finance.receipt.post; balanced journal + allocation |
| POST /receipts/:id/reverse | finance.receipt.reverse; approval + reversing journal |
| POST /purchase-requisitions | purchase.request.create |
| POST /purchase-orders | purchase.order.create; selected vendor quote |
| POST /goods-receipts | stores.grn.create; validate remaining PO quantities |
| POST /stock-transfers | stores.transfer.create; stock lock |
| POST /work-orders | construction.workorder.create; budget validation |
| POST /ra-bills | construction.bill.create; approved measurements |
| POST /approvals/:id/actions | workflow.approve/reject; actor, step, version, reason |
| POST /documents | authorized upload; size/MIME/extension/content checks |
| GET /documents/:id/download | document and parent resource guard |
| POST /reports/exports | report-specific permission and saved scope; async job |
| GET /jobs/:id | ownership + current permissions |

## 4. Transaction design: booking
1. Begin transaction, verify tenant and membership. Lock unit row by company/id FOR UPDATE; validate state, active hold owner and expiry. All claim creators and expiry jobs follow same lock order.
2. Resolve idempotency key, check request hash. Validate quote version, customer ownership, effective price, discount approval and fiscal numbering.
3. Create booking + price snapshot + claim (unique tenant/unit); update unit status and version; record audit and outbox. Commit. On duplicate claim return 409; on transient deadlock retry bounded. Never hold DB locks across external calls. Approval revalidates current version; rejection/cancellation releases claim only in approved transition. Expiry worker cannot release booked units.

## 5. Transaction design: finance
Lock affected demands in ascending ID and validate available balance; check duplicate receipt references and idempotency. Post receipt, allocations, balanced journal lines, audit and outbox in one transaction. Sum debits equals credits; amount and allocations nonnegative, allocated total <= receipt amount; handle remaining amount as unapplied credit. Closed periods reject postings; reversals use approved opposite entries in open period, not mutation/deletion. Reconcile bank and AR control balances. Currency, rounding, GST/TDS, revenue recognition and statutory reporting require accountant-approved rules. Do not hardcode a tax rate.

## 6. Permission and security model
Permission convention module.resource.action. Example roles: platform admin (platform only), company admin, sales manager, sales executive (own/team), finance maker, finance checker, purchase officer, store keeper, site engineer, HR, auditor (read-only), customer, partner. Deny by default; check membership status, module entitlement, permission, branch/project scope and object ownership for every read/write/download/export. No self-approval; separation of duties, versioned workflow; changing approved fields requires new approval. Revocation invalidates active access and exports; long jobs recheck before running and downloading.

Session: cryptographically random token; only hash stored; HttpOnly SameSite cookie, Secure over HTTPS, local development exception only; CSRF token bound to session + Origin validation; idle/absolute expiry; revoke on reset or suspicious access. MFA for privileged roles before production. Rate-limit by user/IP and operation. Parameterized queries; allowlist sort columns; escape exports against formula injection; validate uploads and scan before external use. Sensitive data minimized and encrypted in transit/at rest in production. Store documents outside public; deny traversal and executable uploads. Audit append-only application writes; production tamper-resistant sink. Backup access restricted. Never use real credentials or customer data in tests.

## 7. Worker contract
Claim due jobs with atomic lease update in transaction (use engine-compatible locking); process after commit. Lease heartbeat, attempt counter, exponential backoff, dead-letter state; idempotent handler keyed by event ID. Events include booking.confirmed, demand.posted, receipt.posted, purchase.approved, approval.requested. No promise of exactly-once delivery. Jobs use stored tenant and authorized resource scope; exports re-check current grants. Notifications default to in-app; email/SMS integrations are optional and opt-in.
