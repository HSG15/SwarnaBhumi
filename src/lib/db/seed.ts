import type { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "@/lib/auth/crypto";
import { getLocalPg } from "@/lib/db/local-pg";

export const DEV_SEED_IDS = {
  ADMIN_USER: "90000000-0000-4000-8000-000000000001",
  MANAGER_USER: "90000000-0000-4000-8000-000000000002",
  REP_TALCHER_USER: "90000000-0000-4000-8000-000000000003",
  REP_BBSR_USER: "90000000-0000-4000-8000-000000000004",
  PARTNER_GOLD_USER: "90000000-0000-4000-8000-000000000005",
  PARTNER_BHUMI_USER: "90000000-0000-4000-8000-000000000006",
  CUSTOMER_1_USER: "90000000-0000-4000-8000-000000000007",
  CUSTOMER_2_USER: "90000000-0000-4000-8000-000000000008",
  SWARNA_ADMIN_USER: "90000000-0000-4000-8000-000000000009",
  BHUMI_ADMIN_USER: "90000000-0000-4000-8000-000000000010",

  ODISHA_STATE: "10000000-0000-4000-8000-000000000001",
  ANGUL_DISTRICT: "20000000-0000-4000-8000-000000000001",
  KHORDHA_DISTRICT: "20000000-0000-4000-8000-000000000002",
  TALCHER_CITY: "30000000-0000-4000-8000-000000000001",
  ANGUL_CITY: "30000000-0000-4000-8000-000000000002",
  BBSR_CITY: "30000000-0000-4000-8000-000000000003",

  PARTNER_GOLD_1: "a0000000-0000-4000-8000-000000000001",
  PARTNER_BHUMI_1: "a0000000-0000-4000-8000-000000000002",
  SHOP_KALINGA: "b0000000-0000-4000-8000-000000000001",
  SHOP_HINGULA: "b0000000-0000-4000-8000-000000000002",
  BUILDER_MAHANADI: "c0000000-0000-4000-8000-000000000001",

  REP_TALCHER: "d0000000-0000-4000-8000-000000000001",
  REP_BBSR: "d0000000-0000-4000-8000-000000000002",
  REP_MANAGER: "d0000000-0000-4000-8000-000000000003",
};

export const DEV_SEED_PASSWORD = "SwarnaBhumi@Dev2026";

export async function seedDatabase(pgArg?: PGlite): Promise<void> {
  const pg = pgArg ?? (await getLocalPg());

  const seedSqlPath = path.join(process.cwd(), "supabase", "seed.sql");
  if (fs.existsSync(seedSqlPath)) {
    await pg.exec(fs.readFileSync(seedSqlPath, "utf8"));
  }

  // Check if already seeded with dev users (including vertical admins)
  const existingAdmins = await pg.query<{ id: string }>(
    `SELECT id FROM public.profiles WHERE id = ANY($1::uuid[])`,
    [[DEV_SEED_IDS.ADMIN_USER, DEV_SEED_IDS.SWARNA_ADMIN_USER, DEV_SEED_IDS.BHUMI_ADMIN_USER]]
  );
  if (existingAdmins.rows.length >= 3) {
    return;
  }

  const devHash = hashPassword(DEV_SEED_PASSWORD);

  const users: Array<{
    id: string;
    email: string;
    fullName: string;
    phone: string;
    role: string;
    cityId: string;
  }> = [
    {
      id: DEV_SEED_IDS.ADMIN_USER,
      email: "admin@swarnabhumi.dev",
      fullName: "Arjun Patnaik (Platform Admin)",
      phone: "+91-9437000001",
      role: "admin",
      cityId: DEV_SEED_IDS.BBSR_CITY,
    },
    {
      id: DEV_SEED_IDS.MANAGER_USER,
      email: "manager.angul@swarnabhumi.dev",
      fullName: "Debasis Mishra (Angul Area Manager)",
      phone: "+91-9437000002",
      role: "area_manager",
      cityId: DEV_SEED_IDS.ANGUL_CITY,
    },
    {
      id: DEV_SEED_IDS.REP_TALCHER_USER,
      email: "rep.talcher@swarnabhumi.dev",
      fullName: "Sritam Behera (Talcher Sales Rep)",
      phone: "+91-9437000003",
      role: "sales_rep",
      cityId: DEV_SEED_IDS.TALCHER_CITY,
    },
    {
      id: DEV_SEED_IDS.REP_BBSR_USER,
      email: "rep.bhubaneswar@swarnabhumi.dev",
      fullName: "Lopamudra Sahoo (Bhubaneswar Sales Rep)",
      phone: "+91-9437000004",
      role: "sales_rep",
      cityId: DEV_SEED_IDS.BBSR_CITY,
    },
    {
      id: DEV_SEED_IDS.PARTNER_GOLD_USER,
      email: "partner.gold@swarnabhumi.dev",
      fullName: "Ramesh Sahu (Kalinga Heritage Jewellers)",
      phone: "+91-9437000005",
      role: "gold_partner",
      cityId: DEV_SEED_IDS.TALCHER_CITY,
    },
    {
      id: DEV_SEED_IDS.PARTNER_BHUMI_USER,
      email: "partner.bhumi@swarnabhumi.dev",
      fullName: "Pravat Kumar Nayak (Mahanadi Infratech)",
      phone: "+91-9437000006",
      role: "property_partner",
      cityId: DEV_SEED_IDS.ANGUL_CITY,
    },
    {
      id: DEV_SEED_IDS.CUSTOMER_1_USER,
      email: "customer@swarnabhumi.dev",
      fullName: "Subham Mohanty (Demo Customer)",
      phone: "+91-9437000007",
      role: "customer",
      cityId: DEV_SEED_IDS.TALCHER_CITY,
    },
    {
      id: DEV_SEED_IDS.CUSTOMER_2_USER,
      email: "customer2@swarnabhumi.dev",
      fullName: "Pragyan Dash (Demo Customer 2)",
      phone: "+91-9437000008",
      role: "customer",
      cityId: DEV_SEED_IDS.ANGUL_CITY,
    },
    {
      id: DEV_SEED_IDS.SWARNA_ADMIN_USER,
      email: "swarna.admin@swarnabhumi.dev",
      fullName: "Swarna Admin (Jewellery Desk)",
      phone: "+91-9437000009",
      role: "swarna_admin",
      cityId: DEV_SEED_IDS.BBSR_CITY,
    },
    {
      id: DEV_SEED_IDS.BHUMI_ADMIN_USER,
      email: "bhumi.admin@swarnabhumi.dev",
      fullName: "Bhumi Admin (Real Estate Desk)",
      phone: "+91-9437000010",
      role: "bhumi_admin",
      cityId: DEV_SEED_IDS.ANGUL_CITY,
    },
  ];

  for (const u of users) {
    await pg.query(
      `INSERT INTO auth.users (id, email, encrypted_password, raw_user_meta_data)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [u.id, u.email, devHash, JSON.stringify({ full_name: u.fullName, dev_seed: true })]
    );
    await pg.query(
      `INSERT INTO public.profiles (id, email, full_name, phone, preferred_city_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         phone = EXCLUDED.phone,
         preferred_city_id = EXCLUDED.preferred_city_id`,
      [u.id, u.email, u.fullName, u.phone, u.cityId]
    );
    await pg.query(
      `INSERT INTO public.user_roles (user_id, role, assigned_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, role) DO NOTHING`,
      [u.id, u.role, DEV_SEED_IDS.ADMIN_USER]
    );
  }

  // Sales Reps & Territories
  await pg.query(
    `INSERT INTO public.sales_representatives (id, user_id, employee_code, supported_vertical, availability_status, max_active_leads, is_area_manager)
     VALUES
       ($1, $2, 'SB-REP-TAL-01', 'both', 'available', 25, false),
       ($3, $4, 'SB-REP-BBS-01', 'both', 'available', 25, false),
       ($5, $6, 'SB-MGR-ANG-01', 'both', 'available', 15, true)
     ON CONFLICT (id) DO NOTHING`,
    [
      DEV_SEED_IDS.REP_TALCHER,
      DEV_SEED_IDS.REP_TALCHER_USER,
      DEV_SEED_IDS.REP_BBSR,
      DEV_SEED_IDS.REP_BBSR_USER,
      DEV_SEED_IDS.REP_MANAGER,
      DEV_SEED_IDS.MANAGER_USER,
    ]
  );

  await pg.query(
    `INSERT INTO public.sales_territories (id, rep_id, state_id, district_id, city_id, is_primary)
     VALUES
       ('d1000000-0000-4000-8000-000000000001', $1, $4, $5, $6, true),
       ('d1000000-0000-4000-8000-000000000002', $1, $4, $5, $7, false),
       ('d1000000-0000-4000-8000-000000000003', $2, $4, $8, $9, true),
       ('d1000000-0000-4000-8000-000000000004', $3, $4, $5, $6, true),
       ('d1000000-0000-4000-8000-000000000005', $3, $4, $5, $7, true)
     ON CONFLICT (id) DO NOTHING`,
    [
      DEV_SEED_IDS.REP_TALCHER,
      DEV_SEED_IDS.REP_BBSR,
      DEV_SEED_IDS.REP_MANAGER,
      DEV_SEED_IDS.ODISHA_STATE,
      DEV_SEED_IDS.ANGUL_DISTRICT,
      DEV_SEED_IDS.TALCHER_CITY,
      DEV_SEED_IDS.ANGUL_CITY,
      DEV_SEED_IDS.KHORDHA_DISTRICT,
      DEV_SEED_IDS.BBSR_CITY,
    ]
  );

  // Assignment Rules
  await pg.query(
    `INSERT INTO public.assignment_rules (id, rule_name, vertical, district_id, city_id, mode, allow_busy_fallback, priority, is_active)
     VALUES
       ('e0000000-0000-4000-8000-000000000001', 'Angul & Talcher Pilot Auto-Balancing', 'both', $1, NULL, 'auto_balanced', false, 10, true),
       ('e0000000-0000-4000-8000-000000000002', 'Khordha & Bhubaneswar Expansion Auto-Balancing', 'both', $2, NULL, 'auto_balanced', false, 20, true)
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.ANGUL_DISTRICT, DEV_SEED_IDS.KHORDHA_DISTRICT]
  );

  // Gold Rate History (Admin-managed reference rates — clearly labeled)
  await pg.query(
    `INSERT INTO public.gold_rate_history (id, purity, rate_per_gram_inr, source_name, source_note, is_current, updated_by)
     VALUES
       ('f0000000-0000-4000-8000-000000000001', '24K', 7840.00, 'SwarnaBhumi Odisha Reference Desk (Dev Seed)', 'Indicative 999 purity bullion rate for Odisha pilot; confirm final invoice rate with jeweller.', true, $1),
       ('f0000000-0000-4000-8000-000000000002', '22K', 7190.00, 'SwarnaBhumi Odisha Reference Desk (Dev Seed)', 'Indicative 916 hallmark gold rate for jewellery estimation; final invoice issued by partner jeweller.', true, $1),
       ('f0000000-0000-4000-8000-000000000003', '18K', 5880.00, 'SwarnaBhumi Odisha Reference Desk (Dev Seed)', 'Indicative 750 purity rate for studded jewellery estimation.', true, $1)
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.ADMIN_USER]
  );

  // Approved Seed Partners
  await pg.query(
    `INSERT INTO public.partner_profiles (
       id, owner_user_id, business_name, partner_type, vertical, state_id, district_id, city_id, locality_id,
       address, phone, email, gst_number, pan_number, bis_registration_no, rera_registration_no, rera_valid_until,
       approval_status, verification_badge, approved_by, approved_at, description
     ) VALUES
       (
         $1, $2, 'Kalinga Heritage Jewellers (Dev Seed)', 'gold_shop', 'swarna', $3, $4, $5,
         '40000000-0000-4000-8000-000000000001',
         'Main Market Road, Handidhua Chowk, Talcher, Angul - 759100',
         '+91-9437112233', 'contact@kalingaheritagedev.in', '21AAACK1234F1Z5', 'AAACK1234F',
         'BIS-OD-TAL-916042', NULL, NULL,
         'approved', 'verified_business', $6, now(),
         'Heritage 916 BIS Hallmarked Odia bridal and daily-wear gold showroom serving Talcher & Angul.'
       ),
       (
         $7, $8, 'Mahanadi Infratech & Estates (Dev Seed)', 'builder', 'bhumi', $3, $4, $9,
         '40000000-0000-4000-8000-000000000004',
         'Plot 14, Amalapada Main Road, Angul - 759122',
         '+91-9437445566', 'sales@mahanadiestatesdev.in', '21AABCM5678G1Z9', 'AABCM5678G',
         NULL, 'ORERA/AGT/2025/00412', '2029-12-31',
         'approved', 'verified_business', $6, now(),
         'Odisha RERA-registered residential developer and plotted layout partner across Angul, Talcher & Bhubaneswar.'
       )
     ON CONFLICT (id) DO NOTHING`,
    [
      DEV_SEED_IDS.PARTNER_GOLD_1,
      DEV_SEED_IDS.PARTNER_GOLD_USER,
      DEV_SEED_IDS.ODISHA_STATE,
      DEV_SEED_IDS.ANGUL_DISTRICT,
      DEV_SEED_IDS.TALCHER_CITY,
      DEV_SEED_IDS.ADMIN_USER,
      DEV_SEED_IDS.PARTNER_BHUMI_1,
      DEV_SEED_IDS.PARTNER_BHUMI_USER,
      DEV_SEED_IDS.ANGUL_CITY,
    ]
  );

  // Partner Agreements & Commission Rules
  await pg.query(
    `INSERT INTO public.partner_agreements (id, partner_id, agreement_code, title, effective_from, effective_until, commission_summary, status)
     VALUES
       ('a1000000-0000-4000-8000-000000000001', $1, 'AGR-SW-2026-001', 'Kalinga Heritage Brokerage Referral Agreement', '2026-01-01', '2027-12-31', '1.25% referral fee on confirmed Swarna showroom invoice', 'active'),
       ('a1000000-0000-4000-8000-000000000002', $2, 'AGR-BH-2026-001', 'Mahanadi Infratech Property Brokerage Agreement', '2026-01-01', '2027-12-31', '2.00% brokerage fee on completed Bhumi real estate transactions', 'active')
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.PARTNER_GOLD_1, DEV_SEED_IDS.PARTNER_BHUMI_1]
  );

  await pg.query(
    `INSERT INTO public.commission_rules (id, rule_name, revenue_stream, vertical, partner_id, agreement_id, calculation_type, rate_pct, fixed_amount_inr, trigger_milestone, priority, is_active)
     VALUES
       ('a2000000-0000-4000-8000-000000000001', 'Default Swarna Referral Commission (1.0%)', 'swarna_transaction_referral', 'swarna', NULL, NULL, 'percentage', 1.00, 0, 'transaction_completed', 100, true),
       ('a2000000-0000-4000-8000-000000000002', 'Default Bhumi Brokerage Commission (2.0%)', 'bhumi_transaction_brokerage', 'bhumi', NULL, NULL, 'percentage', 2.00, 0, 'transaction_completed', 100, true),
       ('a2000000-0000-4000-8000-000000000003', 'Kalinga Heritage Negotiated Rate (1.25%)', 'swarna_transaction_referral', 'swarna', $1, 'a1000000-0000-4000-8000-000000000001', 'percentage', 1.25, 0, 'transaction_completed', 10, true)
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.PARTNER_GOLD_1]
  );

  // Gold Shops
  await pg.query(
    `INSERT INTO public.gold_shops (id, partner_id, name, slug, district_id, city_id, locality_id, address, phone, bis_license_no, hallmark_center_info, base_making_charge_pct, description, is_published, verification_status)
     VALUES
       ($1, $3, 'Kalinga Heritage Jewellers — Talcher', 'kalinga-heritage-talcher', $4, $5, '40000000-0000-4000-8000-000000000001', 'Handidhua Main Market, Talcher, Angul', '+91-9437112233', 'BIS-OD-TAL-916042', 'BIS Assaying & Hallmarking Centre, Cuttack-Angul Zone', 8.50, 'Specialists in Odia Filigree (Tarakasi), bridal necklaces, and BIS 916 HUID gold ornaments.', true, 'verified_seller'),
       ($2, $3, 'Maa Hingula Gold Palace — Angul', 'maa-hingula-angul', $4, $6, '40000000-0000-4000-8000-000000000004', 'Amalapada Square, Angul', '+91-9437112244', 'BIS-OD-ANG-916118', 'BIS HUID Compliant Showroom', 7.25, 'Transparent low-making-charge showroom for daily bangles, mangalsutras, and 24K bullion coins.', true, 'verified_seller')
     ON CONFLICT (id) DO NOTHING`,
    [
      DEV_SEED_IDS.SHOP_KALINGA,
      DEV_SEED_IDS.SHOP_HINGULA,
      DEV_SEED_IDS.PARTNER_GOLD_1,
      DEV_SEED_IDS.ANGUL_DISTRICT,
      DEV_SEED_IDS.TALCHER_CITY,
      DEV_SEED_IDS.ANGUL_CITY,
    ]
  );

  // Jewellery Products
  await pg.query(
    `INSERT INTO public.jewellery_products (
       id, shop_id, category_id, name, slug, sku, description, purity, gross_weight_g, net_gold_weight_g, stone_weight_g,
       making_charge_type, making_charge_value, wastage_pct, stone_charges_inr, gst_pct, huid_code, stock_status, image_urls, is_featured, is_published, verification_status, listing_status
     ) VALUES
       ('b1000000-0000-4000-8000-000000000001', $1, '50000000-0000-4000-8000-000000000001', 'Konark Temple Bridal Haram (22K)', 'konark-temple-bridal-haram-22k', 'KHJ-HRM-2201', 'Handcrafted 22K Odia temple-motif bridal necklace with BIS HUID stamp.', '22K', 42.500, 41.200, 1.300, 'percentage', 9.50, 1.50, 2800, 3.00, 'KH916HUID1', 'in_stock', '["/images/swarna-necklace.svg"]'::jsonb, true, true, 'approved', 'published'),
       ('b1000000-0000-4000-8000-000000000002', $2, '50000000-0000-4000-8000-000000000001', 'Utkal Heritage Bridal Necklace (22K)', 'utkal-heritage-bridal-necklace-22k', 'MHG-NCK-2204', 'Classic 22K bridal necklace with lower making charges for Angul & Talcher families.', '22K', 40.000, 40.000, 0.000, 'percentage', 7.25, 1.00, 0, 3.00, 'MH916HUID2', 'in_stock', '["/images/swarna-necklace.svg"]'::jsonb, true, true, 'approved', 'published'),
       ('b1000000-0000-4000-8000-000000000003', $1, '50000000-0000-4000-8000-000000000002', 'Sankha Gold Kangan Pair (22K)', 'sankha-gold-kangan-pair-22k', 'KHJ-BNG-2211', 'Traditional pair of 22K carved gold kadas suited for Odia weddings.', '22K', 24.000, 24.000, 0.000, 'per_gram', 550.00, 0.50, 0, 3.00, 'KH916HUID3', 'in_stock', '["/images/swarna-bangles.svg"]'::jsonb, false, true, 'approved', 'published'),
       ('b1000000-0000-4000-8000-000000000004', $2, '50000000-0000-4000-8000-000000000004', '24K 999 Lakshmi Gold Coin (10g)', '24k-999-lakshmi-gold-coin-10g', 'MHG-COIN-2410', 'Certi-sealed 24K 999 purity investment gold coin with tamper-evident card.', '24K', 10.000, 10.000, 0.000, 'flat', 1200.00, 0.00, 0, 3.00, 'MH999COIN1', 'in_stock', '["/images/swarna-coin.svg"]'::jsonb, true, true, 'approved', 'published'),
       ('b1000000-0000-4000-8000-000000000005', $1, '50000000-0000-4000-8000-000000000003', 'Chandbali Daily Studded Ring (18K)', 'chandbali-daily-studded-ring-18k', 'KHJ-RNG-1809', '18K diamond-cut daily wear ring crafted for lightweight comfort.', '18K', 5.200, 4.800, 0.400, 'percentage', 12.00, 1.00, 4500, 3.00, 'KH750HUID5', 'made_to_order', '["/images/swarna-ring.svg"]'::jsonb, false, true, 'approved', 'published')
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.SHOP_KALINGA, DEV_SEED_IDS.SHOP_HINGULA]
  );

  // Gold Schemes
  await pg.query(
    `INSERT INTO public.gold_schemes (id, shop_id, title, duration_months, min_monthly_inr, bonus_benefit, terms_summary, is_active)
     VALUES
       ('b2000000-0000-4000-8000-000000000001', $1, 'Swarna Suraksha 11+1 Plan', 11, 5000, 'Up to 75% discount on making charges on redemption', '11 monthly installments; redeem against 22K BIS hallmarked jewellery at showroom rate on maturity.', true),
       ('b2000000-0000-4000-8000-000000000002', $2, 'Subarna Samriddhi Monthly Plan', 12, 3000, 'Zero wastage on 12th month redemption up to 10g', 'Flexible monthly gold accumulation booked in grams at prevailing showroom rate.', true)
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.SHOP_KALINGA, DEV_SEED_IDS.SHOP_HINGULA]
  );

  // Builder & Properties
  await pg.query(
    `INSERT INTO public.builders (id, partner_id, name, rera_project_no, established_year, completed_projects_count, description)
     VALUES
       ($1, $2, 'Mahanadi Infratech & Builders', 'RP/01/2025/00891', 2016, 7, 'Odisha residential plotted layouts and apartment developments with clear municipal & ORERA filings.')
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.BUILDER_MAHANADI, DEV_SEED_IDS.PARTNER_BHUMI_1]
  );

  await pg.query(
    `INSERT INTO public.properties (
       id, partner_id, builder_id, title, slug, property_type, description,
       state_id, district_id, city_id, locality_id, address_line, latitude, longitude,
       total_price_inr, area_sqft, price_per_sqft_inr, dimensions, facing, road_access,
       water_available, electricity_available, availability_status,
       rera_applicable, rera_number, rera_valid_until, rera_exemption_note,
       document_review_status, verification_limitations, listing_status, image_urls, is_featured
     ) VALUES
       (
         'c1000000-0000-4000-8000-000000000001', $1, $2,
         'Handidhua Highway Residential Plot — 2400 sq.ft (Talcher)',
         'handidhua-highway-residential-plot-talcher',
         'residential_plot',
         'Gated residential homestead plot 400m from NH-149 Handidhua Chowk with 30ft blacktop internal road and clear Gharabari conversion.',
         $3, $4, $5, '40000000-0000-4000-8000-000000000001',
         'Plot 24, Mahanadi Enclave Phase II, Handidhua, Talcher',
         20.949800, 85.219200,
         2640000, 2400, 1100, '40 ft x 60 ft', 'East', '30 ft Blacktop Internal Road',
         true, true, 'available',
         false, NULL, NULL, 'Single resale residential plot below ORERA project threshold; Gharabari ROR & EC reviewed.',
         'reviewed_with_notes',
         'ROR Patta & 15-year EC copies uploaded for initial review; buyer must obtain independent legal title search before registration.',
         'published', '["/images/bhumi-plot.svg"]'::jsonb, true
       ),
       (
         'c1000000-0000-4000-8000-000000000002', $1, $2,
         'Nalco Nagar Corner Independent Duplex House — Angul',
         'nalco-nagar-corner-independent-duplex-angul',
         'independent_house',
         'Ready-to-move 4BHK East-facing independent duplex near Nalco Nagar Township with covered car parking and borewell.',
         $3, $4, $6, '40000000-0000-4000-8000-000000000006',
         'Lane 3, Nalco Nagar Extension, Angul',
         20.844200, 85.118000,
         7400000, 2200, 3363.64, '40 ft x 55 ft (Built-up 2200 sq.ft)', 'East', '25 ft Concrete Municipal Road',
         true, true, 'available',
         false, NULL, NULL, 'Completed single-unit residential house with occupancy certificate; exempt from ongoing project RERA.',
         'documents_received',
         'Sale deed, building plan approval, and municipal tax receipts submitted; legal verification pending buyer advocate inspection.',
         'published', '["/images/bhumi-house.svg"]'::jsonb, true
       ),
       (
         'c1000000-0000-4000-8000-000000000003', $1, $2,
         'Mahanadi Heights 3BHK RERA Apartment — Patia, Bhubaneswar',
         'mahanadi-heights-3bhk-patia-bhubaneswar',
         'apartment',
         'ORERA-approved 3BHK premium residence in Patia IT corridor with clubhouse, 24x7 power backup, and landscaped podium.',
         $3, $7, $8, '40000000-0000-4000-8000-000000000007',
         'Mahanadi Heights Tower B, KIIT Square Road, Patia, Bhubaneswar',
         20.353300, 85.826600,
         8950000, 1650, 5424.24, '1650 sq.ft Super Built-up', 'North-East', '60 ft Master Development Road',
         true, true, 'available',
         true, 'RP/19/2025/01142', '2029-06-30', NULL,
         'legally_verified',
         'ORERA project registration and BDA building plan reviewed; verify unit allotment agreement terms prior to booking payment.',
         'published', '["/images/bhumi-apartment.svg"]'::jsonb, true
       ),
       (
         'c1000000-0000-4000-8000-000000000004', $1, NULL,
         'Deulabeda Commercial Roadfront Plot — Talcher',
         'deulabeda-commercial-roadfront-plot-talcher',
         'commercial_plot',
         'High-visibility 3000 sq.ft commercial corner plot suitable for showroom, clinic, or bank branch in Deulabeda, Talcher.',
         $3, $4, $5, '40000000-0000-4000-8000-000000000003',
         'Deulabeda Main Road, Near Station Chowk, Talcher',
         20.955400, 85.224100,
         5100000, 3000, 1700, '50 ft x 60 ft', 'North', '40 ft Main Commercial Road',
         true, true, 'available',
         false, NULL, NULL, 'Single commercial plot resale; commercial land conversion record uploaded.',
         'reviewed_with_notes',
         'Commercial Kissam record reviewed; buyer advised to confirm local municipal trade zoning.',
         'published', '["/images/bhumi-commercial.svg"]'::jsonb, false
       )
     ON CONFLICT (id) DO NOTHING`,
    [
      DEV_SEED_IDS.PARTNER_BHUMI_1,
      DEV_SEED_IDS.BUILDER_MAHANADI,
      DEV_SEED_IDS.ODISHA_STATE,
      DEV_SEED_IDS.ANGUL_DISTRICT,
      DEV_SEED_IDS.TALCHER_CITY,
      DEV_SEED_IDS.ANGUL_CITY,
      DEV_SEED_IDS.KHORDHA_DISTRICT,
      DEV_SEED_IDS.BBSR_CITY,
    ]
  );

  await pg.query(
    `INSERT INTO public.property_amenities (property_id, amenity_name) VALUES
       ('c1000000-0000-4000-8000-000000000001', 'Gated Boundary Wall'),
       ('c1000000-0000-4000-8000-000000000001', '30ft Blacktop Road'),
       ('c1000000-0000-4000-8000-000000000001', 'Street Lighting'),
       ('c1000000-0000-4000-8000-000000000002', 'Covered Car Parking'),
       ('c1000000-0000-4000-8000-000000000002', 'Private Borewell'),
       ('c1000000-0000-4000-8000-000000000002', 'Modular Kitchen'),
       ('c1000000-0000-4000-8000-000000000003', '24x7 Security & CCTV'),
       ('c1000000-0000-4000-8000-000000000003', 'Lift & Power Backup'),
       ('c1000000-0000-4000-8000-000000000003', 'Clubhouse & Gym'),
       ('c1000000-0000-4000-8000-000000000004', 'Main Highway Frontage')
     ON CONFLICT (property_id, amenity_name) DO NOTHING`
  );

  // Sample Property Documents (illustrating distinct document review tracking)
  await pg.query(
    `INSERT INTO public.property_documents (id, property_id, document_type, file_path, file_name, reviewer_id, reviewed_at, review_status, review_notes, verification_limitations)
     VALUES
       ('c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'ror_patta', '/seed/docs/handidhua-ror.pdf', 'handidhua-gharabaari-ror.pdf', $1, now(), 'reviewed', 'Gharabari Patta matches seller entity name.', 'Does not replace Sub-Registrar encumbrance verification.'),
       ('c2000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000003', 'rera_certificate', '/seed/docs/orera-mahanadi-heights.pdf', 'ORERA-RP-19-2025-01142.pdf', $1, now(), 'reviewed', 'Verified active ORERA registration valid until June 2029.', 'Review valid as of inspection timestamp.')
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.ADMIN_USER]
  );

  // Sample Initial Leads + Activities so CRM & Dashboards are rich from first boot
  await pg.query(
    `INSERT INTO public.leads (
       id, lead_code, customer_id, customer_name, customer_email, customer_phone,
       vertical, gold_shop_id, jewellery_product_id, partner_id, assigned_rep_id,
       district_id, city_id, lead_source, status, priority, customer_requirements, budget_max_inr
     ) VALUES (
       'e1000000-0000-4000-8000-000000000001', 'SB-SW-2026-1001', $1,
       'Subham Mohanty (Demo Customer)', 'customer@swarnabhumi.dev', '+91-9437000007',
       'swarna', $2, 'b1000000-0000-4000-8000-000000000001', $3, $4,
       $5, $6, 'showroom_appointment', 'VISIT_SCHEDULED', 'high',
       'Looking for 22K bridal haram around 40g for wedding in December; wants to verify HUID at Talcher showroom.',
       350000
     ) ON CONFLICT (id) DO NOTHING`,
    [
      DEV_SEED_IDS.CUSTOMER_1_USER,
      DEV_SEED_IDS.SHOP_KALINGA,
      DEV_SEED_IDS.PARTNER_GOLD_1,
      DEV_SEED_IDS.REP_TALCHER,
      DEV_SEED_IDS.ANGUL_DISTRICT,
      DEV_SEED_IDS.TALCHER_CITY,
    ]
  );

  await pg.query(
    `INSERT INTO public.leads (
       id, lead_code, customer_id, customer_name, customer_email, customer_phone,
       vertical, property_id, partner_id, assigned_rep_id,
       district_id, city_id, lead_source, status, priority, customer_requirements, budget_max_inr
     ) VALUES (
       'e1000000-0000-4000-8000-000000000002', 'SB-BH-2026-1002', $1,
       'Subham Mohanty (Demo Customer)', 'customer@swarnabhumi.dev', '+91-9437000007',
       'bhumi', 'c1000000-0000-4000-8000-000000000001', $2, $3,
       $4, $5, 'site_visit', 'QUALIFIED', 'high',
       'Interested in East-facing residential plot in Handidhua Talcher with 30ft road access.',
       2800000
     ) ON CONFLICT (id) DO NOTHING`,
    [
      DEV_SEED_IDS.CUSTOMER_1_USER,
      DEV_SEED_IDS.PARTNER_BHUMI_1,
      DEV_SEED_IDS.REP_TALCHER,
      DEV_SEED_IDS.ANGUL_DISTRICT,
      DEV_SEED_IDS.TALCHER_CITY,
    ]
  );

  await pg.query(
    `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
     VALUES
       ('e1000000-0000-4000-8000-000000000001', $1, 'lead_created', 'Enquiry submitted for Konark Temple Bridal Haram (22K)', true),
       ('e1000000-0000-4000-8000-000000000001', $2, 'rep_assigned', 'Assigned to Talcher Sales Representative Sritam Behera', true),
       ('e1000000-0000-4000-8000-000000000001', $2, 'visit_scheduled', 'Showroom visit scheduled at Kalinga Heritage Jewellers, Talcher', true),
       ('e1000000-0000-4000-8000-000000000002', $1, 'lead_created', 'Site visit interest submitted for Handidhua Highway Residential Plot', true),
       ('e1000000-0000-4000-8000-000000000002', $2, 'rep_assigned', 'Assigned to Talcher Sales Representative Sritam Behera', true)
     ON CONFLICT DO NOTHING`,
    [DEV_SEED_IDS.CUSTOMER_1_USER, DEV_SEED_IDS.REP_TALCHER_USER]
  );

  await pg.query(
    `INSERT INTO public.lead_notes (lead_id, author_id, note_text, call_outcome, is_internal)
     VALUES
       ('e1000000-0000-4000-8000-000000000001', $1, 'CONFIDENTIAL INTERNAL NOTE: Customer budget flexible up to ₹3.6L; ask partner for 1% making charge discount.', 'qualified', true)
     ON CONFLICT DO NOTHING`,
    [DEV_SEED_IDS.REP_TALCHER_USER]
  );

  await pg.query(
    `INSERT INTO public.showroom_appointments (id, lead_id, gold_shop_id, jewellery_product_id, customer_id, rep_id, partner_id, appointment_type, scheduled_at, status)
     VALUES (
       'e2000000-0000-4000-8000-000000000001',
       'e1000000-0000-4000-8000-000000000001',
       $1, 'b1000000-0000-4000-8000-000000000001', $2, $3, $4,
       'showroom_visit', now() + interval '2 days', 'confirmed'
     ) ON CONFLICT (id) DO NOTHING`,
    [
      DEV_SEED_IDS.SHOP_KALINGA,
      DEV_SEED_IDS.CUSTOMER_1_USER,
      DEV_SEED_IDS.REP_TALCHER,
      DEV_SEED_IDS.PARTNER_GOLD_1,
    ]
  );

  await pg.query(
    `INSERT INTO public.offers (id, title, vertical, partner_id, description, valid_until, is_active)
     VALUES
       ('f1000000-0000-4000-8000-000000000001', 'Talcher Wedding Season: 15% Off Making Charges', 'swarna', $1, 'Applicable on 22K BIS HUID bridal necklaces booked via SwarnaBhumi showroom appointment.', '2026-12-31', true),
       ('f1000000-0000-4000-8000-000000000002', 'Zero Brokerage Fee for First 10 Verified Talcher Plot Buyers', 'bhumi', $2, 'Promotional buyer assistance offer for Handidhua Enclave Phase II site visits.', '2026-12-31', true)
     ON CONFLICT (id) DO NOTHING`,
    [DEV_SEED_IDS.PARTNER_GOLD_1, DEV_SEED_IDS.PARTNER_BHUMI_1]
  );

  await pg.query(
    `INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
     VALUES ($1, 'dev_seed_initialized', 'system', 'seed', '{"environment":"development","note":"Pilot Talcher/Angul/Bhubaneswar seed data loaded"}'::jsonb)`,
    [DEV_SEED_IDS.ADMIN_USER]
  );
}
