# Business workflows and state machines
> Target-state design (not all implemented). See 07-Implementation-and-Testing.md and 08-Architecture-and-ERD.md for the actual v0.1 source and limitations.

All flows proposed pending walkthrough. Every transition validates company, scope, permission, current status/version, business prerequisites and approval policy. Store actor, timestamp, reason and status history. Use transaction + audit + outbox. Rejected transitions produce no partial mutation.

## Company onboarding
Platform admin creates company -> sets entitlements -> invites company admin -> company admin configures branches, projects, fiscal years, chart of accounts, number series, taxes and roles -> invites staff -> smoke checks -> activates modules. Suspend company: block new writes and sessions according to policy; retain data, allow approved export and recovery. No default cross-company permissions.

## Lead to possession
```mermaid
flowchart TD
 A[Lead received / imported] --> B[Deduplicate and assign]
 B --> C[Follow-up and qualification]
 C --> D[Site visit and opportunity]
 D --> E[Quote and discount approval]
 E --> F[Unit hold]
 F --> G[Booking submitted]
 G --> H{Approved?}
 H -->|No| I[Reject / revise or release]
 H -->|Yes| J[Booking confirmed]
 J --> K[KYC, allotment and agreement]
 K --> L[Installments and demands]
 L --> M[Receipt and allocation]
 M --> N{Handover conditions met?}
 N -->|No| L
 N -->|Yes| O[Possession and handover]
 O --> P[Customer service]
```
Lead stages: NEW -> ASSIGNED -> CONTACTED -> QUALIFIED -> VISIT -> NEGOTIATION -> WON; LOST and REOPEN with reason. A converted lead links to customer and booking without losing history. Duplicate warning matches normalized contact fields within company; authorized merge records all source IDs. Booking statuses: DRAFT -> SUBMITTED -> CONFIRMED -> HANDED_OVER; REJECTED/EXPIRED/CANCELLED per allowed transition. Unit states AVAILABLE, HELD, BOOKED, BLOCKED, HANDED_OVER; use unique active claim, expiry, authorized block. Cancellation requires financial impact preview and approval; refund, credit note, commission adjustment and inventory release are coordinated; no orphaned posting. Transfer locks both units in ascending order; retain old booking history.

## Demand and collection
Approved plan -> installment generation -> draft demand -> checker -> posted demand -> customer notification -> receipt draft -> bank verification -> receipt posting -> allocation -> reconciliation. Demand states DRAFT/POSTED/PARTIAL/PAID/VOIDED; overdue is calculated from due date and unpaid amount. Receipt DRAFT/VERIFIED/POSTED/REVERSED. Partial and advance receipts allowed only by policy; allocate oldest-first or explicit approved choice. No duplicate demand for same installment/charge/version. Refund and reversal require separate checker; never edit posted journal. Possession gate: approved documents, dues cleared or approved waiver, construction readiness and customer sign-off.

## Procurement and stores
```mermaid
flowchart LR
 A[Purchase requisition] --> B[Budget approval]
 B --> C[RFQ and vendor comparison]
 C --> D[Approved PO]
 D --> E[GRN and quality check]
 E --> F[Stock ledger]
 E --> G[Vendor bill / three-way match]
 G --> H[Finance approval and payment]
```
PR DRAFT/SUBMITTED/APPROVED/REJECTED/CONVERTED. PO DRAFT/SUBMITTED/APPROVED/PARTIALLY_RECEIVED/RECEIVED/CLOSED/CANCELLED. GRN validates accepted and rejected quantity against open PO. Vendor bill checks PO/GRN/price and approved tolerance; exceptions go to checker. Stock issue and transfer lock balances, forbid negative stock unless an explicitly approved policy exists; return creates compensating movement. Inventory value method to be agreed with accountant.

## Construction
Project WBS -> BOQ -> budget version -> contractor selection -> work order approval -> daily progress -> measurements certified by engineer -> RA bill draft -> quantity and cumulative amount validation -> finance approval -> retention/tax/deduction calculation -> payment -> completion certificate. Prevent duplicate measurement billing; variation orders require revised budget approval. Work order amendments versioned. Track planned vs actual dates and cost-to-complete separately from posted expense.

## HR, partners, service
HR: employee onboarding -> attendance/leave -> payroll calculation preview -> checker -> posted payroll -> payslip; sensitive salary data restricted to authorized HR/finance. Rules for statutory payroll are pending specialist confirmation.
Partner: onboard and verify -> refer lead -> attribution approved -> booking/collection eligibility -> commission calculated using effective-dated rule -> checker -> payout; cancellations trigger approved clawback.
Customer ticket: OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED; REOPEN with reason; SLA from configurable calendar. Portal user sees only own tickets, bookings, payments and authorized documents.

## Maker–Checker (reusable)
```mermaid
stateDiagram-v2
 [*] --> Draft
 Draft --> Pending: submit version snapshot
 Pending --> Pending: approve intermediate step
 Pending --> Approved: final checker
 Pending --> Rejected: reason required
 Pending --> ChangesRequested: reason required
 ChangesRequested --> Draft: revise
 Rejected --> Draft: resubmit if allowed
 Approved --> Posted: validated atomic domain action
```
Rules: maker cannot approve own request even with multiple roles; checker must hold required role and scope; immutable workflow definition version; amount thresholds and ordered levels; no silent bypass, no automatic approval on timeout. Escalate or reassign to eligible user with audit. Approval and domain posting must be atomic or use explicit APPROVED_PENDING_POST with retry and error state. Revalidate entity version and policy before posting; edited data invalidates old approval. Bulk approval must perform identical per-item checks.
