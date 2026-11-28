# Partner Workflow

## 1. Partner Types
- `gold_shop` (Gold & Jewellery Showrooms)
- `builder` (Real Estate Developers / Builders)
- `property_owner` (Verified Individual Property Owners)
- `real_estate_agent` (Approved External Real Estate Agents)

## 2. Onboarding & Approval Lifecycle
1. **Registration & Profile Setup**: User creates account or applies as partner (`/partner/apply`), providing business name, vertical (`swarna`, `bhumi`, `both`), geography (district/city/locality), PAN/GST, BIS (for gold), and RERA registration & validity date (for applicable real estate partners).
2. **Document Upload**: Partner uploads mandatory verification documents (`pan_card`, `gst_certificate`, `bis_license`, `rera_registration`, `identity_proof`, `address_proof`) with server-side MIME/size validation.
3. **Verification Request**: Submitting onboarding moves status to `pending_review` and opens a `verification_requests` ticket.
4. **Admin Review**: Admin reviews uploaded documents, records `verification_reviews` notes, and either approves (`approved` + `verified_business` / `documents_reviewed`) or rejects (`rejected` with actionable reason).
5. **Publishing Gate**: Only `approved` partners can publish shops, jewellery products, gold schemes, or properties to the public marketplace.

## 3. Partner Operational Workspace (`/dashboard/partner`)
- Manage shops, jewellery inventory, gold schemes, builders, and property listings.
- Upload property photographs and compliance documents.
- View **only** enquiries/leads assigned or belonging to their partner account.
- Confirm/reschedule showroom appointments and site visits.
- Confirm booking requests and record final seller invoice/agreement references.
- Track commissions (expected, payable, settled) and performance metrics.
