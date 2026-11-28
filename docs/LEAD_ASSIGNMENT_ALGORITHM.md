# Lead Assignment Algorithm

## 1. Design Principles
- **Transparent & Configurable**: Governed by `assignment_rules` table (no hardcoded territory/rep mappings).
- **Never Silent Overwrite**: Every initial assignment or reassignment appends a row to `lead_assignments` (`previous_rep_id`, `new_rep_id`, `assignment_mode`, `rule_id`, `assigned_by`, `reason`) and logs a `lead_activities` event.
- **Safe Fallback**: If no eligible representative meets criteria and capacity limits, the lead stays `unassigned` (`assigned_rep_id = NULL`), is flagged in the Admin Unassigned Queue, and creates an admin `notifications` alert.

## 2. Deterministic Scoring & Selection Algorithm
When a new lead is created (or auto-assign is triggered):
1. Load active `assignment_rules` ordered by `priority ASC` matching `(vertical IS NULL OR vertical = lead.vertical)` and `(district_id / city_id)`.
2. Gather active `sales_representatives` where:
   - `is_active = true`
   - `availability_status = 'available'` (unless rule allows `busy` fallback)
   - `supported_vertical IN (lead.vertical, 'both')`
   - Territory match via `sales_territories`: exact `city_id` match (priority 1) or `district_id` match (priority 2) or state-wide fallback if rule permits.
   - `current_active_leads < max_active_leads` (computed from open leads not in terminal statuses `TRANSACTION_COMPLETED`, `CANCELLED`, `NOT_INTERESTED`).
3. Score candidates deterministically:
   - **Territory Specificity**: City match (+100) vs District match (+50).
   - **Vertical Exactness**: Exact vertical match (+20) vs `both` (+10).
   - **Workload Ratio**: `(1 - active_leads / max_active_leads) * 50` (favors least-loaded rep).
   - **Least Recently Assigned Tie-Breaker**: Oldest `last_assigned_at` wins.
4. Persist assignment inside a database transaction (`lead_assignments` + `leads.assigned_rep_id` + `lead_activities` + `notifications` to rep).

## 3. Manual & Override Modes
- **Admin Override**: Admins may assign/reassign any lead to any active rep (with mandatory reason) or route directly to an approved partner's queue (`partner_handled`).
- **Area Manager Reassignment**: Area Managers may reassign leads strictly within their assigned `sales_territories` / districts.
