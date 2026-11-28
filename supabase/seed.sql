-- ============================================================================
-- SwarnaBhumi DEVELOPMENT-ONLY Seed Data
-- WARNING: Clearly marked sample data for Talcher, Angul & Bhubaneswar pilot
-- development and automated verification. Do NOT load blindly into production.
-- ============================================================================

-- 1. Geography: India -> Odisha -> Pilot & Expansion Districts/Cities/Localities
INSERT INTO public.states (id, name, code, country, is_active) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Odisha', 'OD', 'India', true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.districts (id, state_id, name, is_active) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Angul', true),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Khordha', true),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Cuttack', true),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Sambalpur', true),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Sundargarh', true)
ON CONFLICT (state_id, name) DO NOTHING;

INSERT INTO public.cities (id, district_id, name, is_pilot, is_operational, latitude, longitude) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Talcher', true, true, 20.950200, 85.216800),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Angul', true, true, 20.840900, 85.101600),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'Bhubaneswar', false, true, 20.296100, 85.824500),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000003', 'Cuttack', false, false, 20.462500, 85.883000),
  ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000004', 'Sambalpur', false, false, 21.466900, 83.981200),
  ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000005', 'Rourkela', false, false, 22.260400, 84.853600)
ON CONFLICT (district_id, name) DO NOTHING;

INSERT INTO public.localities (id, city_id, name, pincode, is_active) VALUES
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Handidhua', '759100', true),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'Hatisalpara', '759100', true),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'Deulabeda', '759100', true),
  ('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000002', 'Amalapada', '759122', true),
  ('40000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000002', 'Hakimpada', '759143', true),
  ('40000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000002', 'Nalco Nagar', '759145', true),
  ('40000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000003', 'Patia', '751024', true),
  ('40000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000003', 'Khandagiri', '751030', true)
ON CONFLICT (city_id, name) DO NOTHING;

-- 2. Jewellery Categories
INSERT INTO public.jewellery_categories (id, name, slug, description, display_order) VALUES
  ('50000000-0000-4000-8000-000000000001', 'Necklaces & Harams', 'necklaces', 'Traditional Odia bridal necklaces, chokers, and temple harams', 1),
  ('50000000-0000-4000-8000-000000000002', 'Bangles & Kadas', 'bangles', '22K gold bangles, Sankha-inspired gold kadas, and daily wear bracelets', 2),
  ('50000000-0000-4000-8000-000000000003', 'Rings & Earrings', 'rings-earrings', 'Gold rings, jhumkas, and stud collections', 3),
  ('50000000-0000-4000-8000-000000000004', 'Coins & Bars', 'coins-bars', '24K 999 purity investment gold coins and bullion bars', 4),
  ('50000000-0000-4000-8000-000000000005', 'Mangalsutras & Chains', 'mangalsutras-chains', 'Everyday and ceremonial gold chains and mangalsutras', 5)
ON CONFLICT (slug) DO NOTHING;
