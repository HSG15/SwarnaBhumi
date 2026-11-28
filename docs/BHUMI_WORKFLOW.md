# Bhumi Workflow (Land & Real Estate)

## 1. Property Categories
`residential_plot`, `commercial_plot`, `agricultural_land`, `independent_house`, `apartment`, `villa`, `commercial_property`.

## 2. Listing & Verification Separation
SwarnaBhumi strictly separates **Seller/Partner Verification** from **Property Legal Document Review**:
- **Partner Verification**: Verifies identity, business entity, PAN/GST, and Real Estate Agent/Builder RERA registration (when applicable).
- **Property Document Review**: Tracks individual documents (`ror_patta`, `sale_deed`, `encumbrance_certificate`, `rera_certificate`, `conversion_order`, `layout_approval`, `building_plan`) with `reviewer_id`, `review_date`, `review_status`, `expiry_date`, `review_notes`, and `verification_limitations`.
- Unconditional "legally clear" statements are prohibited unless an explicit `legally_verified` status backed by professional legal review notes is recorded.

## 3. Mandatory RERA Compliance Gate
- Property types subject to RERA (`apartment`, `villa`, `commercial_property`, or multi-plot developer layouts marked `rera_applicable`) cannot move to `published` unless RERA project registration metadata & document review exist or an explicit statutory exemption note is documented.
- Administrators cannot bypass missing mandatory compliance fields through an ordinary one-click publish button.

## 4. Bhumi Discovery, Comparison & Brokerage Flow
1. Search & filter by State → District → City → Locality, Property Type, Budget range, Area (sq.ft), Price/sq.ft, Availability, and Seller type.
2. View interactive OpenStreetMap location marker (when coordinates exist) plus dimensions, road access, water/electricity availability, and amenities.
3. Compare up to 4 properties side-by-side.
4. Trigger Enquiry / Callback / Site Visit / Negotiation Interest / Booking Request.
5. Flow: `Customer Enquiry → Qualification → Rep Assignment → Site Visit Scheduled & Completed → Negotiation → Booking Request → Seller Confirmation → Agreement & Registration Milestones → Transaction Completion & Commission`.
