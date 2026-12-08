# Real Estate CRM / ERP — architecture blueprint v0.1

Date: 2026-12-07. Status: proposed, not approved or implemented.

The supplied customer installation could not be reached: web access failed and the runtime could not resolve its hostname. No authenticated screens, live records, credentials, source code or database schema were collected. This is an independent implementation plan, not a verified feature-for-feature replica. Use only authorized access and anonymized screenshots or exports. Do not copy proprietary branding, source code or customer data. Rotate the supplied admin password; use a temporary read-only account over HTTPS for discovery.

Public product-family evidence (not evidence of enabled customer modules): https://4qt.com/all-products.html ; https://4qt.com/index.html ; https://sldgroup03.remserp.com/ . All other features and design decisions are proposals.

## Reading order
1. 01-HLD.md — scope, architecture, tenancy, deployment, quality targets.
2. 02-LLD.md — entity catalog, service contracts, APIs, security, transactions.
3. 03-Workflows.md — lifecycle, state transitions, approval rules.
4. 04-UI-UX.md — design tokens, navigation, screen behavior.
5. 05-Implementation.md — discovery, delivery gates, local setup and tests.
6. 06-Parity-Matrix.csv — initial checklist; all installation-specific features are unverified.
7. dashboard-preview.html — interactive standalone UI prototype using fictional data only. Open in a browser; no server needed. No real authentication or persistence.

No database migration or executable ERP implementation is delivered at this design stage. Database versions, tax/accounting rules, permissions, module entitlements and data-retention policies must be confirmed before implementation.
