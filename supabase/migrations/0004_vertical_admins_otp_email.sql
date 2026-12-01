-- ============================================================================
-- SwarnaBhumi Migration 0004:
-- 1. Two Separate Vertical Admin Roles: swarna_admin & bhumi_admin
-- 2. Draft / Published / Archived & Active Lifecycle Columns
-- 3. Brevo Transactional Email Delivery Log Table (email_logs)
-- 4. Vertical-Isolated Row Level Security (RLS) Policies
-- 5. Safe Customer Auto-Profile Trigger for Supabase Auth OTP Signups
-- ============================================================================

-- 1. Expand role CHECK constraints safely
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.user_roles'::regclass AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE public.user_roles DROP CONSTRAINT %I', r.conname);
  END LOOP;
  ALTER TABLE public.user_roles
    ADD CONSTRAINT user_roles_role_check
    CHECK (role IN (
      'customer',
      'gold_partner',
      'property_partner',
      'sales_rep',
      'area_manager',
      'admin',
      'swarna_admin',
      'bhumi_admin'
    ));

  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.role_permissions'::regclass AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE public.role_permissions DROP CONSTRAINT %I', r.conname);
  END LOOP;
  ALTER TABLE public.role_permissions
    ADD CONSTRAINT role_permissions_role_check
    CHECK (role IN (
      'customer',
      'gold_partner',
      'property_partner',
      'sales_rep',
      'area_manager',
      'admin',
      'swarna_admin',
      'bhumi_admin'
    ));

  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.properties'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%listing_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.properties DROP CONSTRAINT %I', r.conname);
  END LOOP;
  ALTER TABLE public.properties
    ADD CONSTRAINT properties_listing_status_check
    CHECK (listing_status IN ('draft', 'pending_approval', 'published', 'rejected', 'archived'));
END $$;

-- 2. Lifecycle, Draft/Publish/Archive & Availability columns
ALTER TABLE public.jewellery_categories
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.jewellery_products
  ADD COLUMN IF NOT EXISTS listing_status TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.jewellery_products'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%listing_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.jewellery_products DROP CONSTRAINT %I', r.conname);
  END LOOP;
  ALTER TABLE public.jewellery_products
    ADD CONSTRAINT jewellery_products_listing_status_check
    CHECK (listing_status IN ('draft', 'published', 'archived'));
END $$;

UPDATE public.jewellery_products
SET listing_status = CASE
  WHEN is_published = true AND verification_status = 'approved' THEN 'published'
  ELSE 'draft'
END
WHERE listing_status = 'draft' AND is_published = true;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_jewellery_products_status_active
  ON public.jewellery_products(listing_status, is_active, is_published, verification_status);

CREATE INDEX IF NOT EXISTS idx_properties_status_active
  ON public.properties(listing_status, is_active, availability_status);

-- 3. Brevo Email Delivery Log Table
CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  vertical TEXT CHECK (vertical IN ('swarna', 'bhumi', 'auth', 'general')),
  related_entity_type TEXT,
  related_entity_id TEXT,
  provider TEXT NOT NULL DEFAULT 'brevo_smtp',
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped_unconfigured')),
  provider_message_id TEXT,
  error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_logs_created ON public.email_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_logs_vertical ON public.email_logs(vertical, status, created_at DESC);

ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;

-- 4. Granular Vertical Permissions
INSERT INTO public.permissions (code, description, module) VALUES
  ('swarna.catalog.manage', 'Create, edit, publish, and archive Swarna jewellery products', 'swarna'),
  ('swarna.categories.manage', 'Manage Swarna jewellery categories', 'swarna'),
  ('swarna.schemes.manage', 'Manage Swarna monthly gold savings schemes', 'swarna'),
  ('swarna.leads.manage', 'Manage Swarna customer enquiries and showroom appointments', 'swarna'),
  ('swarna.analytics.read', 'View Swarna vertical analytics and email delivery logs', 'swarna'),
  ('bhumi.catalog.manage', 'Create, edit, publish, and archive Bhumi properties', 'bhumi'),
  ('bhumi.locations.manage', 'Manage Bhumi districts, cities, and localities', 'bhumi'),
  ('bhumi.leads.manage', 'Manage Bhumi property enquiries and site visits', 'bhumi'),
  ('bhumi.analytics.read', 'View Bhumi vertical analytics and email delivery logs', 'bhumi')
ON CONFLICT (code) DO NOTHING;

WITH vmap (role_name, perm_code) AS (
  VALUES
    ('swarna_admin', 'catalog.browse'),
    ('swarna_admin', 'swarna.catalog.manage'),
    ('swarna_admin', 'swarna.categories.manage'),
    ('swarna_admin', 'swarna.schemes.manage'),
    ('swarna_admin', 'gold_rates.manage'),
    ('swarna_admin', 'swarna.leads.manage'),
    ('swarna_admin', 'swarna.analytics.read'),
    ('swarna_admin', 'audit.read'),

    ('bhumi_admin', 'catalog.browse'),
    ('bhumi_admin', 'bhumi.catalog.manage'),
    ('bhumi_admin', 'bhumi.locations.manage'),
    ('bhumi_admin', 'bhumi.leads.manage'),
    ('bhumi_admin', 'bhumi.analytics.read'),
    ('bhumi_admin', 'geography.manage'),
    ('bhumi_admin', 'audit.read'),

    ('admin', 'swarna.catalog.manage'),
    ('admin', 'swarna.categories.manage'),
    ('admin', 'swarna.schemes.manage'),
    ('admin', 'swarna.leads.manage'),
    ('admin', 'swarna.analytics.read'),
    ('admin', 'bhumi.catalog.manage'),
    ('admin', 'bhumi.locations.manage'),
    ('admin', 'bhumi.leads.manage'),
    ('admin', 'bhumi.analytics.read')
)
INSERT INTO public.role_permissions (role, permission_id)
SELECT vmap.role_name, p.id
FROM vmap
JOIN public.permissions p ON p.code = vmap.perm_code
ON CONFLICT (role, permission_id) DO NOTHING;

-- 5. RLS Helper Functions for Strict Vertical Isolation
CREATE OR REPLACE FUNCTION public.is_swarna_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('swarna_admin') OR public.has_role('admin');
$$;

CREATE OR REPLACE FUNCTION public.is_bhumi_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('bhumi_admin') OR public.has_role('admin');
$$;

CREATE OR REPLACE FUNCTION public.is_any_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('admin') OR public.has_role('swarna_admin') OR public.has_role('bhumi_admin');
$$;

-- 6. Replace & Tighten RLS Policies for Vertical Admins
-- Geography (Bhumi-Admin + Super Admin ONLY)
DROP POLICY IF EXISTS "Admin manage geography states" ON public.states;
CREATE POLICY "Bhumi admin manage geography states" ON public.states FOR ALL USING (public.is_bhumi_admin());

DROP POLICY IF EXISTS "Admin manage geography districts" ON public.districts;
CREATE POLICY "Bhumi admin manage geography districts" ON public.districts FOR ALL USING (public.is_bhumi_admin());

DROP POLICY IF EXISTS "Admin manage geography cities" ON public.cities;
CREATE POLICY "Bhumi admin manage geography cities" ON public.cities FOR ALL USING (public.is_bhumi_admin());

DROP POLICY IF EXISTS "Admin manage geography localities" ON public.localities;
CREATE POLICY "Bhumi admin manage geography localities" ON public.localities FOR ALL USING (public.is_bhumi_admin());

-- Profiles (Read allowed for vertical admins; role mutation remains strictly Super Admin)
DROP POLICY IF EXISTS "Users read own profile or staff" ON public.profiles;
CREATE POLICY "Users read own profile or staff" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_any_admin() OR public.has_role('area_manager'));

DROP POLICY IF EXISTS "Users read own roles" ON public.user_roles;
CREATE POLICY "Users read own roles" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_any_admin());

-- Swarna Domain (Swarna-Admin + Partners ONLY — Bhumi-Admin is blocked)
DROP POLICY IF EXISTS "Admin manage jewellery categories" ON public.jewellery_categories;
CREATE POLICY "Swarna admin manage jewellery categories" ON public.jewellery_categories
  FOR ALL USING (public.is_swarna_admin());

DROP POLICY IF EXISTS "Admin manage gold rates" ON public.gold_rate_history;
CREATE POLICY "Swarna admin manage gold rates" ON public.gold_rate_history
  FOR ALL USING (public.is_swarna_admin());

DROP POLICY IF EXISTS "Public read published gold shops" ON public.gold_shops;
CREATE POLICY "Public read published gold shops" ON public.gold_shops
  FOR SELECT USING (is_published = true OR public.is_partner_member(partner_id) OR public.is_swarna_admin());
DROP POLICY IF EXISTS "Partner or admin manage gold shops" ON public.gold_shops;
CREATE POLICY "Partner or swarna admin manage gold shops" ON public.gold_shops
  FOR ALL USING (public.is_partner_member(partner_id) OR public.is_swarna_admin());

DROP POLICY IF EXISTS "Public read published jewellery products" ON public.jewellery_products;
CREATE POLICY "Public read published jewellery products" ON public.jewellery_products
  FOR SELECT USING (
    (is_published = true AND verification_status = 'approved' AND is_active = true AND listing_status = 'published')
    OR EXISTS (SELECT 1 FROM public.gold_shops gs WHERE gs.id = shop_id AND public.is_partner_member(gs.partner_id))
    OR public.is_swarna_admin()
  );
DROP POLICY IF EXISTS "Partner or admin manage jewellery products" ON public.jewellery_products;
CREATE POLICY "Partner or swarna admin manage jewellery products" ON public.jewellery_products
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.gold_shops gs WHERE gs.id = shop_id AND public.is_partner_member(gs.partner_id))
    OR public.is_swarna_admin()
  );

DROP POLICY IF EXISTS "Public read active gold schemes" ON public.gold_schemes;
CREATE POLICY "Public read active gold schemes" ON public.gold_schemes
  FOR SELECT USING (
    is_active = true
    OR EXISTS (SELECT 1 FROM public.gold_shops gs WHERE gs.id = shop_id AND public.is_partner_member(gs.partner_id))
    OR public.is_swarna_admin()
  );
DROP POLICY IF EXISTS "Partner or admin manage gold schemes" ON public.gold_schemes;
CREATE POLICY "Partner or swarna admin manage gold schemes" ON public.gold_schemes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.gold_shops gs WHERE gs.id = shop_id AND public.is_partner_member(gs.partner_id))
    OR public.is_swarna_admin()
  );

-- Bhumi Domain (Bhumi-Admin + Partners ONLY — Swarna-Admin is blocked)
DROP POLICY IF EXISTS "Partner or admin manage builders" ON public.builders;
CREATE POLICY "Partner or bhumi admin manage builders" ON public.builders
  FOR ALL USING (public.is_partner_member(partner_id) OR public.is_bhumi_admin());

DROP POLICY IF EXISTS "Public read published properties" ON public.properties;
CREATE POLICY "Public read published properties" ON public.properties
  FOR SELECT USING (
    (listing_status = 'published' AND is_active = true AND availability_status <> 'inactive')
    OR public.is_partner_member(partner_id)
    OR public.is_bhumi_admin()
  );
DROP POLICY IF EXISTS "Partner or admin manage properties" ON public.properties;
CREATE POLICY "Partner or bhumi admin manage properties" ON public.properties
  FOR ALL USING (public.is_partner_member(partner_id) OR public.is_bhumi_admin());

DROP POLICY IF EXISTS "Public read published property images" ON public.property_images;
CREATE POLICY "Public read published property images" ON public.property_images
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.id = property_id AND (
        (p.listing_status = 'published' AND p.is_active = true)
        OR public.is_partner_member(p.partner_id)
        OR public.is_bhumi_admin()
      )
    )
  );
DROP POLICY IF EXISTS "Partner or admin manage property images" ON public.property_images;
CREATE POLICY "Partner or bhumi admin manage property images" ON public.property_images
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND (public.is_partner_member(p.partner_id) OR public.is_bhumi_admin()))
  );

DROP POLICY IF EXISTS "Partner or admin read property docs" ON public.property_documents;
CREATE POLICY "Partner or bhumi admin read property docs" ON public.property_documents
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND (public.is_partner_member(p.partner_id) OR public.is_bhumi_admin()))
  );
DROP POLICY IF EXISTS "Partner insert or admin manage property docs" ON public.property_documents;
CREATE POLICY "Partner insert or bhumi admin manage property docs" ON public.property_documents
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND (public.is_partner_member(p.partner_id) OR public.is_bhumi_admin()))
  );

DROP POLICY IF EXISTS "Partner or admin manage property amenities" ON public.property_amenities;
CREATE POLICY "Partner or bhumi admin manage property amenities" ON public.property_amenities
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND (public.is_partner_member(p.partner_id) OR public.is_bhumi_admin()))
  );

-- Partners (Scoped to vertical for Swarna-Admin vs Bhumi-Admin)
DROP POLICY IF EXISTS "Public read approved partner profiles" ON public.partner_profiles;
CREATE POLICY "Public read approved partner profiles" ON public.partner_profiles
  FOR SELECT USING (
    approval_status = 'approved'
    OR public.is_partner_member(id)
    OR public.is_admin()
    OR (vertical IN ('swarna', 'both') AND public.is_swarna_admin())
    OR (vertical IN ('bhumi', 'both') AND public.is_bhumi_admin())
  );

-- CRM Leads, Notes, Visits & Bookings (Strictly Vertical-Scoped for Vertical Admins)
DROP POLICY IF EXISTS "Scoped lead read" ON public.leads;
CREATE POLICY "Scoped lead read" ON public.leads
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_assigned_rep(assigned_rep_id)
    OR (partner_id IS NOT NULL AND public.is_partner_member(partner_id))
    OR public.is_area_manager_for_city(city_id, district_id)
    OR (vertical = 'swarna' AND public.is_swarna_admin())
    OR (vertical = 'bhumi' AND public.is_bhumi_admin())
  );

DROP POLICY IF EXISTS "Authorized lead update" ON public.leads;
CREATE POLICY "Authorized lead update" ON public.leads
  FOR UPDATE USING (
    public.is_assigned_rep(assigned_rep_id)
    OR (partner_id IS NOT NULL AND public.is_partner_member(partner_id))
    OR public.is_area_manager_for_city(city_id, district_id)
    OR (vertical = 'swarna' AND public.is_swarna_admin())
    OR (vertical = 'bhumi' AND public.is_bhumi_admin())
  );

DROP POLICY IF EXISTS "Scoped lead activities read" ON public.lead_activities;
CREATE POLICY "Scoped lead activities read" ON public.lead_activities
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.leads l WHERE l.id = lead_id AND (
        (l.customer_id = auth.uid() AND customer_visible = true)
        OR public.is_assigned_rep(l.assigned_rep_id)
        OR (l.partner_id IS NOT NULL AND public.is_partner_member(l.partner_id))
        OR public.is_area_manager_for_city(l.city_id, l.district_id)
        OR (l.vertical = 'swarna' AND public.is_swarna_admin())
        OR (l.vertical = 'bhumi' AND public.is_bhumi_admin())
      )
    )
  );

DROP POLICY IF EXISTS "Staff only lead notes" ON public.lead_notes;
CREATE POLICY "Staff only lead notes" ON public.lead_notes
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.leads l WHERE l.id = lead_id AND (
        public.is_assigned_rep(l.assigned_rep_id)
        OR public.is_area_manager_for_city(l.city_id, l.district_id)
        OR (l.vertical = 'swarna' AND public.is_swarna_admin())
        OR (l.vertical = 'bhumi' AND public.is_bhumi_admin())
      )
    )
  );

DROP POLICY IF EXISTS "Scoped site visits" ON public.site_visits;
CREATE POLICY "Scoped site visits" ON public.site_visits
  FOR ALL USING (
    customer_id = auth.uid()
    OR public.is_assigned_rep(rep_id)
    OR (partner_id IS NOT NULL AND public.is_partner_member(partner_id))
    OR public.has_role('area_manager')
    OR public.is_bhumi_admin()
  );

DROP POLICY IF EXISTS "Scoped showroom appointments" ON public.showroom_appointments;
CREATE POLICY "Scoped showroom appointments" ON public.showroom_appointments
  FOR ALL USING (
    customer_id = auth.uid()
    OR public.is_assigned_rep(rep_id)
    OR (partner_id IS NOT NULL AND public.is_partner_member(partner_id))
    OR public.has_role('area_manager')
    OR public.is_swarna_admin()
  );

DROP POLICY IF EXISTS "Scoped booking requests" ON public.booking_requests;
CREATE POLICY "Scoped booking requests" ON public.booking_requests
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_partner_member(partner_id)
    OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id AND public.is_assigned_rep(l.assigned_rep_id))
    OR (vertical = 'swarna' AND public.is_swarna_admin())
    OR (vertical = 'bhumi' AND public.is_bhumi_admin())
  );

DROP POLICY IF EXISTS "Scoped bookings" ON public.bookings;
CREATE POLICY "Scoped bookings" ON public.bookings
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_partner_member(partner_id)
    OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id AND public.is_assigned_rep(l.assigned_rep_id))
    OR (vertical = 'swarna' AND public.is_swarna_admin())
    OR (vertical = 'bhumi' AND public.is_bhumi_admin())
  );

-- Email Logs RLS (Vertical Admins see only their vertical; Super Admin sees all; Customers cannot read)
DROP POLICY IF EXISTS "Vertical admins read scoped email logs" ON public.email_logs;
CREATE POLICY "Vertical admins read scoped email logs" ON public.email_logs
  FOR SELECT USING (
    public.is_admin()
    OR (vertical = 'swarna' AND public.is_swarna_admin())
    OR (vertical = 'bhumi' AND public.is_bhumi_admin())
  );

-- Audit Logs (Vertical Admins see their vertical entity logs + own logs)
DROP POLICY IF EXISTS "Admin read audit logs" ON public.audit_logs;
CREATE POLICY "Admin or vertical admin read audit logs" ON public.audit_logs
  FOR SELECT USING (
    public.is_admin()
    OR actor_id = auth.uid()
    OR (public.has_role('swarna_admin') AND entity_type IN ('gold_shop', 'jewellery_category', 'jewellery_product', 'gold_scheme', 'gold_rate_history', 'swarna_lead'))
    OR (public.has_role('bhumi_admin') AND entity_type IN ('property', 'builder', 'city', 'locality', 'district', 'bhumi_lead'))
  );

-- 7. Safe Customer Auto-Profile Trigger on auth.users (NEVER assigns admin roles)
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_phone TEXT;
  v_city_id UUID;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(NEW.email, '@', 1)
  );
  v_phone := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'phone'), '');

  BEGIN
    v_city_id := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'preferred_city_id'), '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    v_city_id := NULL;
  END;

  INSERT INTO public.profiles (id, email, full_name, phone, preferred_city_id)
  VALUES (NEW.id, lower(NEW.email), v_full_name, v_phone, v_city_id)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'customer')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();
