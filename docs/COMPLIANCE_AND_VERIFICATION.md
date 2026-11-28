# Compliance & Verification Standards

SwarnaBhumi treats regulatory compliance and customer trust as foundational architecture requirements.

## 1. Real Estate (Bhumi) — RERA & Property Due Diligence
- **Partner-Level RERA**: Real estate builders and real estate agents store `rera_registration_no`, `rera_valid_until`, and uploaded certificate documents in `partner_profiles` / `partner_documents`.
- **Listing-Level RERA**: Projects/properties subject to RERA (`apartment`, `villa`, `commercial_property`, or developer plotted projects) capture project `rera_number`, `rera_valid_until`, and RERA document uploads.
- **Mandatory Gate**: Publishing a RERA-regulated property requires a valid RERA registration number (not expired) OR an explicitly reviewed statutory exemption note recorded in `verification_reviews`. Administrators cannot bypass this check via a plain status toggle.
- **Legal Clearance Separation**:
  - `partner_profiles.verification_badge`: `unverified` | `documents_received` | `documents_reviewed` | `verified_business`
  - `properties.document_review_status`: `not_submitted` | `documents_received` | `under_review` | `reviewed_with_notes` | `legally_verified`
  - Every property view renders `verification_limitations` and explicitly states that SwarnaBhumi is a brokerage facilitator and platform review does not replace independent legal title due diligence.

## 2. Gold & Jewellery (Swarna) — BIS & HUID Transparency
- **Seller Verification**: Gold Shop Partners submit Business Registration, GST, and BIS License numbers (`bis_registration_no`, `bis_license_no`).
- **Hallmark / HUID**: Products store purity (`18K`, `22K`, `24K`) and optional `huid_code`, along with customer guidance for independent verification on official BIS Care channels.
- **Pricing Disclaimer**: Displayed gold rates and estimated totals are clearly marked as indicative estimates based on the stated rate source and timestamp. The jeweller issues the final GST invoice at sale.

## 3. Data Privacy & Financial Safety
- Zero real payment collection or fund custody in MVP (`NEXT_PUBLIC_ENABLE_REAL_PAYMENTS=false`).
- Customer PII and private negotiation/rep notes are isolated from unauthorized roles at both API and PostgreSQL RLS layers.
