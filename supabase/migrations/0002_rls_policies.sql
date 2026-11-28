-- ============================================================================
-- SwarnaBhumi Row Level Security (RLS) Policies & Helper Functions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.has_role(target_role TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = target_role
      AND ur.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('admin');
$$;

CREATE OR REPLACE FUNCTION public.is_partner_member(target_partner_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.partner_profiles pp
    WHERE pp.id = target_partner_id AND pp.owner_user_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.partner_users pu
    WHERE pu.partner_id = target_partner_id
      AND pu.user_id = auth.uid()
      AND pu.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_rep(target_rep_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.sales_representatives sr
    WHERE sr.id = target_rep_id
      AND sr.user_id = auth.uid()
      AND sr.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_area_manager_for_city(target_city_id UUID, target_district_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('area_manager') AND EXISTS (
    SELECT 1
    FROM public.sales_representatives sr
    JOIN public.sales_territories st ON st.rep_id = sr.id
    WHERE sr.user_id = auth.uid()
      AND sr.is_active = true
      AND (
        (target_city_id IS NOT NULL AND st.city_id = target_city_id)
        OR (target_district_id IS NOT NULL AND st.district_id = target_district_id)
      )
  );
$$;

-- Enable RLS across all tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'states','districts','cities','localities','profiles','user_roles',
    'permissions','role_permissions','partner_profiles','partner_documents',
    'partner_agreements','partner_users','gold_shops','jewellery_categories',
    'jewellery_products','gold_schemes','gold_rate_history','builders',
    'properties','property_images','property_documents','property_amenities',
    'verification_requests','verification_reviews','sales_representatives',
    'sales_territories','assignment_rules','leads','lead_assignments',
    'lead_activities','lead_notes','follow_ups','site_visits',
    'showroom_appointments','visit_feedback','booking_requests','bookings',
    'booking_events','transactions','payment_records','commission_rules',
    'commission_settlements','commission_records','favourites',
    'recently_viewed','notifications','customer_addresses','support_tickets',
    'ticket_messages','offers','audit_logs','platform_settings'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- Public Read Tables (Geography, Categories, Rates, Published Listings, Offers)
CREATE POLICY "Public read geography states" ON public.states FOR SELECT USING (true);
CREATE POLICY "Public read geography districts" ON public.districts FOR SELECT USING (true);
CREATE POLICY "Public read geography cities" ON public.cities FOR SELECT USING (true);
CREATE POLICY "Public read geography localities" ON public.localities FOR SELECT USING (true);
CREATE POLICY "Admin manage geography states" ON public.states FOR ALL USING (public.is_admin());
CREATE POLICY "Admin manage geography districts" ON public.districts FOR ALL USING (public.is_admin());
CREATE POLICY "Admin manage geography cities" ON public.cities FOR ALL USING (public.is_admin());
CREATE POLICY "Admin manage geography localities" ON public.localities FOR ALL USING (public.is_admin());

CREATE POLICY "Public read jewellery categories" ON public.jewellery_categories FOR SELECT USING (true);
CREATE POLICY "Admin manage jewellery categories" ON public.jewellery_categories FOR ALL USING (public.is_admin());

CREATE POLICY "Public read gold rates" ON public.gold_rate_history FOR SELECT USING (true);
CREATE POLICY "Admin manage gold rates" ON public.gold_rate_history FOR ALL USING (public.is_admin());

CREATE POLICY "Public read active offers" ON public.offers FOR SELECT USING (is_active = true OR public.is_admin());
CREATE POLICY "Admin manage offers" ON public.offers FOR ALL USING (public.is_admin());

-- Profiles & RBAC
CREATE POLICY "Users read own profile or staff" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin() OR public.has_role('area_manager'));
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin());
CREATE POLICY "Admin manage profiles" ON public.profiles
  FOR ALL USING (public.is_admin());

CREATE POLICY "Users read own roles" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Admin manage roles" ON public.user_roles
  FOR ALL USING (public.is_admin());

CREATE POLICY "Authenticated read permissions" ON public.permissions FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated read role_permissions" ON public.role_permissions FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admin manage permissions" ON public.permissions FOR ALL USING (public.is_admin());
CREATE POLICY "Admin manage role_permissions" ON public.role_permissions FOR ALL USING (public.is_admin());

-- Partners
CREATE POLICY "Public read approved partner profiles" ON public.partner_profiles
  FOR SELECT USING (approval_status = 'approved' OR public.is_partner_member(id) OR public.is_admin());
CREATE POLICY "Users create partner profile" ON public.partner_profiles
  FOR INSERT WITH CHECK (owner_user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Partner or admin update partner profile" ON public.partner_profiles
  FOR UPDATE USING (public.is_partner_member(id) OR public.is_admin());

CREATE POLICY "Partner or admin read partner documents" ON public.partner_documents
  FOR SELECT USING (public.is_partner_member(partner_id) OR public.is_admin());
CREATE POLICY "Partner or admin insert partner documents" ON public.partner_documents
  FOR INSERT WITH CHECK (public.is_partner_member(partner_id) OR public.is_admin());
CREATE POLICY "Admin update partner documents" ON public.partner_documents
  FOR UPDATE USING (public.is_admin());

CREATE POLICY "Partner or admin read agreements" ON public.partner_agreements
  FOR SELECT USING (public.is_partner_member(partner_id) OR public.is_admin());
CREATE POLICY "Admin manage agreements" ON public.partner_agreements
  FOR ALL USING (public.is_admin());

CREATE POLICY "Partner owner or admin manage partner users" ON public.partner_users
  FOR ALL USING (public.is_partner_member(partner_id) OR public.is_admin());

-- Swarna Shops, Products, Schemes
CREATE POLICY "Public read published gold shops" ON public.gold_shops
  FOR SELECT USING (is_published = true OR public.is_partner_member(partner_id) OR public.is_admin());
CREATE POLICY "Partner or admin manage gold shops" ON public.gold_shops
  FOR ALL USING (public.is_partner_member(partner_id) OR public.is_admin());

CREATE POLICY "Public read published jewellery products" ON public.jewellery_products
  FOR SELECT USING (
    (is_published = true AND verification_status = 'approved')
    OR EXISTS (SELECT 1 FROM public.gold_shops gs WHERE gs.id = shop_id AND public.is_partner_member(gs.partner_id))
    OR public.is_admin()
  );
CREATE POLICY "Partner or admin manage jewellery products" ON public.jewellery_products
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.gold_shops gs WHERE gs.id = shop_id AND public.is_partner_member(gs.partner_id))
    OR public.is_admin()
  );

CREATE POLICY "Public read active gold schemes" ON public.gold_schemes
  FOR SELECT USING (
    is_active = true
    OR EXISTS (SELECT 1 FROM public.gold_shops gs WHERE gs.id = shop_id AND public.is_partner_member(gs.partner_id))
    OR public.is_admin()
  );
CREATE POLICY "Partner or admin manage gold schemes" ON public.gold_schemes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.gold_shops gs WHERE gs.id = shop_id AND public.is_partner_member(gs.partner_id))
    OR public.is_admin()
  );

-- Bhumi Builders, Properties, Docs, Images, Amenities
CREATE POLICY "Public read builders" ON public.builders FOR SELECT USING (true);
CREATE POLICY "Partner or admin manage builders" ON public.builders
  FOR ALL USING (public.is_partner_member(partner_id) OR public.is_admin());

CREATE POLICY "Public read published properties" ON public.properties
  FOR SELECT USING (listing_status = 'published' OR public.is_partner_member(partner_id) OR public.is_admin());
CREATE POLICY "Partner or admin manage properties" ON public.properties
  FOR ALL USING (public.is_partner_member(partner_id) OR public.is_admin());

CREATE POLICY "Public read published property images" ON public.property_images
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.id = property_id AND (p.listing_status = 'published' OR public.is_partner_member(p.partner_id) OR public.is_admin())
    )
  );
CREATE POLICY "Partner or admin manage property images" ON public.property_images
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND (public.is_partner_member(p.partner_id) OR public.is_admin()))
  );

CREATE POLICY "Partner or admin read property docs" ON public.property_documents
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND (public.is_partner_member(p.partner_id) OR public.is_admin()))
  );
CREATE POLICY "Partner insert or admin manage property docs" ON public.property_documents
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND (public.is_partner_member(p.partner_id) OR public.is_admin()))
  );

CREATE POLICY "Public read property amenities" ON public.property_amenities FOR SELECT USING (true);
CREATE POLICY "Partner or admin manage property amenities" ON public.property_amenities
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND (public.is_partner_member(p.partner_id) OR public.is_admin()))
  );

-- Verification
CREATE POLICY "Requester or admin view verification requests" ON public.verification_requests
  FOR SELECT USING (requested_by = auth.uid() OR public.is_admin());
CREATE POLICY "Users create verification requests" ON public.verification_requests
  FOR INSERT WITH CHECK (requested_by = auth.uid() OR public.is_admin());
CREATE POLICY "Admin manage verification" ON public.verification_requests FOR UPDATE USING (public.is_admin());
CREATE POLICY "Admin manage verification reviews" ON public.verification_reviews FOR ALL USING (public.is_admin());

-- Sales Team & Assignment Rules
CREATE POLICY "Staff read sales reps" ON public.sales_representatives
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin() OR public.has_role('area_manager'));
CREATE POLICY "Admin manage sales reps" ON public.sales_representatives FOR ALL USING (public.is_admin());

CREATE POLICY "Staff read sales territories" ON public.sales_territories
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.sales_representatives sr WHERE sr.id = rep_id AND sr.user_id = auth.uid())
    OR public.is_admin()
    OR public.has_role('area_manager')
  );
CREATE POLICY "Admin manage sales territories" ON public.sales_territories FOR ALL USING (public.is_admin());

CREATE POLICY "Admin and managers read assignment rules" ON public.assignment_rules
  FOR SELECT USING (public.is_admin() OR public.has_role('area_manager'));
CREATE POLICY "Admin manage assignment rules" ON public.assignment_rules FOR ALL USING (public.is_admin());

-- CRM Leads, Assignments, Activities, Notes, Follow-ups
CREATE POLICY "Scoped lead read" ON public.leads
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_assigned_rep(assigned_rep_id)
    OR (partner_id IS NOT NULL AND public.is_partner_member(partner_id))
    OR public.is_area_manager_for_city(city_id, district_id)
    OR public.is_admin()
  );
CREATE POLICY "Authenticated create leads" ON public.leads
  FOR INSERT WITH CHECK (customer_id = auth.uid() OR customer_id IS NULL OR public.is_admin());
CREATE POLICY "Authorized lead update" ON public.leads
  FOR UPDATE USING (
    public.is_assigned_rep(assigned_rep_id)
    OR (partner_id IS NOT NULL AND public.is_partner_member(partner_id))
    OR public.is_area_manager_for_city(city_id, district_id)
    OR public.is_admin()
  );

CREATE POLICY "Staff read lead assignments" ON public.lead_assignments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.leads l WHERE l.id = lead_id AND (
        public.is_assigned_rep(l.assigned_rep_id)
        OR public.is_area_manager_for_city(l.city_id, l.district_id)
        OR public.is_admin()
      )
    )
  );
CREATE POLICY "Admin or manager insert assignments" ON public.lead_assignments
  FOR INSERT WITH CHECK (public.is_admin() OR public.has_role('area_manager'));

CREATE POLICY "Scoped lead activities read" ON public.lead_activities
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.leads l WHERE l.id = lead_id AND (
        (l.customer_id = auth.uid() AND customer_visible = true)
        OR public.is_assigned_rep(l.assigned_rep_id)
        OR (l.partner_id IS NOT NULL AND public.is_partner_member(l.partner_id))
        OR public.is_area_manager_for_city(l.city_id, l.district_id)
        OR public.is_admin()
      )
    )
  );
CREATE POLICY "Staff insert lead activities" ON public.lead_activities
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- CRITICAL: Customers NEVER see internal lead notes
CREATE POLICY "Staff only lead notes" ON public.lead_notes
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.leads l WHERE l.id = lead_id AND (
        public.is_assigned_rep(l.assigned_rep_id)
        OR public.is_area_manager_for_city(l.city_id, l.district_id)
        OR public.is_admin()
      )
    )
  );

CREATE POLICY "Staff manage follow ups" ON public.follow_ups
  FOR ALL USING (
    public.is_assigned_rep(rep_id)
    OR public.has_role('area_manager')
    OR public.is_admin()
  );

-- Visits
CREATE POLICY "Scoped site visits" ON public.site_visits
  FOR ALL USING (
    customer_id = auth.uid()
    OR public.is_assigned_rep(rep_id)
    OR (partner_id IS NOT NULL AND public.is_partner_member(partner_id))
    OR public.has_role('area_manager')
    OR public.is_admin()
  );

CREATE POLICY "Scoped showroom appointments" ON public.showroom_appointments
  FOR ALL USING (
    customer_id = auth.uid()
    OR public.is_assigned_rep(rep_id)
    OR (partner_id IS NOT NULL AND public.is_partner_member(partner_id))
    OR public.has_role('area_manager')
    OR public.is_admin()
  );

CREATE POLICY "Staff and customer visit feedback" ON public.visit_feedback
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.leads l WHERE l.id = lead_id AND (
        public.is_assigned_rep(l.assigned_rep_id)
        OR public.is_area_manager_for_city(l.city_id, l.district_id)
        OR public.is_admin()
      )
    )
  );

-- Bookings & Transactions
CREATE POLICY "Scoped booking requests" ON public.booking_requests
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_partner_member(partner_id)
    OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id AND public.is_assigned_rep(l.assigned_rep_id))
    OR public.is_admin()
  );
CREATE POLICY "Customer or rep insert booking requests" ON public.booking_requests
  FOR INSERT WITH CHECK (customer_id = auth.uid() OR public.is_admin() OR public.has_role('sales_rep'));
CREATE POLICY "Partner or admin update booking requests" ON public.booking_requests
  FOR UPDATE USING (public.is_partner_member(partner_id) OR public.is_admin());

CREATE POLICY "Scoped bookings" ON public.bookings
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_partner_member(partner_id)
    OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id AND public.is_assigned_rep(l.assigned_rep_id))
    OR public.is_admin()
  );
CREATE POLICY "Partner or admin manage bookings" ON public.bookings
  FOR ALL USING (public.is_partner_member(partner_id) OR public.is_admin());

CREATE POLICY "Scoped booking events" ON public.booking_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND (
        b.customer_id = auth.uid() OR public.is_partner_member(b.partner_id) OR public.is_admin()
      )
    )
  );
CREATE POLICY "Partner or admin insert booking events" ON public.booking_events
  FOR INSERT WITH CHECK (public.is_admin() OR public.has_role('gold_partner') OR public.has_role('property_partner'));

CREATE POLICY "Scoped transactions" ON public.transactions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND (
        b.customer_id = auth.uid() OR public.is_partner_member(b.partner_id) OR public.is_admin()
      )
    )
  );
CREATE POLICY "Admin or partner manage transactions" ON public.transactions
  FOR ALL USING (public.is_admin());

CREATE POLICY "Scoped payment records" ON public.payment_records
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND (
        b.customer_id = auth.uid() OR public.is_partner_member(b.partner_id) OR public.is_admin()
      )
    )
  );
CREATE POLICY "Admin or partner insert payment records" ON public.payment_records
  FOR INSERT WITH CHECK (public.is_admin() OR public.has_role('gold_partner') OR public.has_role('property_partner'));

-- Commissions
CREATE POLICY "Admin manage commission rules" ON public.commission_rules FOR ALL USING (public.is_admin());
CREATE POLICY "Partner read own commission rules" ON public.commission_rules
  FOR SELECT USING (partner_id IS NOT NULL AND public.is_partner_member(partner_id));

CREATE POLICY "Scoped commission records" ON public.commission_records
  FOR SELECT USING (public.is_partner_member(partner_id) OR public.is_admin());
CREATE POLICY "Admin manage commission records" ON public.commission_records FOR ALL USING (public.is_admin());

CREATE POLICY "Scoped commission settlements" ON public.commission_settlements
  FOR SELECT USING ((partner_id IS NOT NULL AND public.is_partner_member(partner_id)) OR public.is_admin());
CREATE POLICY "Admin manage commission settlements" ON public.commission_settlements FOR ALL USING (public.is_admin());

-- Customer Personal Data
CREATE POLICY "User owns favourites" ON public.favourites FOR ALL USING (user_id = auth.uid());
CREATE POLICY "User owns recently viewed" ON public.recently_viewed FOR ALL USING (user_id = auth.uid());
CREATE POLICY "User owns notifications" ON public.notifications FOR ALL USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "User owns addresses" ON public.customer_addresses FOR ALL USING (user_id = auth.uid());

-- Support & Admin
CREATE POLICY "User or admin support tickets" ON public.support_tickets
  FOR ALL USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "User or admin ticket messages" ON public.ticket_messages
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.support_tickets st WHERE st.id = ticket_id AND (st.user_id = auth.uid() OR public.is_admin()))
  );

CREATE POLICY "Admin read audit logs" ON public.audit_logs FOR SELECT USING (public.is_admin());
CREATE POLICY "Authenticated insert audit logs" ON public.audit_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Public read non-sensitive platform settings" ON public.platform_settings FOR SELECT USING (true);
CREATE POLICY "Admin manage platform settings" ON public.platform_settings FOR ALL USING (public.is_admin());
