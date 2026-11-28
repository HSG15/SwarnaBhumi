# Development Roadmap & Delivery Status

| Phase | Scope | Status | Verification Evidence |
| :--- | :--- | :---: | :--- |
| **Phase 1** | Project Audit, 20 `/docs` files, Next.js + TS + Tailwind Setup, PostgreSQL/Supabase Schema & Migrations, Auth, RBAC, Geography, Dev Seed | Completed | Repository started empty (`.vscode/settings.json` only). `supabase/migrations/0001..0003` + `seed.sql` executed cleanly on PostgreSQL (PGlite). |
| **Phase 2** | Customer Website (Homepage, Swarna & Bhumi landings, Navigation, Search/Filters, Cards, Detail Pages, Comparison, Profile, Favourites, Recently Viewed) | Completed | Verified via `next build` (46 routes) and Playwright E2E desktop (`1440x900`) & mobile (`390x844`) suites. |
| **Phase 3** | Partner Management (Onboarding, Compliance Document Upload, Admin Approval, Partner Hub, Gold Shop/Product/Scheme & Property Management) | Completed | Verified via `/partner/apply`, `/dashboard/partner`, `/api/storage/upload`, and Playwright Partner Journey. |
| **Phase 4** | Swarna Module (Admin Gold Rates, Calculator, Jewellery Catalogue, Price Breakdown, Shop & Scheme Comparison, Enquiries, Appointments, Reservations) | Completed | Verified via unit tests (`gold-calculator`), API tests, and Playwright Swarna Journey. |
| **Phase 5** | Bhumi Module (Property Catalogue, Odisha Geo Filters, OpenStreetMap Map, Comparison, Separate Doc Review & RERA Gate, Enquiries, Site Visits) | Completed | Verified via compliance gate tests (`evaluatePropertyPublishCompliance`), API tests, and Playwright Bhumi Journey. |
| **Phase 6** | CRM & Sales Operations (12-stage Lifecycle, Auto & Manual Assignment Engine, Sales Rep CRM, Follow-ups, Call Outcomes, Visits, Area Manager & Admin CRM) | Completed | Verified via unit, RLS isolation, API RBAC tests, and Playwright Sales/Admin Journeys. |
| **Phase 7** | Bookings & Revenue (Swarna & Bhumi Booking Workflows, Mock/Offline Payment Logs, Transaction Completion, Configurable Commission Rules & Settlements) | Completed | Verified via end-to-end integration tests and Playwright booking/completion flow. |
| **Phase 8** | Administration & Support (Users, Approvals, Geography, Sales Team, Assignment Rules, Gold Rates, Commissions, Audit Logs, Support Tickets, Platform Settings) | Completed | Verified via `/dashboard/admin`, `/support`, and API integration tests. |
| **Phase 9** | Quality Assurance (Unit, RLS Security, API RBAC, Integration, Desktop & Mobile E2E Playwright Journeys) | Completed | 6/6 Vitest files (23 tests) passed; 10/10 Playwright E2E tests passed; `tsc --noEmit` and `next lint` passed cleanly. |
| **Phase 10** | Final Delivery & Documentation Sync | Completed | All docs, `.env.example`, migrations, and setup/deployment instructions synchronized. |

## Implementation Boundary Classification
- **Implemented and Tested**: Full web application, 49+ table PostgreSQL schema & RLS policies, local PGlite runtime adapter, Auth & 6-role RBAC, Swarna & Bhumi discovery/comparison/detail flows, Central CRM & Assignment Engine, Bookings, Mock Payment Logs, Commission Rules & Settlements, Admin Console with Recharts, Support Tickets.
- **Implemented but Awaiting Credentials**: Supabase Cloud adapter (`@supabase/ssr`, `@supabase/supabase-js`, Supabase Storage) — ready when `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are supplied.
- **Mocked for Development**: Local embedded PGlite PostgreSQL + local signed cookie auth + `.data/uploads/` storage + demo/manual payment declarations (`real_payments_enabled = false`) + Talcher/Angul/Bhubaneswar development seed dataset.
- **Planned for Later Phase (Postponed)**: Scratch cards, reward wallets, referral/loyalty programs, loan marketplace, live payment gateway, legally binding e-agreements, native iOS/Android apps, paid WhatsApp/SMS automation, AI features.
- **Blocked by External Authorization**: Paid hosting/subscriptions, live RBI-regulated payment collection, public production deployment with real customer data.
