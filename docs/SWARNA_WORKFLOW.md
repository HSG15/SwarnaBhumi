# Swarna Workflow (Gold & Jewellery)

## 1. Gold Rate Management
- Admin updates 24K, 22K, and 18K gold rates per gram in `/dashboard/admin/gold-rates`.
- Every rate entry records: `rate_per_gram_inr`, `source_name`, `source_note`, `effective_date`, `updated_at`, `updated_by`.
- Public Swarna pages display the active rate, source, and last-updated timestamp, clearly stating that rates are indicative estimates and final billing follows the jeweller's showroom invoice.

## 2. Transparent Price Estimation Formula
For any jewellery item:
- `gold_value = net_gold_weight_g * current_rate_for_purity`
- `wastage_value = gold_value * (wastage_pct / 100)`
- `making_charges`:
  - `per_gram`: `net_gold_weight_g * making_charge_value`
  - `percentage`: `gold_value * (making_charge_value / 100)`
  - `flat`: `making_charge_value`
- `subtotal = gold_value + wastage_value + making_charges + stone_charges_inr`
- `gst_amount = subtotal * (gst_pct / 100)` (default 3% GST on gold jewellery)
- `estimated_total = subtotal + gst_amount`

> **Important**: Submitting an enquiry or reservation request **never** automatically reduces product stock inventory. Final price and stock confirmation occur via the jeweller's final quotation and seller invoice.

## 3. Jeweller Verification & BIS / HUID Guidance
- Jeweller partner records store Business Registration, GST, and BIS License numbers.
- Product records optionally store HUID (Hallmark Unique ID) metadata.
- Product and shop views include clear guidance enabling customers to independently verify HUID/Hallmark numbers via official BIS Care resources.

## 4. Swarna Booking Workflow
`Customer Enquiry → Lead Assignment → Jeweller Confirmation → Showroom Appointment / Product Reservation → In-Store Inspection → Final Seller Quotation → Seller Invoice Issued → Sale Confirmed & Commission Recorded`
