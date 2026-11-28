# API Endpoint Inventory

> Synchronized with Next.js App Router `/src/app/api/**` routes.

## Health & Configuration
- `GET /api/health` — System health, backend adapter mode (`local-pg` or `supabase`), and migration status.

## Authentication & Profile
- `POST /api/auth/register` — Register customer (or initial account) with Zod validation.
- `POST /api/auth/login` — Authenticate and set secure session cookie.
- `POST /api/auth/logout` — Destroy session cookie.
- `GET /api/auth/me` — Current authenticated user profile + active roles.
- `PATCH /api/profile` — Update own profile and addresses.

## Geography & Public Catalogues
- `GET /api/geography` — Hierarchical India → State → District → City → Locality data.
- `GET /api/swarna/rates` — Current 18K/22K/24K gold rates + rate history + source metadata.
- `GET /api/swarna/products` — Search/filter jewellery products & shops with live estimated breakdowns.
- `GET /api/swarna/products/[id]` — Product detail, shop verification, and gold schemes.
- `GET /api/swarna/schemes` — Active gold savings schemes for comparison.
- `GET /api/bhumi/properties` — Search/filter published properties by location, type, budget, area, price/sqft.
- `GET /api/bhumi/properties/[id]` — Property detail, images, amenities, seller badge, RERA & document review status.

## Customer Features
- `GET /api/favourites` & `POST /api/favourites` — Toggle/list saved jewellery products and properties.
- `GET /api/recently-viewed` & `POST /api/recently-viewed` — Track recently viewed items.
- `GET /api/notifications` & `PATCH /api/notifications` — Read/mark user notifications.
- `GET /api/support` & `POST /api/support` — List/create support tickets and messages (`POST /api/support/[id]/messages`).

## Enquiries, CRM & Visits
- `POST /api/leads` — Submit Swarna or Bhumi enquiry / appointment / site visit / reservation / booking interest -> creates lead + runs Assignment Engine.
- `GET /api/leads` — Role-scoped lead list (customer sees sanitized own leads; rep sees assigned; partner sees own; manager sees territory; admin sees all).
- `GET /api/leads/[id]` — Role-scoped lead detail + activity timeline (internal notes stripped for customers).
- `PATCH /api/leads/[id]` — Update lead status, call outcome, priority, follow-up, or internal notes (authorized roles only).
- `POST /api/leads/[id]/assign` — Manual assignment / reassignment with mandatory reason and history entry.
- `POST /api/leads/[id]/visits` — Schedule or update showroom appointments / site visits + feedback.

## Partner Onboarding & Portal
- `GET /api/partners/me` & `POST /api/partners/apply` — Partner onboarding application & status.
- `POST /api/partners/documents` — Upload/register partner verification documents.
- `GET /api/partners/listings` & `POST /api/partners/listings` — Create/manage gold shops, jewellery products, gold schemes, builders, and properties.
- `PATCH /api/partners/listings/[type]/[id]` — Update partner-owned listing or submit for review.

## Bookings, Transactions & Commissions
- `GET /api/bookings` & `POST /api/bookings` — Submit booking request / list role-scoped bookings.
- `PATCH /api/bookings/[id]` — Advance Swarna/Bhumi booking workflow, partner confirmation, agreement/registration tracking, mock payment log, or transaction completion (auto-computes commissions).
- `GET /api/commissions` — Role-scoped commission records and settlements.

## Admin Console & Storage
- `GET /api/admin/overview` — CRM funnel metrics, rep/partner performance, revenue stats.
- `POST /api/admin/partners/[id]/review` — Approve/reject partner onboarding with compliance checks.
- `POST /api/admin/listings/[type]/[id]/review` — Approve/reject/publish listings (enforces Bhumi RERA gate & property doc review separation).
- `POST /api/admin/gold-rates` — Publish updated 18K/22K/24K gold market rates with source & notes.
- `GET/POST/PATCH /api/admin/geography` — Manage states, districts, cities, localities.
- `GET/POST/PATCH /api/admin/sales-team` — Manage sales reps, availability, capacities, and territories.
- `GET/POST/PATCH /api/admin/assignment-rules` — Configure automated lead assignment rules.
- `GET/POST/PATCH /api/admin/commissions` — Manage commission rules and settlements.
- `GET /api/admin/audit-logs` & `GET/PATCH /api/admin/settings` — Audit logs and platform configuration.
- `POST /api/storage/upload` & `GET /api/storage/[...path]` — Secure validated document/media upload and authorized retrieval.
