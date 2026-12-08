# EstateFlow 360 module review

The review used the local app, the captured legacy screens, and `Legacy-RealEstateManager-Functionality.xlsx`. The MariaDB integration suite uses disposable demo data and passed create, read, and edit checks for each of the 41 registers. Chrome opened all 41 forms through the menus and checked required fields and desktop dimensions. Six representative layouts were also checked at mobile width. Approval rows below describe the workflow exercised in addition to those checks.

| Module | Behavior exercised |
| --- | --- |
| Branches | Branch code and city |
| Departments | Branch and department head |
| Business masters | Category and value, archive and restore |
| Leads | Owner, contact details, sales stage, and conversion |
| Follow-ups | Lead, due date, and notes |
| Site visits | Lead, project, and visit date |
| Projects | Branch and project location |
| Towers | Project and whole-number floor count |
| Units | Tower, valuation, held and booked states |
| Parking master | Project and capacity |
| Parking allotments | Approved booking, paid allocation, and capacity usage |
| Parking releases | Approval and capacity restored |
| Customers | Conversion keeps the lead relationship, address edit persists |
| Quotations | Approval and booking use with matching unit and value |
| Unit holds | Approval, visibility, and consumption by the booking |
| Bookings | Draft edit, approval, rejection, unit occupancy, and handover status |
| Transfers | Approval moves the unit claim |
| Cancellations | Outstanding demands block approval, approved cancellation frees the unit |
| Agreements | Approval and handover reference |
| Installments | Approval and repeat-safe demand generation |
| Handovers | Approval requires an agreement and full settlement |
| Demands | Draft edit, installment approval, and aging |
| Receipts | Partial and full settlement, reporting amounts |
| Demand notices | Channel, sent date, reference, and approval |
| Receipt reversals | Approval reverses the receipt balance |
| Demand voids | Active receipts block voiding |
| Finance register | Voucher entry and approval |
| Vendors | Telephone and email fields |
| Requisitions | Project, request notes, and approval |
| Purchase orders | Requisition approval required before approving the order |
| Warehouses | Project-linked warehouses |
| Stock | Receipt approval and concurrent issue or transfer checks |
| Construction | Progress validation and approval |
| Employees | Department, email, and designation |
| Attendance | Employee, attendance date, and presence |
| Payroll | Employee, pay period, and amount approval |
| Channel partners | Telephone and email fields |
| Commissions | Partner and approved booking reference |
| Service requests | Customer, priority, and description |
| Documents | Document metadata and customer reference |
| Tasks | Due date and task description |

Company setup was checked separately for group name persistence on create and edit. Account password changes were checked for current password validation and revocation of other sessions. Reports were checked for collection balances, project and status filters, monthly totals, and warehouse balances. Core workflow checks also covered tenant isolation.

Shared form fixes include date and telephone controls, published field lengths, numeric limits, required stock transfer destinations, eligible related records, and adaptive sizing for labels, inputs, notes, editors, and drawers. Four links were added to the active navigation for quotations, demand notices, receipt reversals, and tasks.

## Legacy scope

The app has 322 captured legacy page definitions with 1,903 fields. Shared field rendering and validation apply across those definitions. Representative legacy forms and reports were checked in the browser. Specialized transaction actions across the captured screens still require separate workflow implementations. Generated forms store drafts, and pages without a supported report show that a data integration is needed. File uploads, Excel import, specialized invoicing, electronic notice delivery, project security codes, and full payroll processing remain outside the verified workflows.

The workbook includes some pages with only grid columns or a capture note. Its collection report evidence includes year, month, and date filters, and the dues evidence includes project and category selection. The dedicated reports now expose period selection and project or payment status filters, respectively.
