-- ============================================================================
-- SwarnaBhumi Initial Schema Migration (PostgreSQL / Supabase)
-- Covers: Identity, Geography, Partners, Swarna, Bhumi, Verification, CRM,
-- Sales Team, Visits, Bookings & Transactions, Revenue, Customer Features,
-- Support, and Administration.
-- ============================================================================

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. GEOGRAPHY (Created early so profiles & listings can reference cities)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.districts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (state_id, name)
);

CREATE TABLE IF NOT EXISTS public.cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  district_id UUID NOT NULL REFERENCES public.districts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_pilot BOOLEAN NOT NULL DEFAULT false,
  is_operational BOOLEAN NOT NULL DEFAULT false,
  latitude NUMERIC(9,6),
  longitude NUMERIC(9,6),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (district_id, name)
);

CREATE TABLE IF NOT EXISTS public.localities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES public.cities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  pincode TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (city_id, name)
);

-- ============================================================================
-- 2. IDENTITY & RBAC
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  preferred_city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'gold_partner', 'property_partner', 'sales_rep', 'area_manager', 'admin')),
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL,
  module TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('customer', 'gold_partner', 'property_partner', 'sales_rep', 'area_manager', 'admin')),
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (role, permission_id)
);

-- ============================================================================
-- 3. PARTNERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.partner_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  partner_type TEXT NOT NULL CHECK (partner_type IN ('gold_shop', 'builder', 'property_owner', 'real_estate_agent')),
  vertical TEXT NOT NULL CHECK (vertical IN ('swarna', 'bhumi', 'both')),
  state_id UUID REFERENCES public.states(id) ON DELETE SET NULL,
  district_id UUID REFERENCES public.districts(id) ON DELETE SET NULL,
  city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  locality_id UUID REFERENCES public.localities(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  gst_number TEXT,
  pan_number TEXT,
  bis_registration_no TEXT,
  rera_registration_no TEXT,
  rera_valid_until DATE,
  approval_status TEXT NOT NULL DEFAULT 'draft' CHECK (approval_status IN ('draft', 'pending_review', 'approved', 'rejected', 'suspended')),
  verification_badge TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_badge IN ('unverified', 'documents_received', 'documents_reviewed', 'verified_business')),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.partner_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  document_number TEXT,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'under_review', 'approved', 'rejected')),
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  expiry_date DATE,
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.partner_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  agreement_code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  effective_from DATE NOT NULL,
  effective_until DATE,
  commission_summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'expired', 'terminated')),
  document_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.partner_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_title TEXT NOT NULL DEFAULT 'manager',
  can_manage_listings BOOLEAN NOT NULL DEFAULT true,
  can_manage_leads BOOLEAN NOT NULL DEFAULT true,
  can_view_commissions BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (partner_id, user_id)
);

-- ============================================================================
-- 4. SWARNA (GOLD & JEWELLERY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.gold_shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  district_id UUID REFERENCES public.districts(id) ON DELETE SET NULL,
  city_id UUID NOT NULL REFERENCES public.cities(id) ON DELETE RESTRICT,
  locality_id UUID REFERENCES public.localities(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  bis_license_no TEXT,
  hallmark_center_info TEXT,
  base_making_charge_pct NUMERIC(5,2) NOT NULL DEFAULT 8.00 CHECK (base_making_charge_pct >= 0),
  description TEXT,
  is_published BOOLEAN NOT NULL DEFAULT false,
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'documents_received', 'verified_seller')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.jewellery_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.jewellery_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.gold_shops(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.jewellery_categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  sku TEXT,
  description TEXT,
  purity TEXT NOT NULL CHECK (purity IN ('18K', '22K', '24K')),
  gross_weight_g NUMERIC(10,3) NOT NULL CHECK (gross_weight_g > 0),
  net_gold_weight_g NUMERIC(10,3) NOT NULL CHECK (net_gold_weight_g > 0 AND net_gold_weight_g <= gross_weight_g),
  stone_weight_g NUMERIC(10,3) NOT NULL DEFAULT 0 CHECK (stone_weight_g >= 0),
  making_charge_type TEXT NOT NULL DEFAULT 'percentage' CHECK (making_charge_type IN ('per_gram', 'percentage', 'flat')),
  making_charge_value NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (making_charge_value >= 0),
  wastage_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (wastage_pct >= 0),
  stone_charges_inr NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (stone_charges_inr >= 0),
  gst_pct NUMERIC(5,2) NOT NULL DEFAULT 3.00 CHECK (gst_pct >= 0),
  huid_code TEXT,
  stock_status TEXT NOT NULL DEFAULT 'in_stock' CHECK (stock_status IN ('in_stock', 'made_to_order', 'out_of_stock')),
  image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT false,
  verification_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (verification_status IN ('pending_review', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gold_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.gold_shops(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  duration_months INTEGER NOT NULL CHECK (duration_months > 0),
  min_monthly_inr NUMERIC(12,2) NOT NULL CHECK (min_monthly_inr > 0),
  bonus_benefit TEXT NOT NULL,
  terms_summary TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gold_rate_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purity TEXT NOT NULL CHECK (purity IN ('18K', '22K', '24K')),
  rate_per_gram_inr NUMERIC(12,2) NOT NULL CHECK (rate_per_gram_inr > 0),
  source_name TEXT NOT NULL,
  source_note TEXT,
  effective_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_current BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 5. BHUMI (REAL ESTATE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.builders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  rera_project_no TEXT,
  established_year INTEGER,
  completed_projects_count INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  builder_id UUID REFERENCES public.builders(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  property_type TEXT NOT NULL CHECK (property_type IN ('residential_plot', 'commercial_plot', 'agricultural_land', 'independent_house', 'apartment', 'villa', 'commercial_property')),
  description TEXT NOT NULL,
  state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE RESTRICT,
  district_id UUID NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
  city_id UUID NOT NULL REFERENCES public.cities(id) ON DELETE RESTRICT,
  locality_id UUID REFERENCES public.localities(id) ON DELETE SET NULL,
  address_line TEXT NOT NULL,
  latitude NUMERIC(9,6),
  longitude NUMERIC(9,6),
  total_price_inr NUMERIC(14,2) NOT NULL CHECK (total_price_inr > 0),
  area_sqft NUMERIC(12,2) NOT NULL CHECK (area_sqft > 0),
  price_per_sqft_inr NUMERIC(12,2) NOT NULL CHECK (price_per_sqft_inr > 0),
  dimensions TEXT,
  facing TEXT,
  road_access TEXT,
  water_available BOOLEAN NOT NULL DEFAULT false,
  electricity_available BOOLEAN NOT NULL DEFAULT false,
  availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'under_negotiation', 'booked', 'sold', 'inactive')),
  rera_applicable BOOLEAN NOT NULL DEFAULT false,
  rera_number TEXT,
  rera_valid_until DATE,
  rera_exemption_note TEXT,
  document_review_status TEXT NOT NULL DEFAULT 'not_submitted' CHECK (document_review_status IN ('not_submitted', 'documents_received', 'under_review', 'reviewed_with_notes', 'legally_verified')),
  verification_limitations TEXT NOT NULL DEFAULT 'Platform document checks do not constitute legal title clearance; buyers should perform independent legal verification.',
  listing_status TEXT NOT NULL DEFAULT 'draft' CHECK (listing_status IN ('draft', 'pending_approval', 'published', 'rejected')),
  image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.property_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  caption TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.property_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'under_review', 'reviewed', 'flagged', 'rejected')),
  expiry_date DATE,
  review_notes TEXT,
  verification_limitations TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.property_amenities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  amenity_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (property_id, amenity_name)
);

-- ============================================================================
-- 6. VERIFICATION
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.verification_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('partner', 'gold_shop', 'jewellery_product', 'property')),
  entity_id UUID NOT NULL,
  requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'approved', 'rejected', 'changes_requested')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.verification_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.verification_requests(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected', 'changes_requested', 'note')),
  review_notes TEXT NOT NULL,
  compliance_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 7. SALES TEAM
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.sales_representatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  employee_code TEXT UNIQUE NOT NULL,
  supported_vertical TEXT NOT NULL CHECK (supported_vertical IN ('swarna', 'bhumi', 'both')),
  availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'busy', 'on_leave', 'offline')),
  max_active_leads INTEGER NOT NULL DEFAULT 25 CHECK (max_active_leads > 0),
  is_area_manager BOOLEAN NOT NULL DEFAULT false,
  last_assigned_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_territories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rep_id UUID NOT NULL REFERENCES public.sales_representatives(id) ON DELETE CASCADE,
  state_id UUID REFERENCES public.states(id) ON DELETE CASCADE,
  district_id UUID REFERENCES public.districts(id) ON DELETE CASCADE,
  city_id UUID REFERENCES public.cities(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 8. CENTRAL CRM
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.assignment_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_name TEXT NOT NULL,
  vertical TEXT CHECK (vertical IN ('swarna', 'bhumi', 'both')),
  district_id UUID REFERENCES public.districts(id) ON DELETE SET NULL,
  city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'auto_balanced' CHECK (mode IN ('auto_balanced', 'territory_first', 'manual_queue')),
  allow_busy_fallback BOOLEAN NOT NULL DEFAULT false,
  priority INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_code TEXT UNIQUE NOT NULL,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  vertical TEXT NOT NULL CHECK (vertical IN ('swarna', 'bhumi')),
  gold_shop_id UUID REFERENCES public.gold_shops(id) ON DELETE SET NULL,
  jewellery_product_id UUID REFERENCES public.jewellery_products(id) ON DELETE SET NULL,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  partner_id UUID REFERENCES public.partner_profiles(id) ON DELETE SET NULL,
  assigned_rep_id UUID REFERENCES public.sales_representatives(id) ON DELETE SET NULL,
  district_id UUID REFERENCES public.districts(id) ON DELETE SET NULL,
  city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  locality_id UUID REFERENCES public.localities(id) ON DELETE SET NULL,
  lead_source TEXT NOT NULL DEFAULT 'website_enquiry',
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN (
    'NEW', 'CONTACTED', 'QUALIFIED', 'VISIT_SCHEDULED', 'VISIT_COMPLETED',
    'NEGOTIATION', 'BOOKING_INITIATED', 'BOOKING_CONFIRMED',
    'TRANSACTION_COMPLETED', 'CANCELLED', 'NOT_INTERESTED', 'FOLLOW_UP_REQUIRED'
  )),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  customer_requirements TEXT,
  budget_min_inr NUMERIC(14,2),
  budget_max_inr NUMERIC(14,2),
  next_follow_up_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lead_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  previous_rep_id UUID REFERENCES public.sales_representatives(id) ON DELETE SET NULL,
  new_rep_id UUID REFERENCES public.sales_representatives(id) ON DELETE SET NULL,
  assignment_mode TEXT NOT NULL CHECK (assignment_mode IN ('auto', 'manual', 'reassignment', 'override', 'unassigned_fallback')),
  rule_id UUID REFERENCES public.assignment_rules(id) ON DELETE SET NULL,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lead_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  activity_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  customer_visible BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lead_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  note_text TEXT NOT NULL,
  call_outcome TEXT,
  is_internal BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  rep_id UUID REFERENCES public.sales_representatives(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'missed', 'rescheduled', 'cancelled')),
  notes TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 9. VISITS (SITE VISITS & SHOWROOM APPOINTMENTS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.site_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  rep_id UUID REFERENCES public.sales_representatives(id) ON DELETE SET NULL,
  partner_id UUID REFERENCES public.partner_profiles(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed', 'rescheduled', 'completed', 'cancelled', 'no_show')),
  meeting_point TEXT,
  partner_confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.showroom_appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  gold_shop_id UUID NOT NULL REFERENCES public.gold_shops(id) ON DELETE CASCADE,
  jewellery_product_id UUID REFERENCES public.jewellery_products(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  rep_id UUID REFERENCES public.sales_representatives(id) ON DELETE SET NULL,
  partner_id UUID REFERENCES public.partner_profiles(id) ON DELETE SET NULL,
  appointment_type TEXT NOT NULL DEFAULT 'showroom_visit' CHECK (appointment_type IN ('showroom_visit', 'product_reservation')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed', 'rescheduled', 'completed', 'cancelled', 'no_show')),
  partner_confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.visit_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_type TEXT NOT NULL CHECK (visit_type IN ('site_visit', 'showroom_appointment')),
  visit_id UUID NOT NULL,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  interest_level TEXT NOT NULL CHECK (interest_level IN ('ready_to_book', 'interested', 'needs_time', 'price_mismatch', 'not_suitable')),
  customer_feedback TEXT NOT NULL,
  negotiation_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 10. BOOKING AND TRANSACTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.booking_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code TEXT UNIQUE NOT NULL,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  vertical TEXT NOT NULL CHECK (vertical IN ('swarna', 'bhumi')),
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  jewellery_product_id UUID REFERENCES public.jewellery_products(id) ON DELETE SET NULL,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  requested_terms TEXT NOT NULL,
  quoted_amount_inr NUMERIC(14,2) NOT NULL CHECK (quoted_amount_inr > 0),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'partner_confirmed', 'rejected', 'cancelled', 'converted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT UNIQUE NOT NULL,
  request_id UUID UNIQUE NOT NULL REFERENCES public.booking_requests(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  vertical TEXT NOT NULL CHECK (vertical IN ('swarna', 'bhumi')),
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  agreed_amount_inr NUMERIC(14,2) NOT NULL CHECK (agreed_amount_inr > 0),
  workflow_stage TEXT NOT NULL,
  seller_invoice_no TEXT,
  agreement_ref TEXT,
  registration_ref TEXT,
  confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.booking_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  stage_from TEXT,
  stage_to TEXT,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_code TEXT UNIQUE NOT NULL,
  booking_id UUID UNIQUE NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  vertical TEXT NOT NULL CHECK (vertical IN ('swarna', 'bhumi')),
  gross_value_inr NUMERIC(14,2) NOT NULL CHECK (gross_value_inr > 0),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'cancelled')),
  completed_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  amount_inr NUMERIC(14,2) NOT NULL CHECK (amount_inr > 0),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('demo_mock_payment', 'cash_at_showroom', 'upi_at_showroom', 'bank_transfer_seller', 'cheque_seller')),
  reference_no TEXT NOT NULL,
  is_mock BOOLEAN NOT NULL DEFAULT true,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  notes TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 11. REVENUE & COMMISSIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.commission_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_name TEXT NOT NULL,
  revenue_stream TEXT NOT NULL,
  vertical TEXT NOT NULL CHECK (vertical IN ('swarna', 'bhumi', 'all')),
  partner_id UUID REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  agreement_id UUID REFERENCES public.partner_agreements(id) ON DELETE SET NULL,
  calculation_type TEXT NOT NULL CHECK (calculation_type IN ('percentage', 'fixed', 'hybrid')),
  rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (rate_pct >= 0),
  fixed_amount_inr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (fixed_amount_inr >= 0),
  trigger_milestone TEXT NOT NULL DEFAULT 'transaction_completed',
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_until DATE,
  priority INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commission_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_code TEXT UNIQUE NOT NULL,
  partner_id UUID REFERENCES public.partner_profiles(id) ON DELETE SET NULL,
  total_amount_inr NUMERIC(14,2) NOT NULL CHECK (total_amount_inr > 0),
  settlement_reference TEXT NOT NULL,
  settled_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  settled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commission_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commission_code TEXT UNIQUE NOT NULL,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  rule_id UUID REFERENCES public.commission_rules(id) ON DELETE SET NULL,
  agreement_ref TEXT,
  gross_transaction_inr NUMERIC(14,2) NOT NULL,
  expected_amount_inr NUMERIC(14,2) NOT NULL CHECK (expected_amount_inr >= 0),
  payable_amount_inr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (payable_amount_inr >= 0),
  received_amount_inr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (received_amount_inr >= 0),
  status TEXT NOT NULL DEFAULT 'expected' CHECK (status IN ('expected', 'payable', 'partially_settled', 'settled', 'waived')),
  settlement_id UUID REFERENCES public.commission_settlements(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (transaction_id, rule_id)
);

-- ============================================================================
-- 12. CUSTOMER FEATURES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.favourites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('jewellery_product', 'property')),
  item_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_type, item_id)
);

CREATE TABLE IF NOT EXISTS public.recently_viewed (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('jewellery_product', 'property')),
  item_id UUID NOT NULL,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_type, item_id)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'system',
  link_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  address_line TEXT NOT NULL,
  city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  locality_id UUID REFERENCES public.localities(id) ON DELETE SET NULL,
  pincode TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 13. SUPPORT & ADMINISTRATION
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message_text TEXT NOT NULL,
  is_staff_reply BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  vertical TEXT NOT NULL CHECK (vertical IN ('swarna', 'bhumi', 'both')),
  partner_id UUID REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  valid_until DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON public.user_roles(user_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_cities_district ON public.cities(district_id);
CREATE INDEX IF NOT EXISTS idx_localities_city ON public.localities(city_id);
CREATE INDEX IF NOT EXISTS idx_partner_profiles_owner ON public.partner_profiles(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_partner_profiles_status ON public.partner_profiles(approval_status, city_id);
CREATE INDEX IF NOT EXISTS idx_gold_shops_city_pub ON public.gold_shops(city_id, is_published);
CREATE INDEX IF NOT EXISTS idx_jewellery_products_shop_pub ON public.jewellery_products(shop_id, is_published, purity);
CREATE INDEX IF NOT EXISTS idx_gold_rate_current ON public.gold_rate_history(purity, is_current);
CREATE INDEX IF NOT EXISTS idx_properties_filter ON public.properties(listing_status, property_type, city_id, total_price_inr);
CREATE INDEX IF NOT EXISTS idx_properties_partner ON public.properties(partner_id);
CREATE INDEX IF NOT EXISTS idx_leads_status_rep ON public.leads(status, assigned_rep_id);
CREATE INDEX IF NOT EXISTS idx_leads_customer ON public.leads(customer_id);
CREATE INDEX IF NOT EXISTS idx_leads_partner ON public.leads(partner_id);
CREATE INDEX IF NOT EXISTS idx_leads_city_vertical ON public.leads(city_id, vertical);
CREATE INDEX IF NOT EXISTS idx_lead_activities_lead ON public.lead_activities(lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_follow_ups_rep_sched ON public.follow_ups(rep_id, status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_bookings_customer ON public.bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_partner ON public.bookings(partner_id);
CREATE INDEX IF NOT EXISTS idx_commission_records_partner ON public.commission_records(partner_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id, created_at DESC);

-- ============================================================================
-- UPDATED_AT TRIGGERS
-- ============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'states','districts','cities','localities','profiles','user_roles',
    'partner_profiles','partner_documents','partner_agreements','partner_users',
    'gold_shops','jewellery_products','gold_schemes','builders','properties',
    'property_documents','verification_requests','sales_representatives',
    'assignment_rules','leads','follow_ups','site_visits','showroom_appointments',
    'booking_requests','bookings','transactions','commission_rules',
    'commission_records','customer_addresses','support_tickets','offers'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t, t);
  END LOOP;
END $$;
