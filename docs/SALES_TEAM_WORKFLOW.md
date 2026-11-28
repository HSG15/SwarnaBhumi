# Sales Team Workflow

## 1. Roles
- **Sales Representative (`sales_rep`)**: Manages assigned leads across assigned territories (Districts/Cities) and verticals (`swarna`, `bhumi`, `both`), subject to `max_active_leads` capacity and availability status (`available`, `busy`, `on_leave`, `offline`).
- **Area / City Manager (`area_manager`)**: Monitors all territories under their scope, reviews overdue follow-ups, redistributes/reassigns leads across reps in their area, and tracks conversion metrics.

## 2. Daily Sales Representative Operating Flow
1. **Review Queue (`/dashboard/sales`)**: View New Leads, Follow-ups Due Today, Overdue Follow-ups, Scheduled Visits, and Active Negotiations.
2. **Initial Contact**: Contact customer, update status (`NEW` → `CONTACTED` → `QUALIFIED` or `NOT_INTERESTED` / `FOLLOW_UP_REQUIRED`), and log structured call outcome (`connected`, `no_answer`, `callback_requested`, `wrong_number`, `qualified`, `declined`) + private internal notes.
3. **Schedule Follow-Up**: Set next follow-up date/time and reminder note.
4. **Coordinate Visit**: Schedule Showroom Appointment (Swarna) or Site Visit (Bhumi); capture post-visit feedback (`interested`, `needs_time`, `price_mismatch`, `not_suitable`, `ready_to_book`).
5. **Manage Negotiation**: Move lead to `NEGOTIATION`, record customer budget/offer vs seller quote.
6. **Initiate Booking**: Help submit or progress `booking_requests` into `BOOKING_INITIATED` → `BOOKING_CONFIRMED` → `TRANSACTION_COMPLETED`.

## 3. Data Isolation Rule
Sales representatives can **only** read and act on leads currently assigned to them (`assigned_rep_id = current_rep.id`). Attempting to access another representative's lead returns `403 Forbidden` (and is blocked by RLS).
