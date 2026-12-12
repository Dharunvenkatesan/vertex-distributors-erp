# Vertex Distributors ERP — Project Progress

## Confirmed Business Decisions
- **Architecture:** Modular Monolith (React + Vite + TypeScript, NestJS + TypeScript, PostgreSQL + Prisma ORM).
- **Warehouse (v1):** Single default warehouse (`Warehouses` table kept multi-warehouse-ready).
- **Manager Approval:** Required when a sales order has > 50 total units (configurable in `CompanySettings`).
- **Invoicing:** 1:Many (`SalesOrders` → `Invoices`), generated on order confirmation, preventing duplicate/over-invoicing.
- **Negative Stock:** Allowed on dispatch with full `StockMovements` audit trail and negative-stock alerts.
- **Password Reset Emails:** Mailpit (local dev) and Amazon SES (production).
- **Currency & Tax:** India, INR (`₹`), configurable Indian GST (`CGST`, `SGST`, `IGST`), FY invoice numbering.

## Roadmap Status
- [x] **Phase 1:** Planning and architecture (Approved)
- [x] **Phase 2:** Project setup (Backend, Frontend, Docker Compose, Git)
- [x] **Phase 3:** Database design & Prisma schema (Migration `20261211100910_init` + idempotent seed)
- [x] **Phase 4:** Authentication & secure sessions (HTTP-only cookies, Mailpit reset, RBAC guards)
- [x] **Phase 5:** Roles, permissions & audit logs (Employee CRUD, Role/Permission matrix, AuditLog, Shared AppLayout)
- [x] **Phase 6:** Core business modules (Settings, Tax Rates, Customers, Suppliers, Products, Categories, GST helper)
- [x] **Phase 7:** Inventory (Single warehouse, receipts, adjustments, dispatches, negative stock alerts, immutable ledger)
- [x] **Phase 8:** Sales & Orders (Configurable >50-unit approval workflow, status history, atomic dispatch integration)
- [x] **Phase 9:** Finance (Dispatch-based 1:N Invoices, CGST/SGST/IGST, FY numbering, partial/full INR payments, expenses)
- [x] **Phase 10:** Dashboards & reporting (5 role-based dashboards + Business Reports with CSV export)
- [x] **Phase 11:** Testing & security audit (Helmet, AllExceptionsFilter, RBAC matrix, 30-user concurrency, 40/40 tests passing)
- [ ] **Phase 12:** Docker & AWS deployment *(Next)*
