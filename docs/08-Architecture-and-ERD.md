# Implemented architecture — v0.1

```mermaid
flowchart TD
    U[Browser: React dashboard] --> N[Next.js App Router]
    N --> A[API catch-all Route Handler]
    A --> S[Session / CSRF / role / entitlement guard]
    S --> V[Catalog field validation]
    V --> T[Transactional business rules]
    T --> D[mysql2 parameterized queries]
    D --> M[(MySQL / MariaDB InnoDB)]
    P[phpMyAdmin local administration] --> M
    T --> L[Audit event in same transaction]
    L --> M
```

```mermaid
erDiagram
    COMPANIES ||--o{ MEMBERSHIPS : contains
    USERS ||--o{ MEMBERSHIPS : joins
    COMPANIES ||--o{ ENTITLEMENTS : enables
    USERS ||--o{ SESSIONS : owns
    COMPANIES ||--o{ SESSIONS : context
    COMPANIES ||--o{ RECORDS : owns
    USERS ||--o{ RECORDS : creates
    RECORDS ||--o{ RECORD_LINKS : source
    RECORDS ||--o{ RECORD_LINKS : target
    RECORDS ||--o| UNIT_CLAIMS : unit
    RECORDS ||--o| UNIT_CLAIMS : booking
    COMPANIES ||--o{ AUDIT_EVENTS : records
    USERS ||--o{ AUDIT_EVENTS : acts
    RECORDS {
      int id PK
      int company_id FK
      string module
      string title
      string status
      json data
      bigint amount_minor
      int maker_id FK
      int version
    }
    UNIT_CLAIMS {
      int company_id PK
      int unit_id PK
      int booking_id FK
    }
```

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> pending: maker submits
    pending --> approved: different checker
    pending --> rejected: different checker
    rejected --> pending: maker resubmits
    approved --> [*]
```

```mermaid
sequenceDiagram
    actor M as Maker
    actor C as Checker
    participant A as API
    participant D as InnoDB
    M->>A: Create booking and submit
    A->>D: Tenant guard, draft/pending + audit
    C->>A: Approve (record version)
    A->>D: BEGIN; lock booking and target unit
    A->>D: Insert unique unit claim
    alt Unit available
      A->>D: Update approved + audit; COMMIT
      A-->>C: Approved
    else Unit already booked
      A->>D: ROLLBACK
      A-->>C: Conflict
    end
```

Receipt/demand approvals lock their target demand/booking, check approved aggregate against the target amount, update record and audit in a transaction. SQL schema is in database/schema.sql. Parent record links include company_id for relational tenant integrity. Catalog stores module fields in JSON; normalized links and booking claims enforce critical references and uniqueness. This is intentionally transitional, not the full typed schema in target LLD.

## Source layout
```
app/page.js                 React client workspace
app/layout.js               root document
app/globals.css             responsive UI / animation
app/api/[...path]/route.js  API, guards and transaction logic
lib/catalog.js              module/field/role/status definitions
lib/security.js             scrypt and token hashing
lib/db.js                   DB pool and transaction helpers
database/schema.sql         executable InnoDB schema
scripts/seed.mjs            fictional demo data and accounts
tests/catalog.test.mjs      isolated unit tests
```
