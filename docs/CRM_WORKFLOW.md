# Central CRM Workflow

The Central CRM is the operational backbone of SwarnaBhumi, unifying Swarna and Bhumi enquiries into a single auditable pipeline.

## 1. 12-Stage Lead Lifecycle
```
NEW
 ├─► CONTACTED
 │     ├─► FOLLOW_UP_REQUIRED ──► CONTACTED / QUALIFIED
 │     ├─► NOT_INTERESTED
 │     └─► QUALIFIED
 │           ├─► VISIT_SCHEDULED
 │           │     └─► VISIT_COMPLETED
 │           │           ├─► NEGOTIATION
 │           │           │     ├─► BOOKING_INITIATED
 │           │           │     │     └─► BOOKING_CONFIRMED
 │           │           │     │           └─► TRANSACTION_COMPLETED
 │           │           │     └─► CANCELLED / NOT_INTERESTED
 │           │           └─► FOLLOW_UP_REQUIRED / CANCELLED
 │           └─► BOOKING_INITIATED (direct Swarna reservation path)
 └─► CANCELLED
```

## 2. Lead Data Model
Every lead has:
- Unique `lead_code` (e.g., `SB-SW-2026-0001`, `SB-BH-2026-0002`) and UUID `id`.
- Customer reference + contact details.
- Vertical (`swarna` | `bhumi`) and entity reference (`product_id` / `gold_shop_id` / `property_id`).
- Partner reference (`partner_id`) and Geography (`city_id`, `locality_id`).
- Assigned representative (`assigned_rep_id`), status, priority (`low`, `medium`, `high`, `urgent`), source (`website_enquiry`, `showroom_appointment`, `reservation_request`, `site_visit`, `callback_request`, `booking_interest`, `manual_entry`), customer requirements, next follow-up date, and last activity timestamp.

## 3. Complete Activity & Privacy Separation
- **Public Customer Tracker**: Displays simplified timeline milestones (Enquiry Received, Representative Assigned, Visit Scheduled/Completed, Booking Initiated/Confirmed, Completed/Cancelled) without exposing `lead_notes` (`is_internal = true`), internal priority ratings, or private negotiation notes.
- **Internal Audit Trail**: Every status change, assignment, reassignment, call log, follow-up, visit, note, and booking change creates a `lead_activities` row.
