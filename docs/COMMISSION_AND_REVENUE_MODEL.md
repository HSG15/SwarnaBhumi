# Commission and Revenue Model

## 1. Revenue Streams Supported
1. Successful property transaction brokerage (`bhumi_transaction_brokerage`)
2. Successful gold transaction referral/brokerage (`swarna_transaction_referral`)
3. Featured property listings (`featured_property_listing`)
4. Featured jewellery listings (`featured_jewellery_listing`)
5. Partner subscriptions (`partner_subscription`)
6. Qualified lead packages (`qualified_lead_package`)
7. Approved partner services (`other_partner_service`)

## 2. Configurable Commission Rules (`commission_rules`)
No universal percentage is hardcoded. Each rule defines:
- `rule_name`, `revenue_stream`, `vertical` (`swarna` | `bhumi` | `all`)
- Optional `partner_id` (partner-specific override) and `agreement_id` (linked to `partner_agreements`)
- `calculation_type`: `percentage` | `fixed` | `hybrid` (base fixed + percentage)
- `rate_pct` (numeric 5,2) and/or `fixed_amount_inr` (numeric 14,2)
- `trigger_milestone` (e.g., `transaction_completed`, `booking_confirmed`)
- `effective_from`, `effective_until`, `priority`, `is_active`

## 3. Rule Resolution Precedence
1. Active partner-specific rule matching `partner_id` + `vertical` + `revenue_stream` within `[effective_from, effective_until]`.
2. Active vertical-level default rule matching `vertical` + `revenue_stream`.
3. Global fallback rule if configured.

## 4. Commission Lifecycle & Auditability
- **Expected Commission (`expected`)**: Computed when booking is confirmed (`bookings` confirmed).
- **Payable / Confirmed (`payable`)**: Locked when transaction hits `trigger_milestone` (`transactions.status = 'completed'`).
- **Settled (`settled`)**: Recorded via `commission_settlements` (UTR/reference, settlement date, settled by admin, itemized breakdown).
- **Strict Authorization**: Only `admin` can create/edit `commission_rules` or record `commission_settlements`. All modifications write `audit_logs`.
