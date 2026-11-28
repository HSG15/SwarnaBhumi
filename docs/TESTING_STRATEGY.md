# Testing Strategy

Testing is executed continuously throughout development across five layers:

## 1. Unit Tests (Vitest)
- Swarna gold price & making charge estimation math (18K/22K/24K, per-gram vs % vs flat, GST, wastage).
- Lead Assignment Engine candidate filtering, scoring, capacity checks, and unassigned fallback.
- Commission rule resolution precedence & amount calculation (percentage, fixed, hybrid).
- Booking state machine transition validation & RERA compliance gate validation.
- Zod schema validation edge cases.

## 2. Database & RLS Security Tests (Vitest + Real PostgreSQL via PGlite)
- Execute `supabase/migrations/*.sql` against fresh PostgreSQL instances.
- Verify constraints, foreign keys, and indexes.
- Simulate PostgreSQL session claims (`request.jwt.claims` + `SET LOCAL ROLE authenticated`) to assert Row Level Security isolation:
  - Customer A cannot read Customer B's leads, bookings, or addresses.
  - Partner A cannot read/mutate Partner B's listings, documents, or leads.
  - Sales Rep A cannot read/mutate leads assigned to Sales Rep B.
  - Unauthenticated/customer users cannot mutate `gold_rate_history`, `commission_rules`, or `audit_logs`.

## 3. API Integration Tests (Vitest)
- Exercise Next.js API handlers directly with role-authenticated sessions:
  - Authorization enforcement (401 unauthenticated, 403 cross-role/cross-tenant).
  - Lead creation -> automatic assignment -> activity creation.
  - Partner approval -> listing creation -> RERA gate check -> publication.
  - Booking workflow -> transaction completion -> commission generation -> settlement.

## 4. End-to-End Browser Journeys (Playwright)
- **Swarna Customer Journey**: Register/Login -> Browse -> Compare -> Enquiry -> Track Lead -> Rep Assign/Visit -> Confirm Booking -> Track.
- **Bhumi Customer Journey**: Login -> Location/Budget Filter -> Compare -> Site Visit Enquiry -> Rep Visit & Negotiation -> Booking Request -> Track.
- **Partner Journey**: Apply/Onboard -> Admin Approve -> Create Listing -> Receive Enquiry -> Confirm Visit & Booking.
- **Sales Rep Journey**: Login -> View Assigned Leads -> Record Call & Follow-up -> Schedule/Complete Visit -> Log Negotiation -> Submit Booking.
- **Admin Journey**: Approve Partners -> Review Listings -> Manage Reps & Assignment Rules -> Manage Gold Rates -> Settle Commissions -> Inspect Audit Logs.
- **Responsive Viewport Checks**: Verify desktop (`1440x900`) and mobile (`390x844`) layouts without horizontal overflow or broken navigation.
