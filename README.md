# SwarnaBhumi — Odisha Gold & Real Estate Brokerage Marketplace

SwarnaBhumi is an Odisha-focused discovery, comparison, and assisted brokerage marketplace for **Swarna** (Gold & Jewellery) and **Bhumi** (Land & Real Estate), piloting in **Talcher & Angul** and architected for statewide expansion across **Bhubaneswar, Cuttack, Sambalpur, Rourkela**, and all Odisha districts.

## Core Architecture & Zero-Cost Compliance
- **Frontend**: Next.js 15 (App Router), React 19, TypeScript (`strict`), Tailwind CSS, shadcn-compatible UI primitives, Lucide icons, React Hook Form + Zod, Recharts, Leaflet + OpenStreetMap (no paid map keys).
- **Backend & Database**: Next.js API Route Handlers + canonical Supabase PostgreSQL schema (`supabase/migrations/`) with Row Level Security (RLS), PLUS an embedded PostgreSQL (`@electric-sql/pglite`) local adapter that runs the **exact same SQL migrations** with **₹0 external service cost**.
- **Zero-Cost Audit**: Full cost & quota documentation is maintained in [ZERO_COST_ARCHITECTURE.md](docs/ZERO_COST_ARCHITECTURE.md).

## Documentation Index (`/docs`)
1. [Business Blueprint](docs/SWARNABHUMI_BUSINESS_BLUEPRINT.md)
2. [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
3. [Database ERD](docs/DATABASE_ERD.md)
4. [Database Schema](docs/DATABASE_SCHEMA.md)
5. [Customer Journey](docs/CUSTOMER_JOURNEY.md)
6. [Swarna Workflow](docs/SWARNA_WORKFLOW.md)
7. [Bhumi Workflow](docs/BHUMI_WORKFLOW.md)
8. [Partner Workflow](docs/PARTNER_WORKFLOW.md)
9. [Sales Team Workflow](docs/SALES_TEAM_WORKFLOW.md)
10. [CRM Workflow](docs/CRM_WORKFLOW.md)
11. [Lead Assignment Algorithm](docs/LEAD_ASSIGNMENT_ALGORITHM.md)
12. [Booking & Transaction Workflow](docs/BOOKING_AND_TRANSACTION_WORKFLOW.md)
13. [Commission & Revenue Model](docs/COMMISSION_AND_REVENUE_MODEL.md)
14. [Role Permission Matrix](docs/ROLE_PERMISSION_MATRIX.md)
15. [Compliance & Verification](docs/COMPLIANCE_AND_VERIFICATION.md)
16. [API Endpoint Inventory](docs/API_ENDPOINT_INVENTORY.md)
17. [Zero-Cost Architecture](docs/ZERO_COST_ARCHITECTURE.md)
18. [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
19. [Testing Strategy](docs/TESTING_STRATEGY.md)
20. [Risk Register](docs/RISK_REGISTER.md)

## Local Setup Instructions (Zero External Dependencies)
1. Copy the environment template:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Initialize PostgreSQL schema & Odisha development seed data:
   ```bash
   npm run db:reset
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

### Development Seed Accounts (Dev Only)
All seeded accounts share the development password `SwarnaBhumi@Dev2026`:
- **Admin**: `admin@swarnabhumi.dev` (`/dashboard/admin`)
- **Area Manager (Angul)**: `manager.angul@swarnabhumi.dev` (`/dashboard/manager`)
- **Sales Rep (Talcher)**: `rep.talcher@swarnabhumi.dev` (`/dashboard/sales`)
- **Sales Rep (Bhubaneswar)**: `rep.bhubaneswar@swarnabhumi.dev` (`/dashboard/sales`)
- **Gold Partner (Kalinga Heritage)**: `partner.gold@swarnabhumi.dev` (`/dashboard/partner`)
- **Property Partner (Mahanadi Infratech)**: `partner.bhumi@swarnabhumi.dev` (`/dashboard/partner`)
- **Customer 1**: `customer@swarnabhumi.dev` (`/dashboard/customer`)
- **Customer 2**: `customer2@swarnabhumi.dev` (`/dashboard/customer`)

## Running Automated Tests & Verification
```bash
npm run typecheck      # TypeScript strict check
npm run lint           # ESLint verification
npm run build          # Next.js production build
npm test               # Vitest unit, RLS isolation & API integration tests
npx playwright install chromium   # One-time browser binary setup
npm run test:e2e       # Playwright desktop (1440x900) & mobile (390x844) journeys
```

## Supabase Cloud & Deployment Instructions
1. Create a free Supabase project at [supabase.com](https://supabase.com).
2. Run the SQL migrations in order via Supabase SQL Editor (do **not** run `local_auth_shim.sql` on Supabase Cloud):
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
   - `supabase/migrations/0003_seed_rbac_permissions.sql`
   - Optional dev data only: `supabase/seed.sql`
3. Create Storage buckets in Supabase Storage: `partner-documents` (private), `property-documents` (private), and `listing-media` (public).
4. Set environment variables in `.env.local` or hosting provider:
   - `SWARNABHUMI_BACKEND_MODE="supabase"`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only, never expose publicly)
   - `NEXT_PUBLIC_ENABLE_REAL_PAYMENTS="false"`
   - `NEXT_PUBLIC_SHOW_DEV_SEED_HINT="false"` (for production)
5. Deploy via Node.js (`npm run build && npm run start`) on self-hosted/free-tier Node hosting (or Vercel Hobby strictly for non-commercial evaluation per Vercel Hobby terms).

## Delivery Status Summary
- **Implemented & Tested**: Customer marketplace (`/`, `/swarna`, `/bhumi`, `/compare`, `/support`), Auth & 6-role RBAC, Partner onboarding & hub (`/partner/apply`, `/dashboard/partner`), Sales Rep CRM (`/dashboard/sales`), Area Manager portal (`/dashboard/manager`), Admin Console with Recharts (`/dashboard/admin`), PostgreSQL schema & RLS isolation tests, Booking & Commission engines.
- **Implemented & Awaiting Credentials**: Supabase Cloud Auth/Storage runtime switch (`src/lib/auth/session.ts`, `src/lib/services/storage.ts`) and canonical Supabase SQL migrations (`supabase/migrations/0001..0003`) are ready; note that domain route handlers currently execute SQL via the embedded PostgreSQL adapter (`src/lib/db/local-pg.ts`), so switching domain SQL calls to a remote Supabase Postgres pool (`pg`) or Supabase PostgREST queries is required when pointing away from `local-pg`.
- **Mocked for Development**: Local embedded PGlite PostgreSQL + signed session cookies + local `.data/uploads` + demo/offline payment logging (`real_payments_enabled = false`) + Talcher/Angul/Bhubaneswar dev seed data.
- **Planned for Later Phase**: Scratch cards, wallets, referral/loyalty programs, loan marketplace, live payment gateway, digital e-agreements, native mobile apps, paid SMS/WhatsApp/AI integrations.
- **Blocked by External Authorization**: Purchasing paid hosting/services, enabling real customer fund collection, public production deployment with live customer data.
