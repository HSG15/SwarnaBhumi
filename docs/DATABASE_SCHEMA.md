# Database Schema Reference

All tables use `UUID` primary keys (`gen_random_uuid()`), explicit foreign keys, `CHECK` constraints for enums/invariants, targeted indexes, and `created_at` / `updated_at` `TIMESTAMPTZ` timestamps.

Canonical DDL lives in [supabase/migrations/0001_initial_schema.sql](file:///Users/harishankargiri/MyProject/SwarnaBhumi/supabase/migrations/0001_initial_schema.sql) and RLS policies live in [supabase/migrations/0002_rls_policies.sql](file:///Users/harishankargiri/MyProject/SwarnaBhumi/supabase/migrations/0002_rls_policies.sql).

## Table Summary by Functional Domain

### 1. Identity & RBAC
- `profiles`: `id` (UUID PK referencing `auth.users`), `email`, `full_name`, `phone`, `avatar_url`, `is_active`, `preferred_city_id`.
- `user_roles`: `id`, `user_id` FK `profiles`, `role` (`customer`, `gold_partner`, `property_partner`, `sales_rep`, `area_manager`, `admin`), `assigned_by`, `is_active`. Unique `(user_id, role)`.
- `permissions`: `id`, `code` (unique), `description`, `module`.
- `role_permissions`: `id`, `role`, `permission_id` FK `permissions`.

### 2. Geography
- `states`: `id`, `name`, `code` (`OD` for Odisha), `country` (`India`), `is_active`.
- `districts`: `id`, `state_id` FK `states`, `name`, `is_active`.
- `cities`: `id`, `district_id` FK `districts`, `name`, `is_pilot`, `is_operational`, `latitude`, `longitude`.
- `localities`: `id`, `city_id` FK `cities`, `name`, `pincode`, `is_active`.

### 3. Partners
- `partner_profiles`: `id`, `owner_user_id` FK `profiles`, `business_name`, `partner_type` (`gold_shop`, `builder`, `property_owner`, `real_estate_agent`), `vertical` (`swarna`, `bhumi`, `both`), `city_id`, `locality_id`, `address`, `gst_number`, `pan_number`, `bis_registration_no`, `rera_registration_no`, `rera_valid_until`, `approval_status` (`draft`, `pending_review`, `approved`, `rejected`, `suspended`), `verification_badge` (`unverified`, `documents_received`, `documents_reviewed`, `verified_business`), `approved_by`, `approved_at`, `rejection_reason`.
- `partner_documents`: `id`, `partner_id`, `document_type`, `document_number`, `file_path`, `file_name`, `mime_type`, `file_size_bytes`, `review_status`, `reviewer_id`, `reviewed_at`, `expiry_date`, `review_notes`.
- `partner_agreements`: `id`, `partner_id`, `agreement_code`, `title`, `effective_from`, `effective_until`, `commission_summary`, `status`, `document_path`.
- `partner_users`: `id`, `partner_id`, `user_id`, `role_title`, `can_manage_listings`, `can_manage_leads`, `can_view_commissions`, `is_active`.

### 4. Swarna (Gold & Jewellery)
- `gold_shops`: `id`, `partner_id`, `name`, `slug`, `city_id`, `locality_id`, `address`, `phone`, `bis_license_no`, `hallmark_center_info`, `base_making_charge_pct`, `is_published`, `verification_status`.
- `jewellery_categories`: `id`, `name`, `slug`, `description`, `display_order`.
- `jewellery_products`: `id`, `shop_id`, `category_id`, `name`, `slug`, `sku`, `description`, `purity` (`18K`, `22K`, `24K`), `gross_weight_g`, `net_gold_weight_g`, `stone_weight_g`, `making_charge_type` (`per_gram`, `percentage`, `flat`), `making_charge_value`, `wastage_pct`, `stone_charges_inr`, `gst_pct`, `huid_code`, `stock_status` (`in_stock`, `made_to_order`, `out_of_stock`), `image_urls` (jsonb), `is_featured`, `is_published`, `verification_status`.
- `gold_schemes`: `id`, `shop_id`, `title`, `duration_months`, `min_monthly_inr`, `bonus_benefit`, `terms_summary`, `is_active`.
- `gold_rate_history`: `id`, `purity` (`18K`, `22K`, `24K`), `rate_per_gram_inr`, `source_name`, `source_note`, `effective_date`, `is_current`, `updated_by`.

### 5. Bhumi (Real Estate)
- `builders`: `id`, `partner_id`, `name`, `rera_project_no`, `established_year`, `completed_projects_count`, `description`.
- `properties`: `id`, `partner_id`, `builder_id`, `title`, `slug`, `property_type` (`residential_plot`, `commercial_plot`, `agricultural_land`, `independent_house`, `apartment`, `villa`, `commercial_property`), `description`, `state_id`, `district_id`, `city_id`, `locality_id`, `address_line`, `latitude`, `longitude`, `total_price_inr`, `area_sqft`, `price_per_sqft_inr`, `dimensions`, `facing`, `road_access`, `water_available`, `electricity_available`, `availability_status` (`available`, `under_negotiation`, `booked`, `sold`, `inactive`), `rera_number`, `rera_valid_until`, `document_review_status` (`not_submitted`, `documents_received`, `under_review`, `reviewed_with_notes`, `legally_verified`), `verification_limitations`, `listing_status` (`draft`, `pending_approval`, `published`, `rejected`), `image_urls` (jsonb), `video_urls` (jsonb), `is_featured`.
- `property_images`: `id`, `property_id`, `file_path`, `caption`, `display_order`.
- `property_documents`: `id`, `property_id`, `document_type`, `file_path`, `file_name`, `reviewer_id`, `reviewed_at`, `review_status`, `expiry_date`, `review_notes`, `verification_limitations`.
- `property_amenities`: `id`, `property_id`, `amenity_name`.

### 6. Verification, CRM, Sales, Visits, Bookings, Revenue & Admin
Detailed column constraints and foreign keys for `verification_requests`, `verification_reviews`, `leads`, `lead_assignments`, `lead_activities`, `lead_notes`, `follow_ups`, `assignment_rules`, `sales_representatives`, `sales_territories`, `site_visits`, `showroom_appointments`, `visit_feedback`, `booking_requests`, `bookings`, `booking_events`, `transactions`, `payment_records`, `commission_rules`, `commission_records`, `commission_settlements`, `favourites`, `recently_viewed`, `notifications`, `customer_addresses`, `support_tickets`, `ticket_messages`, `offers`, `audit_logs`, `platform_settings` are enforced directly in the SQL migrations.
