# SwarnaBhumi Business Blueprint

> **Status**: Active Specification (Phase 1 Repository Audit: Started from blank workspace containing only `.vscode/settings.json`; master prompt serves as authoritative specification).

## 1. Executive Summary
**SwarnaBhumi** is an Odisha-focused discovery, comparison, and hybrid brokerage marketplace covering two high-trust consumer verticals:
- **Swarna** — Gold & Jewellery (verified jewellery shops, BIS hallmark/HUID awareness, product comparison, making charge transparency, gold savings schemes, showroom appointments, and product reservations).
- **Bhumi** — Land & Real Estate (residential/commercial plots, agricultural land, independent houses, apartments, villas, commercial properties, RERA & document verification tracking, site visits, negotiation, and brokerage-assisted booking).

SwarnaBhumi acts strictly as a **brokerage and lead-management facilitator**, never misrepresenting itself as the jewellery manufacturer, property owner, or legal seller unless explicitly established by future legal agreement.

## 2. Core Business Journey
`Discover → Compare → Verify → Connect → Visit → Negotiate → Book → Complete Transaction`

1. **Discover**: Customers filter by Odisha geography (District → City/Town → Locality), budget, purity/weight (Swarna), or area/type (Bhumi).
2. **Compare**: Side-by-side comparison across jewellers (making charges, wastage, estimated total) or properties (total price, price/sq.ft, dimensions, road access, amenities, document review status).
3. **Verify**: Clear separation between verified partner business status and listing/document review status (BIS/HUID seller-level checks for Swarna; RERA & property document review tracking for Bhumi).
4. **Connect**: Customer enquiry creates a tracked CRM lead routed automatically or manually to an internal sales representative or approved partner.
5. **Visit**: Scheduled showroom appointments (Swarna) or guided site visits (Bhumi) with logged visit outcomes and customer feedback.
6. **Negotiate**: Broker-assisted negotiation logs, revised offers, and term capture.
7. **Book**: Vertical-specific booking request and confirmation workflow (no blind shopping-cart checkout, no real money collected in MVP).
8. **Complete Transaction**: Milestone completion triggers configurable commission calculation and settlement tracking.

## 3. Hybrid Brokerage Operating Model
SwarnaBhumi operates via five participant classes:
1. Internal Sales Representatives (territory & vertical assigned).
2. Approved External Business Partners.
3. Verified Jewellery Shops (Gold Shop Partners).
4. Verified Builders & Property Owners (Property Partners).
5. Area / City Managers & Platform Administrators.

## 4. Geographical Rollout Strategy
Configurable hierarchy: `India → State → District → City/Town → Locality`
- **Pilot Cities**: Talcher, Angul (Angul District, Odisha).
- **Phase 2 Expansion**: Bhubaneswar, Cuttack, Sambalpur, Rourkela.
- **Future Expansion**: All 30 districts of Odisha and pan-India states without code changes.
- **Truthfulness Guarantee**: Regions without onboarded partners or listings display clean empty states rather than fabricated inventory.

## 5. MVP Scope vs Postponed Features
- **In MVP**: Responsive web platform, Swarna & Bhumi catalogues/comparisons, Auth + 6-role RBAC + RLS, Partner onboarding & approvals, Central CRM with 12-stage lifecycle, configurable Lead Assignment Engine, Sales Rep & Manager dashboards, Gold & Property booking workflows (manual/mock payment recording only), configurable Commission & Settlement tracking, Support tickets, Audit logs.
- **Postponed**: Scratch cards, reward wallets, complex referral programs, loyalty points, loan marketplace, real payment gateway, digital legally-binding e-agreements, native iOS/Android apps, paid automated WhatsApp/SMS integrations, AI chatbots.
