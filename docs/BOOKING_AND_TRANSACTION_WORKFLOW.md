# Booking and Transaction Workflow

SwarnaBhumi intentionally avoids generic e-commerce cart checkouts. Swarna and Bhumi follow distinct brokerage booking pipelines.

## 1. Swarna (Gold) Booking Workflow
1. **Booking Request (`booking_requests`)**: Customer (or rep on behalf) submits product reservation / quotation request (`vertical = 'swarna'`).
2. **Jeweller Confirmation**: Approved Gold Shop Partner confirms item availability, purity, final weight, making charge quote, and appointment slot -> Booking transitions `pending_partner` → `partner_confirmed` (`bookings`).
3. **Inspection & Final Quotation**: Customer visits showroom; seller provides final invoice estimate -> `quotation_issued`.
4. **Seller Invoice & Payment Record (Mock/Manual)**: Authorized partner/admin logs seller invoice number and payment mode (`cash_at_showroom`, `upi_at_showroom`, `bank_transfer_seller`, `demo_mock_payment`) in `payment_records`. **No customer money is held by SwarnaBhumi.**
5. **Completion (`transactions`)**: `sale_completed` triggers commission generation per applicable rule.

## 2. Bhumi (Real Estate) Booking Workflow
1. **Booking Request (`booking_requests`)**: Customer submits booking interest after site visit & negotiation (`vertical = 'bhumi'`).
2. **Seller Confirmation**: Approved Property Partner confirms unit availability and negotiated price -> `partner_confirmed`.
3. **Agreement Tracking**: Authorized admin/rep records Agreement-to-Sell reference and milestone dates (`agreement_in_progress` → `agreement_signed`).
4. **Registration Tracking**: Sale deed / sub-registrar office milestone logged (`registration_scheduled` → `registered`).
5. **Payment Info & Completion**: Authorized payment declarations (never real gateway checkout in MVP) recorded in `payment_records`; transaction marked `completed` in `transactions` -> triggers commission calculation.

## 3. Idempotency & Integrity
- Every booking confirmation and transaction completion checks existing `bookings.request_id` / `transactions.booking_id` unique constraints and writes immutable `booking_events` + `audit_logs`.
- Frontend users cannot directly alter booking status, payment status, or commission amounts.
