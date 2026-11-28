# Database Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    profiles ||--o{ user_roles : "has"
    user_roles }o--|| permissions : "via role_permissions"
    profiles ||--o{ customer_addresses : "owns"
    profiles ||--o{ favourites : "saves"
    profiles ||--o{ recently_viewed : "tracks"
    profiles ||--o{ notifications : "receives"

    states ||--o{ districts : "contains"
    districts ||--o{ cities : "contains"
    cities ||--o{ localities : "contains"

    profiles ||--o{ partner_profiles : "owns"
    partner_profiles ||--o{ partner_documents : "submits"
    partner_profiles ||--o{ partner_agreements : "signs"
    partner_profiles ||--o{ partner_users : "employs"

    partner_profiles ||--o{ gold_shops : "operates"
    gold_shops ||--o{ jewellery_products : "lists"
    jewellery_categories ||--o{ jewellery_products : "categorizes"
    gold_shops ||--o{ gold_schemes : "offers"

    partner_profiles ||--o{ builders : "operates"
    partner_profiles ||--o{ properties : "lists"
    builders ||--o{ properties : "develops"
    properties ||--o{ property_images : "has"
    properties ||--o{ property_documents : "has"
    properties ||--o{ property_amenities : "includes"

    profiles ||--o{ sales_representatives : "is"
    sales_representatives ||--o{ sales_territories : "covers"

    profiles ||--o{ leads : "enquires"
    partner_profiles ||--o{ leads : "targets"
    sales_representatives ||--o{ leads : "assigned_to"
    leads ||--o{ lead_assignments : "tracks"
    leads ||--o{ lead_activities : "logs"
    leads ||--o{ lead_notes : "contains"
    leads ||--o{ follow_ups : "schedules"
    leads ||--o{ site_visits : "schedules"
    leads ||--o{ showroom_appointments : "schedules"

    leads ||--o{ booking_requests : "initiates"
    booking_requests ||--o| bookings : "confirms"
    bookings ||--o{ booking_events : "logs"
    bookings ||--o| transactions : "records"
    transactions ||--o{ payment_records : "logs"

    commission_rules ||--o{ commission_records : "governs"
    transactions ||--o{ commission_records : "generates"
    commission_records }o--o| commission_settlements : "settled_in"

    profiles ||--o{ support_tickets : "raises"
    support_tickets ||--o{ ticket_messages : "contains"
```

## Module Grouping
1. **Identity**: `profiles`, `user_roles`, `permissions`, `role_permissions`
2. **Geography**: `states`, `districts`, `cities`, `localities`
3. **Partners**: `partner_profiles`, `partner_documents`, `partner_agreements`, `partner_users`
4. **Swarna**: `gold_shops`, `jewellery_categories`, `jewellery_products`, `gold_schemes`, `gold_rate_history`
5. **Bhumi**: `builders`, `properties`, `property_images`, `property_documents`, `property_amenities`
6. **Verification**: `verification_requests`, `verification_reviews`
7. **CRM**: `leads`, `lead_assignments`, `lead_activities`, `lead_notes`, `follow_ups`, `assignment_rules`
8. **Sales Team**: `sales_representatives`, `sales_territories`
9. **Visits**: `site_visits`, `showroom_appointments`, `visit_feedback`
10. **Booking & Transactions**: `booking_requests`, `bookings`, `booking_events`, `transactions`, `payment_records`
11. **Revenue**: `commission_rules`, `commission_records`, `commission_settlements`
12. **Customer Features**: `favourites`, `recently_viewed`, `notifications`, `customer_addresses`
13. **Support & Admin**: `support_tickets`, `ticket_messages`, `offers`, `audit_logs`, `platform_settings`
