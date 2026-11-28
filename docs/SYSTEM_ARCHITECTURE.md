# System Architecture

## 1. High-Level Architecture
SwarnaBhumi uses a unified full-stack Next.js App Router architecture backed by PostgreSQL (Supabase PostgreSQL in cloud deployments, embedded PGlite PostgreSQL for zero-dependency local development and automated verification).

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Browser / Mobile Client                          │
│  Next.js App Router (RSC + Client Components) • Tailwind CSS • shadcn   │
│  Recharts Dashboards • Leaflet + OpenStreetMap (no paid map keys)       │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ HTTPS / JSON API + Cookies
┌───────────────────────────────────▼─────────────────────────────────────┐
│                 Next.js Server & API Layer (/src/app/api)               │
│  • Zod Input Validation          • Server-Side RBAC & Ownership Checks  │
│  • Auth Session Guard            • Domain Services (/src/lib/services)  │
│  • Rate Limiter (DB/Memory)      • Audit Logger                         │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ Adapter Interface (/src/lib/db)
          ┌─────────────────────────┴──────────────────────────┐
          ▼                                                    ▼
┌──────────────────────────┐                        ┌──────────────────────┐
│ Supabase Cloud Adapter   │                        │ Local PostgreSQL     │
│ (@supabase/ssr +         │                        │ Adapter (PGlite)     │
│  Supabase Auth +         │                        │ Runs exact same SQL  │
│  PostgreSQL + RLS +      │                        │ migrations + local   │
│  Supabase Storage)       │                        │ scrypt/HMAC sessions │
└──────────────────────────┘                        └──────────────────────┘
```

## 2. Repository Structure
- `src/app/` — Next.js App Router pages (public marketplace, Swarna, Bhumi, auth, customer portal, partner portal, sales rep portal, manager portal, admin console, API routes).
- `src/components/` — Reusable UI primitives (`ui/`), layout navigation, Swarna components, Bhumi components, CRM/admin tables, interactive OSM map, and Recharts analytics.
- `src/lib/db/` — Database abstraction layer supporting both Supabase PostgreSQL and local PGlite PostgreSQL running the exact same schema.
- `src/lib/auth/` — Session resolution, RBAC permission assertions, Supabase Auth & local secure password hashing (`scryptSync` + HMAC-SHA256 cookies).
- `src/lib/services/` — Pure business logic decoupled from UI: gold price breakdown calculator, lead assignment engine, booking state machine, commission calculator, verification rules, audit logging.
- `src/lib/validators/` — Zod schemas shared across API handlers and forms.
- `supabase/migrations/` — Canonical SQL DDL, constraints, indexes, triggers, and Row Level Security policies.
- `supabase/seed.sql` — Development-only Odisha pilot seed data (clearly labeled).
- `tests/` — Vitest unit, API, integration, and RLS security tests + Playwright E2E journey specs.

## 3. Security Principles
1. **Never trust client claims**: User IDs, role assignments, ownership, booking state transitions, payment status, and commission amounts are computed and validated strictly server-side.
2. **Defense in depth**: API handlers enforce role & resource ownership in TypeScript AND database tables enforce Supabase Row Level Security policies.
3. **Zero exposed secrets**: `SUPABASE_SERVICE_ROLE_KEY` and `LOCAL_SESSION_SECRET` remain strictly server-side.
4. **Safe uploads**: File extensions, MIME types, byte signatures, and size limits are enforced server-side before writing to storage.
5. **Auditability**: Every approval, lead assignment/reassignment, booking transition, commission creation/settlement, and setting change writes an immutable `audit_logs` record.
