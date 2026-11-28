-- ============================================================================
-- Seed Canonical RBAC Permissions & Default Platform Settings
-- Safe for both Production and Development environments
-- ============================================================================

INSERT INTO public.permissions (code, description, module) VALUES
  ('catalog.browse', 'Browse published Swarna and Bhumi listings', 'catalog'),
  ('favourites.manage', 'Manage personal favourites and recently viewed items', 'customer'),
  ('leads.create', 'Submit enquiries, visit requests, and booking interest', 'crm'),
  ('leads.read_own', 'View own submitted enquiry tracking milestones', 'crm'),
  ('leads.manage_assigned', 'Manage leads assigned to self as sales representative', 'crm'),
  ('leads.manage_territory', 'Monitor and reassign leads within assigned territories', 'crm'),
  ('leads.manage_all', 'Full CRM lead administration across all territories', 'crm'),
  ('partner.onboard', 'Submit partner registration and compliance documents', 'partner'),
  ('partner.manage_listings', 'Create and update own shops, products, and properties', 'partner'),
  ('partner.approve', 'Approve or reject partner applications and listings', 'admin'),
  ('gold_rates.manage', 'Publish and update official platform reference gold rates', 'swarna'),
  ('bookings.request', 'Submit booking requests for gold or real estate', 'bookings'),
  ('bookings.manage', 'Confirm and progress bookings and transactions', 'bookings'),
  ('commissions.configure', 'Configure commission rules and record settlements', 'revenue'),
  ('commissions.view_own', 'View own partner commission statements', 'revenue'),
  ('geography.manage', 'Manage states, districts, cities, and localities', 'admin'),
  ('audit.read', 'Inspect platform audit logs and settings', 'admin')
ON CONFLICT (code) DO NOTHING;

WITH role_map (role_name, perm_code) AS (
  VALUES
    ('customer', 'catalog.browse'),
    ('customer', 'favourites.manage'),
    ('customer', 'leads.create'),
    ('customer', 'leads.read_own'),
    ('customer', 'bookings.request'),

    ('gold_partner', 'catalog.browse'),
    ('gold_partner', 'partner.onboard'),
    ('gold_partner', 'partner.manage_listings'),
    ('gold_partner', 'bookings.manage'),
    ('gold_partner', 'commissions.view_own'),

    ('property_partner', 'catalog.browse'),
    ('property_partner', 'partner.onboard'),
    ('property_partner', 'partner.manage_listings'),
    ('property_partner', 'bookings.manage'),
    ('property_partner', 'commissions.view_own'),

    ('sales_rep', 'catalog.browse'),
    ('sales_rep', 'leads.manage_assigned'),
    ('sales_rep', 'bookings.request'),

    ('area_manager', 'catalog.browse'),
    ('area_manager', 'leads.manage_assigned'),
    ('area_manager', 'leads.manage_territory'),

    ('admin', 'catalog.browse'),
    ('admin', 'favourites.manage'),
    ('admin', 'leads.create'),
    ('admin', 'leads.read_own'),
    ('admin', 'leads.manage_assigned'),
    ('admin', 'leads.manage_territory'),
    ('admin', 'leads.manage_all'),
    ('admin', 'partner.onboard'),
    ('admin', 'partner.manage_listings'),
    ('admin', 'partner.approve'),
    ('admin', 'gold_rates.manage'),
    ('admin', 'bookings.request'),
    ('admin', 'bookings.manage'),
    ('admin', 'commissions.configure'),
    ('admin', 'commissions.view_own'),
    ('admin', 'geography.manage'),
    ('admin', 'audit.read')
)
INSERT INTO public.role_permissions (role, permission_id)
SELECT rm.role_name, p.id
FROM role_map rm
JOIN public.permissions p ON p.code = rm.perm_code
ON CONFLICT (role, permission_id) DO NOTHING;

INSERT INTO public.platform_settings (key, value, description) VALUES
  ('real_payments_enabled', 'false'::jsonb, 'Must remain false until merchant gateway & regulatory approvals exist'),
  ('auto_assign_leads', 'true'::jsonb, 'Automatically assign new enquiries to eligible territory sales reps'),
  ('pilot_region_label', '"Talcher & Angul, Odisha"'::jsonb, 'Primary pilot operational region label'),
  ('gst_gold_default_pct', '3.0'::jsonb, 'Standard Indian GST percentage on gold jewellery')
ON CONFLICT (key) DO NOTHING;
