# SwarnaBhumi — Zero-Cost Supabase & Brevo Free SMTP Configuration Guide

All production authentication, PostgreSQL database storage, media storage, and transactional emails operate strictly within **₹0 free-tier limits** using **Supabase Free** and **Brevo Free SMTP**. Never enable automatic paid upgrades, SMS OTP (paid), or paid email add-ons.

---

## 1. Free-Tier Limits & Guardrails

| Service | Free Tier Quotas | Potential Charges & Safety Notes |
| --- | --- | --- |
| **Supabase Free** | 500 MB PostgreSQL DB, 1 GB file storage, 50,000 Monthly Active Users (MAU), 5 GB egress/mo | Projects pause after 7 days of inactivity unless pinged; no charges on Free plan unless manually upgraded. Avoid uploading raw 10MB+ images (app restricts uploads to ≤ 5 MB). |
| **Brevo Free SMTP** | **300 transactional emails / day** (~9,000/month), unlimited contacts | Free plan enforces a hard daily ceiling of 300 emails. Keep OTP resend cooldown at 60 seconds and avoid bulk newsletters on the transactional relay. |
| **Next.js (Vercel Hobby)** | Free non-commercial/pilot hobby tier, serverless Node runtime (`nodemailer`) | Keep `NEXT_PUBLIC_ENABLE_REAL_PAYMENTS="false"`. |

---

## 2. Supabase Project Setup (Step-by-Step)

1. Create a free project in **Supabase Dashboard** (Free plan).
2. Run SQL migrations in **SQL Editor** in exact chronological order:
   1. [`supabase/migrations/0001_initial_schema.sql`](../supabase/migrations/0001_initial_schema.sql)
   2. [`supabase/migrations/0002_rls_policies.sql`](../supabase/migrations/0002_rls_policies.sql)
   3. [`supabase/migrations/0003_seed_rbac_permissions.sql`](../supabase/migrations/0003_seed_rbac_permissions.sql)
   4. [`supabase/migrations/0004_vertical_admins_otp_email.sql`](../supabase/migrations/0004_vertical_admins_otp_email.sql)
   5. [`supabase/migrations/0005_supabase_role_grants.sql`](../supabase/migrations/0005_supabase_role_grants.sql) (Grants `anon`, `authenticated`, and `service_role` table/sequence/function privileges on `public` with RLS enforced)
   6. [`supabase/seed.sql`](../supabase/seed.sql) (Odisha geography & jewellery categories ONLY — zero mock products/passwords)
   7. [`supabase/storage_setup.sql`](../supabase/storage_setup.sql) (Creates `listing-media` public bucket plus private `partner-documents` & `property-documents` buckets + RLS)
3. Copy **Project URL**, **anon public key**, and **service_role secret key** (Project Settings → API) into `.env.local` / Vercel Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server-only — NEVER prefix with `NEXT_PUBLIC_`)*
   - `SWARNABHUMI_BACKEND_MODE="supabase"` (or `"auto"`)
   - `NEXT_PUBLIC_SHOW_DEV_SEED_HINT="false"` (in production)

---

## 3. Supabase Auth + Brevo Free SMTP Integration (Native 6-Digit Email OTP)

SwarnaBhumi **never generates or stores OTP codes manually**. Supabase Auth generates, hashes, rate-limits, expires, and verifies 6-digit email OTP tokens natively.

### Configure Brevo Free SMTP
1. Sign up for a free **Brevo** account (`https://www.brevo.com`).
2. Verify your sender email/domain under **Senders, Domains & Dedicated IPs** (e.g., `desk@yourdomain.com` or your verified Gmail/domain sender).
3. Go to **SMTP & API → SMTP** and create/copy:
   - Host: `smtp-relay.brevo.com`
   - Port: `587` (STARTTLS)
   - Login (`BREVO_SMTP_USER`): your Brevo SMTP login email
   - SMTP Key (`BREVO_SMTP_PASS`): generated Brevo SMTP key *(never commit to Git)*
4. Add `BREVO_SMTP_*`, `BREVO_SENDER_EMAIL`, `SWARNA_ADMIN_EMAIL`, and `BHUMI_ADMIN_EMAIL` to server environment variables.

### Wire Brevo SMTP inside Supabase Auth
1. Open **Supabase Dashboard → Project Settings → Authentication → SMTP Settings**.
2. Enable **Custom SMTP** and enter:
   - Sender email & Sender name (`SwarnaBhumi Desk`)
   - Host: `smtp-relay.brevo.com`
   - Port number: `587`
   - Username / Password: your Brevo SMTP login & SMTP key
   - Minimum interval per user: `60` seconds (matches the app's 60s resend cooldown)
3. Open **Authentication → URL Configuration**:
   - Site URL: `https://your-domain.com` (or `http://localhost:3000` in dev)
   - Redirect URLs: `https://your-domain.com/api/auth/callback`, `http://localhost:3000/api/auth/callback`, `http://localhost:3000/reset-password`
4. Open **Authentication → Email Templates** and paste our branded templates from `supabase/email-templates/`:
   - **Confirm signup**: paste `supabase/email-templates/confirm-signup-otp.html` (renders `{{ .Token }}` 6-digit OTP)
   - **Magic Link**: paste `supabase/email-templates/magic-link-otp.html` (renders `{{ .Token }}` 6-digit OTP for OTP login)
   - **Reset Password**: paste `supabase/email-templates/reset-password.html` (renders `{{ .Token }}` + `{{ .ConfirmationURL }}`)

---

## 4. Provisioning the Two Separate Admin Accounts (CLI Only)

Public `/register` and OTP signup **never** accept or assign administrator privileges — every public user receives strictly `customer`.

Provision the two isolated administrators securely on the server using `.env.local` values:

```bash
# Set SWARNA_ADMIN_EMAIL, SWARNA_ADMIN_PROVISION_PASSWORD,
# BHUMI_ADMIN_EMAIL, BHUMI_ADMIN_PROVISION_PASSWORD in .env.local first.
npx tsx scripts/provision-admins.ts
```

This creates:
1. **Swarna-Admin** (`swarna_admin` role) + official Swarna Desk showroom record for direct platform jewellery listings.
2. **Bhumi-Admin** (`bhumi_admin` role) + official Bhumi Desk profile for direct platform property listings.

Role isolation is enforced in BOTH Next.js route guards and Supabase PostgreSQL RLS policies (`is_swarna_admin()` vs `is_bhumi_admin()`):
- `Swarna-Admin` cannot read/mutate Bhumi properties, locations, or Bhumi enquiries.
- `Bhumi-Admin` cannot read/mutate Swarna products, schemes, gold rates, or Swarna enquiries.
- Customers cannot access `/dashboard/swarna-admin` or `/dashboard/bhumi-admin` or any `/api/admin/**` endpoint.
