# UI/UX design specification
> Target-state design (not all implemented). See 07-Implementation-and-Testing.md and 08-Architecture-and-ERD.md for the actual v0.1 source and limitations.

## Design language
Original enterprise UI, not vendor visual duplication. Desktop-first operational workspace, responsive for mobile field teams. Light mode default, dark mode optional. Palette: canvas #F5F7FB, surface #FFFFFF, navy #14213D, accent #4F46E5, teal #0D9488, text #18243B, muted #64748B, border #E2E8F0; warning and error include icon and text, not color alone. Typography: system/Inter fallback 14px base, 24–30px page title, 12px table metadata. 8px spacing grid, 12px cards, 8px controls. Accessible contrast, keyboard navigation, focus rings, labels, screen-reader status messages, reduced motion.

## Global shell
Collapsible left nav with module groups and pinned favorites; top sticky bar with company selector, branch/project filters, breadcrumb, global search (Ctrl+K), notification center, profile. Company switch clears UI query caches and stale selection. Page header includes title, summary, primary action and authorized export. Consistent table toolbar: saved views, filters, search, columns, density, pagination, bulk actions with per-record permission checks. Drawer for quick edits; full page for high-risk/complex transactions. Unsaved changes confirmation. Show skeleton, empty, offline, error, forbidden and retry states. Never expose forbidden data in prefetch.

| Screen | UI pattern | Primary actions |
|---|---|---|
| Login | Clean split panel, company brand where allowed | Sign in, reset password |
| Super admin | Company status cards + table | Add company, entitlements, suspend |
| Executive dashboard | KPI cards, collection trend, funnel, pending approvals, project budget | Drill-down, filter |
| Leads | Data grid / Kanban, lead profile activity timeline | Add, assign, import, follow-up, convert |
| Site visits | Calendar and list | Schedule, complete, reschedule |
| Inventory | Project/tower/floor matrix and status legend | Hold, quote, book, release |
| Booking wizard | Customer -> unit -> price -> plan -> review | Save draft, submit |
| Customer 360 | Profile header, tabs for booking, ledger, documents, service | Generate demand, record receipt, ticket |
| Collections | Aging buckets, dues, receipt matching | Demand batch, receive, reconcile |
| Finance | Ledger, vouchers, trial balance, period close | Post, reverse, export |
| Purchase | Requisition-to-PO timeline, vendor compare grid | Submit, approve, order |
| Stores | Stock by location, GRN, movement history | Receive, issue, transfer |
| Construction | WBS tree, progress, budget variance, RA bills | Work order, certify, submit bill |
| HR | Directory, attendance, leave, payroll run | Approve, calculate, post |
| Approval inbox | Split list/detail with diff, policy and timeline | Approve, reject, request changes |
| Reports | Filter builder, charts and accessible tables | Save view, export |
| Admin | Role matrix, module toggles, audit search | Invite, revoke, configure |
| External portal | Simplified mobile-first navigation | View own documents, dues, requests |

## Animation rules
Sidebar width 180–220 ms; drawers 200–250 ms ease-out; page enter opacity/translate 120–180 ms; Kanban movement and unit selection 150–220 ms; skeleton while loading; toast 150 ms. Animate only transform and opacity when practical. Avoid animated amounts for screen readers, animation on every table row, blocking spinners and movement that delays user actions. Respect prefers-reduced-motion. Use progress indicator only for known progress. Do not fake completed requests or transactions.

## Sample dashboard
Open dashboard-preview.html for a standalone, responsive prototype with fictional KPI values, company switch, module navigation and sample table filters. It illustrates design direction only. No server, database, real login, ERP actions or persistence.
