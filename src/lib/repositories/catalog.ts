import { getBackendMode, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";
import { calculateGoldPriceBreakdown } from "@/lib/services/gold-calculator";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { MakingChargeType, Purity } from "@/lib/types/domain";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listCurrentGoldRates() {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data: currentRates, error: curErr } = await supabase
      .from("gold_rate_history")
      .select("id, purity, rate_per_gram_inr, source_name, source_note, effective_date, created_at")
      .eq("is_current", true);
    if (curErr) throw curErr;

    const orderMap: Record<string, number> = { "24K": 1, "22K": 2, "18K": 3 };
    const sorted = (currentRates ?? []).sort(
      (a, b) => (orderMap[a.purity] ?? 9) - (orderMap[b.purity] ?? 9)
    );

    const { data: history } = await supabase
      .from("gold_rate_history")
      .select("id, purity, rate_per_gram_inr, source_name, effective_date, created_at")
      .order("created_at", { ascending: false })
      .limit(30);

    return { currentRates: sorted, history: history ?? [] };
  }

  const pg = await getLocalPg();
  await seedDatabase(pg);

  const currentRates = await queryRows<{
    id: string;
    purity: Purity;
    rate_per_gram_inr: string;
    source_name: string;
    source_note: string | null;
    effective_date: string;
    created_at: string;
  }>(
    `SELECT id, purity, rate_per_gram_inr, source_name, source_note, effective_date, created_at
     FROM public.gold_rate_history
     WHERE is_current = true
     ORDER BY CASE purity WHEN '24K' THEN 1 WHEN '22K' THEN 2 ELSE 3 END`
  );

  const history = await queryRows(
    `SELECT id, purity, rate_per_gram_inr, source_name, effective_date, created_at
     FROM public.gold_rate_history
     ORDER BY created_at DESC
     LIMIT 30`
  );

  return { currentRates, history };
}

export async function listPublishedSwarnaProducts(filters: {
  cityId?: string | null;
  category?: string | null;
  purity?: string | null;
  q?: string | null;
  minWeight?: number;
  maxWeight?: number;
  maxBudget?: number;
  shopId?: string | null;
  limit?: number;
}) {
  const { currentRates } = await listCurrentGoldRates();
  const rateMap = new Map<Purity, number>(
    currentRates.map((r) => [r.purity as Purity, Number(r.rate_per_gram_inr)])
  );

  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data: rawProducts, error } = await supabase
      .from("jewellery_products")
      .select(
        `*,
         jewellery_categories!inner(id, name, slug),
         gold_shops!inner(
           id, name, slug, verification_status, bis_license_no, city_id, is_published,
           cities(name),
           localities(name),
           partner_profiles!inner(id, verification_badge, approval_status)
         )`
      )
      .eq("is_published", true)
      .eq("verification_status", "approved")
      .eq("is_active", true)
      .eq("listing_status", "published")
      .eq("gold_shops.is_published", true)
      .eq("gold_shops.partner_profiles.approval_status", "approved")
      .order("is_featured", { ascending: false })
      .order("updated_at", { ascending: false });

    if (error) throw error;

    const search = filters.q?.trim().toLowerCase() ?? "";
    const minW = filters.minWeight ?? 0;
    const maxW = filters.maxWeight ?? 0;
    const maxB = filters.maxBudget ?? 0;

    const enriched = (rawProducts ?? [])
      .map((row: Record<string, unknown>) => {
        const cat = (row.jewellery_categories as Record<string, unknown>) ?? {};
        const shop = (row.gold_shops as Record<string, unknown>) ?? {};
        const city = (shop.cities as Record<string, unknown>) ?? {};
        const loc = (shop.localities as Record<string, unknown>) ?? {};
        const partner = (shop.partner_profiles as Record<string, unknown>) ?? {};

        const purityVal = row.purity as Purity;
        const rate = rateMap.get(purityVal) ?? 0;
        const breakdown = calculateGoldPriceBreakdown({
          purity: purityVal,
          ratePerGramInr: rate,
          netGoldWeightG: Number(row.net_gold_weight_g),
          makingChargeType: row.making_charge_type as MakingChargeType,
          makingChargeValue: Number(row.making_charge_value),
          wastagePct: Number(row.wastage_pct),
          stoneChargesInr: Number(row.stone_charges_inr),
          gstPct: Number(row.gst_pct),
        });

        return {
          ...row,
          shop_id: String(row.shop_id ?? ""),
          purity: purityVal,
          category_name: String(cat.name ?? ""),
          category_slug: String(cat.slug ?? ""),
          shop_name: String(shop.name ?? ""),
          shop_slug: String(shop.slug ?? ""),
          shop_verification_status: String(shop.verification_status ?? ""),
          bis_license_no: (shop.bis_license_no as string | null) ?? null,
          city_id: String(shop.city_id ?? ""),
          city_name: String(city.name ?? ""),
          locality_name: (loc.name as string | null) ?? null,
          partner_id: String(partner.id ?? ""),
          partner_verification_badge: String(partner.verification_badge ?? "verified_business"),
          gross_weight_g: Number(row.gross_weight_g),
          net_gold_weight_g: Number(row.net_gold_weight_g),
          stone_weight_g: Number(row.stone_weight_g),
          making_charge_value: Number(row.making_charge_value),
          wastage_pct: Number(row.wastage_pct),
          stone_charges_inr: Number(row.stone_charges_inr),
          gst_pct: Number(row.gst_pct),
          image_urls: Array.isArray(row.image_urls) ? (row.image_urls as string[]) : [],
          priceBreakdown: breakdown,
        };
      })
      .filter((item) => {
        if (filters.cityId && item.city_id !== filters.cityId) return false;
        if (filters.category && item.category_slug !== filters.category) return false;
        if (
          filters.purity &&
          ["18K", "22K", "24K"].includes(filters.purity) &&
          item.purity !== filters.purity
        ) {
          return false;
        }
        if (filters.shopId && item.shop_id !== filters.shopId) return false;
        if (minW > 0 && item.net_gold_weight_g < minW) return false;
        if (maxW > 0 && item.net_gold_weight_g > maxW) return false;
        if (maxB > 0 && item.priceBreakdown.estimatedTotalInr > maxB) return false;
        if (search) {
          const hay = `${String((item as Record<string, unknown>).name ?? "")} ${item.shop_name} ${String(
            (item as Record<string, unknown>).description ?? ""
          )}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    const sliced = filters.limit ? enriched.slice(0, filters.limit) : enriched;

    const { data: categories } = await supabase
      .from("jewellery_categories")
      .select("id, name, slug, description")
      .eq("is_active", true)
      .order("display_order");

    const { data: rawShops } = await supabase
      .from("gold_shops")
      .select("*, cities(name), partner_profiles!inner(verification_badge, approval_status)")
      .eq("is_published", true)
      .eq("partner_profiles.approval_status", "approved")
      .order("name");

    const shops = (rawShops ?? []).map((s: Record<string, unknown>) => ({
      ...s,
      city_name: String(((s.cities as Record<string, unknown>) ?? {}).name ?? ""),
      verification_badge: String(
        ((s.partner_profiles as Record<string, unknown>) ?? {}).verification_badge ?? "verified_business"
      ),
    }));

    return { products: sliced, categories: categories ?? [], shops };
  }

  const pg = await getLocalPg();
  await seedDatabase(pg);

  const conditions: string[] = [
    `jp.is_published = true`,
    `jp.verification_status = 'approved'`,
    `jp.is_active = true`,
    `jp.listing_status = 'published'`,
    `gs.is_published = true`,
    `pp.approval_status = 'approved'`,
  ];
  const params: unknown[] = [];

  if (filters.cityId) {
    params.push(filters.cityId);
    conditions.push(`gs.city_id = $${params.length}`);
  }
  if (filters.category) {
    params.push(filters.category);
    conditions.push(`jc.slug = $${params.length}`);
  }
  if (filters.purity && ["18K", "22K", "24K"].includes(filters.purity)) {
    params.push(filters.purity);
    conditions.push(`jp.purity = $${params.length}`);
  }
  if (filters.shopId) {
    params.push(filters.shopId);
    conditions.push(`jp.shop_id = $${params.length}`);
  }
  if ((filters.minWeight ?? 0) > 0) {
    params.push(filters.minWeight);
    conditions.push(`jp.net_gold_weight_g >= $${params.length}`);
  }
  if ((filters.maxWeight ?? 0) > 0) {
    params.push(filters.maxWeight);
    conditions.push(`jp.net_gold_weight_g <= $${params.length}`);
  }
  const search = filters.q?.trim().toLowerCase() ?? "";
  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(lower(jp.name) LIKE $${params.length} OR lower(gs.name) LIKE $${params.length} OR lower(coalesce(jp.description,'')) LIKE $${params.length})`
    );
  }

  const limitClause = filters.limit ? `LIMIT ${Math.max(1, Math.min(filters.limit, 50))}` : "";

  const rows = await queryRows<{
    id: string;
    shop_id: string;
    category_id: string;
    category_name: string;
    category_slug: string;
    name: string;
    slug: string;
    sku: string | null;
    description: string | null;
    purity: Purity;
    gross_weight_g: string;
    net_gold_weight_g: string;
    stone_weight_g: string;
    making_charge_type: MakingChargeType;
    making_charge_value: string;
    wastage_pct: string;
    stone_charges_inr: string;
    gst_pct: string;
    huid_code: string | null;
    stock_status: string;
    image_urls: string[];
    is_featured: boolean;
    updated_at: string;
    shop_name: string;
    shop_slug: string;
    shop_verification_status: string;
    bis_license_no: string | null;
    city_id: string;
    city_name: string;
    locality_name: string | null;
    partner_id: string;
    partner_verification_badge: string;
  }>(
    `SELECT jp.*, jc.name AS category_name, jc.slug AS category_slug,
            gs.name AS shop_name, gs.slug AS shop_slug, gs.verification_status AS shop_verification_status,
            gs.bis_license_no, gs.city_id, c.name AS city_name, l.name AS locality_name,
            pp.id AS partner_id, pp.verification_badge AS partner_verification_badge
     FROM public.jewellery_products jp
     JOIN public.jewellery_categories jc ON jc.id = jp.category_id
     JOIN public.gold_shops gs ON gs.id = jp.shop_id
     JOIN public.partner_profiles pp ON pp.id = gs.partner_id
     JOIN public.cities c ON c.id = gs.city_id
     LEFT JOIN public.localities l ON l.id = gs.locality_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY jp.is_featured DESC, jp.updated_at DESC
     ${limitClause}`,
    params
  );

  const maxB = filters.maxBudget ?? 0;
  const enriched = rows
    .map((row) => {
      const rate = rateMap.get(row.purity) ?? 0;
      const breakdown = calculateGoldPriceBreakdown({
        purity: row.purity,
        ratePerGramInr: rate,
        netGoldWeightG: Number(row.net_gold_weight_g),
        makingChargeType: row.making_charge_type,
        makingChargeValue: Number(row.making_charge_value),
        wastagePct: Number(row.wastage_pct),
        stoneChargesInr: Number(row.stone_charges_inr),
        gstPct: Number(row.gst_pct),
      });
      return {
        ...row,
        gross_weight_g: Number(row.gross_weight_g),
        net_gold_weight_g: Number(row.net_gold_weight_g),
        stone_weight_g: Number(row.stone_weight_g),
        making_charge_value: Number(row.making_charge_value),
        wastage_pct: Number(row.wastage_pct),
        stone_charges_inr: Number(row.stone_charges_inr),
        gst_pct: Number(row.gst_pct),
        priceBreakdown: breakdown,
      };
    })
    .filter((item) => (maxB > 0 ? item.priceBreakdown.estimatedTotalInr <= maxB : true));

  const categories = await queryRows(
    `SELECT id, name, slug, description FROM public.jewellery_categories WHERE is_active = true ORDER BY display_order`
  );
  const shops = await queryRows(
    `SELECT gs.*, c.name AS city_name, pp.verification_badge
     FROM public.gold_shops gs
     JOIN public.partner_profiles pp ON pp.id = gs.partner_id
     JOIN public.cities c ON c.id = gs.city_id
     WHERE gs.is_published = true AND pp.approval_status = 'approved'
     ORDER BY gs.name`
  );

  return { products: enriched, categories, shops };
}

export async function getPublishedSwarnaProductDetail(idOrSlug: string) {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    let query = supabase
      .from("jewellery_products")
      .select(
        `*,
         jewellery_categories(name),
         gold_shops!inner(
           id, name, address, phone, bis_license_no, hallmark_center_info, verification_status,
           district_id, city_id,
           cities(name, districts(name)),
           partner_profiles!inner(id, business_name, verification_badge, approval_status)
         )`
      )
      .eq("is_published", true)
      .eq("verification_status", "approved")
      .eq("is_active", true)
      .eq("listing_status", "published")
      .eq("gold_shops.partner_profiles.approval_status", "approved");

    query = UUID_RE.test(idOrSlug) ? query.eq("id", idOrSlug) : query.eq("slug", idOrSlug);
    const { data: row, error } = await query.maybeSingle();
    if (error || !row) return null;

    const cat = (row.jewellery_categories as Record<string, unknown>) ?? {};
    const shop = (row.gold_shops as Record<string, unknown>) ?? {};
    const city = (shop.cities as Record<string, unknown>) ?? {};
    const dist = (city.districts as Record<string, unknown>) ?? {};
    const partner = (shop.partner_profiles as Record<string, unknown>) ?? {};

    const product = {
      ...row,
      category_name: String(cat.name ?? ""),
      shop_name: String(shop.name ?? ""),
      shop_address: String(shop.address ?? ""),
      shop_phone: String(shop.phone ?? ""),
      bis_license_no: (shop.bis_license_no as string | null) ?? null,
      hallmark_center_info: (shop.hallmark_center_info as string | null) ?? null,
      shop_verification_status: String(shop.verification_status ?? ""),
      district_id: (shop.district_id as string | null) ?? null,
      city_id: String(shop.city_id ?? ""),
      city_name: String(city.name ?? ""),
      district_name: String(dist.name ?? ""),
      partner_id: String(partner.id ?? ""),
      partner_business_name: String(partner.business_name ?? ""),
      partner_verification_badge: String(partner.verification_badge ?? ""),
      gross_weight_g: Number(row.gross_weight_g),
      net_gold_weight_g: Number(row.net_gold_weight_g),
      stone_weight_g: Number(row.stone_weight_g),
      making_charge_value: Number(row.making_charge_value),
      wastage_pct: Number(row.wastage_pct),
      stone_charges_inr: Number(row.stone_charges_inr),
      gst_pct: Number(row.gst_pct),
      image_urls: Array.isArray(row.image_urls) ? (row.image_urls as string[]) : [],
    };

    const { currentRates } = await listCurrentGoldRates();
    const rateRow = currentRates.find((r) => r.purity === row.purity) ?? null;

    const priceBreakdown = calculateGoldPriceBreakdown({
      purity: row.purity as Purity,
      ratePerGramInr: Number(rateRow?.rate_per_gram_inr ?? 7190),
      netGoldWeightG: Number(row.net_gold_weight_g),
      makingChargeType: row.making_charge_type as MakingChargeType,
      makingChargeValue: Number(row.making_charge_value),
      wastagePct: Number(row.wastage_pct),
      stoneChargesInr: Number(row.stone_charges_inr),
      gstPct: Number(row.gst_pct),
    });

    const { data: schemes } = await supabase
      .from("gold_schemes")
      .select("id, title, duration_months, min_monthly_inr, bonus_benefit, terms_summary")
      .eq("shop_id", row.shop_id)
      .eq("is_active", true);

    return { product, rateInfo: rateRow, priceBreakdown, schemes: schemes ?? [] };
  }

  const pg = await getLocalPg();
  await seedDatabase(pg);

  const product = await queryOne<{
    id: string;
    shop_id: string;
    category_id: string;
    category_name: string;
    name: string;
    slug: string;
    sku: string | null;
    description: string | null;
    purity: Purity;
    gross_weight_g: string;
    net_gold_weight_g: string;
    stone_weight_g: string;
    making_charge_type: MakingChargeType;
    making_charge_value: string;
    wastage_pct: string;
    stone_charges_inr: string;
    gst_pct: string;
    huid_code: string | null;
    stock_status: string;
    image_urls: string[];
    updated_at: string;
    shop_name: string;
    shop_address: string;
    shop_phone: string;
    bis_license_no: string | null;
    hallmark_center_info: string | null;
    shop_verification_status: string;
    district_id: string | null;
    city_id: string;
    city_name: string;
    district_name: string;
    partner_id: string;
    partner_business_name: string;
    partner_verification_badge: string;
  }>(
    `SELECT jp.*, jc.name AS category_name,
            gs.name AS shop_name, gs.address AS shop_address, gs.phone AS shop_phone,
            gs.bis_license_no, gs.hallmark_center_info, gs.verification_status AS shop_verification_status,
            gs.district_id, gs.city_id,
            c.name AS city_name, d.name AS district_name,
            pp.id AS partner_id, pp.business_name AS partner_business_name,
            pp.verification_badge AS partner_verification_badge
     FROM public.jewellery_products jp
     JOIN public.jewellery_categories jc ON jc.id = jp.category_id
     JOIN public.gold_shops gs ON gs.id = jp.shop_id
     JOIN public.partner_profiles pp ON pp.id = gs.partner_id
     JOIN public.cities c ON c.id = gs.city_id
     JOIN public.districts d ON d.id = c.district_id
     WHERE (jp.id::text = $1 OR jp.slug = $1)
       AND jp.is_published = true
       AND jp.verification_status = 'approved'
       AND jp.is_active = true
       AND jp.listing_status = 'published'
       AND pp.approval_status = 'approved'`,
    [idOrSlug]
  );

  if (!product) return null;

  const rateRow = await queryOne<{
    rate_per_gram_inr: string;
    source_name: string;
    source_note: string | null;
    effective_date: string;
  }>(
    `SELECT rate_per_gram_inr, source_name, source_note, effective_date
     FROM public.gold_rate_history
     WHERE purity = $1 AND is_current = true
     ORDER BY created_at DESC LIMIT 1`,
    [product.purity]
  );

  const priceBreakdown = calculateGoldPriceBreakdown({
    purity: product.purity,
    ratePerGramInr: Number(rateRow?.rate_per_gram_inr ?? 7190),
    netGoldWeightG: Number(product.net_gold_weight_g),
    makingChargeType: product.making_charge_type,
    makingChargeValue: Number(product.making_charge_value),
    wastagePct: Number(product.wastage_pct),
    stoneChargesInr: Number(product.stone_charges_inr),
    gstPct: Number(product.gst_pct),
  });

  const schemes = await queryRows<{
    id: string;
    title: string;
    duration_months: number;
    min_monthly_inr: string;
    bonus_benefit: string;
    terms_summary: string;
  }>(
    `SELECT id, title, duration_months, min_monthly_inr, bonus_benefit, terms_summary
     FROM public.gold_schemes WHERE shop_id = $1 AND is_active = true`,
    [product.shop_id]
  );

  return {
    product: {
      ...product,
      gross_weight_g: Number(product.gross_weight_g),
      net_gold_weight_g: Number(product.net_gold_weight_g),
      stone_weight_g: Number(product.stone_weight_g),
      making_charge_value: Number(product.making_charge_value),
      wastage_pct: Number(product.wastage_pct),
      stone_charges_inr: Number(product.stone_charges_inr),
      gst_pct: Number(product.gst_pct),
    },
    rateInfo: rateRow,
    priceBreakdown,
    schemes,
  };
}

export async function listActiveGoldSchemes() {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("gold_schemes")
      .select(
        `*,
         gold_shops!inner(name, city_id, bis_license_no, is_published, cities(name), partner_profiles!inner(verification_badge, approval_status))`
      )
      .eq("is_active", true)
      .eq("gold_shops.is_published", true)
      .eq("gold_shops.partner_profiles.approval_status", "approved")
      .order("min_monthly_inr", { ascending: true });
    if (error) throw error;

    return (data ?? []).map((row: Record<string, unknown>) => {
      const sh = (row.gold_shops as Record<string, unknown>) ?? {};
      const city = (sh.cities as Record<string, unknown>) ?? {};
      const pp = (sh.partner_profiles as Record<string, unknown>) ?? {};
      return {
        ...row,
        shop_name: String(sh.name ?? ""),
        city_id: String(sh.city_id ?? ""),
        city_name: String(city.name ?? ""),
        bis_license_no: (sh.bis_license_no as string | null) ?? null,
        verification_badge: String(pp.verification_badge ?? "verified_business"),
      };
    });
  }

  const pg = await getLocalPg();
  await seedDatabase(pg);

  return queryRows(
    `SELECT gs.*, sh.name AS shop_name, sh.city_id, c.name AS city_name,
            sh.bis_license_no, pp.verification_badge
     FROM public.gold_schemes gs
     JOIN public.gold_shops sh ON sh.id = gs.shop_id
     JOIN public.partner_profiles pp ON pp.id = sh.partner_id
     JOIN public.cities c ON c.id = sh.city_id
     WHERE gs.is_active = true AND sh.is_published = true AND pp.approval_status = 'approved'
     ORDER BY gs.min_monthly_inr ASC`
  );
}

export async function listPublishedBhumiProperties(filters: {
  districtId?: string | null;
  cityId?: string | null;
  localityId?: string | null;
  propertyType?: string | null;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  sellerType?: string | null;
  q?: string | null;
  limit?: number;
}) {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("properties")
      .select(
        `*,
         states(name),
         districts(name),
         cities(name),
         localities(name),
         partner_profiles!inner(business_name, partner_type, verification_badge, rera_registration_no, approval_status),
         builders(name),
         property_amenities(amenity_name)`
      )
      .eq("listing_status", "published")
      .eq("is_active", true)
      .neq("availability_status", "inactive")
      .eq("partner_profiles.approval_status", "approved")
      .order("is_featured", { ascending: false })
      .order("updated_at", { ascending: false });

    if (error) throw error;

    const search = filters.q?.trim().toLowerCase() ?? "";
    const minP = filters.minPrice ?? 0;
    const maxP = filters.maxPrice ?? 0;
    const minA = filters.minArea ?? 0;

    const mapped = (data ?? [])
      .map((row: Record<string, unknown>) => {
        const st = (row.states as Record<string, unknown>) ?? {};
        const dt = (row.districts as Record<string, unknown>) ?? {};
        const ct = (row.cities as Record<string, unknown>) ?? {};
        const lc = (row.localities as Record<string, unknown>) ?? {};
        const pp = (row.partner_profiles as Record<string, unknown>) ?? {};
        const bd = (row.builders as Record<string, unknown>) ?? {};
        const am = Array.isArray(row.property_amenities)
          ? (row.property_amenities as Array<{ amenity_name: string }>).map((a) => a.amenity_name)
          : [];

        return {
          ...row,
          state_name: String(st.name ?? ""),
          district_name: String(dt.name ?? ""),
          city_name: String(ct.name ?? ""),
          locality_name: (lc.name as string | null) ?? null,
          partner_business_name: String(pp.business_name ?? ""),
          partner_type: String(pp.partner_type ?? ""),
          partner_verification_badge: String(pp.verification_badge ?? "verified_business"),
          partner_rera_no: (pp.rera_registration_no as string | null) ?? null,
          builder_name: (bd.name as string | null) ?? null,
          image_urls: Array.isArray(row.image_urls) ? (row.image_urls as string[]) : [],
          amenities: am,
        };
      })
      .filter((item) => {
        const rec = item as Record<string, unknown>;
        if (filters.districtId && rec.district_id !== filters.districtId) return false;
        if (filters.cityId && rec.city_id !== filters.cityId) return false;
        if (filters.localityId && rec.locality_id !== filters.localityId) return false;
        if (filters.propertyType && rec.property_type !== filters.propertyType) return false;
        if (filters.sellerType && item.partner_type !== filters.sellerType) return false;
        if (minP > 0 && Number(rec.total_price_inr) < minP) return false;
        if (maxP > 0 && Number(rec.total_price_inr) > maxP) return false;
        if (minA > 0 && Number(rec.area_sqft) < minA) return false;
        if (search) {
          const hay = `${String(rec.title ?? "")} ${String(rec.address_line ?? "")} ${String(
            rec.description ?? ""
          )}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    return filters.limit ? mapped.slice(0, filters.limit) : mapped;
  }

  const pg = await getLocalPg();
  await seedDatabase(pg);

  const conditions: string[] = [
    `p.listing_status = 'published'`,
    `p.is_active = true`,
    `p.availability_status <> 'inactive'`,
    `pp.approval_status = 'approved'`,
  ];
  const params: unknown[] = [];

  if (filters.districtId) {
    params.push(filters.districtId);
    conditions.push(`p.district_id = $${params.length}`);
  }
  if (filters.cityId) {
    params.push(filters.cityId);
    conditions.push(`p.city_id = $${params.length}`);
  }
  if (filters.localityId) {
    params.push(filters.localityId);
    conditions.push(`p.locality_id = $${params.length}`);
  }
  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push(`p.property_type = $${params.length}`);
  }
  if ((filters.minPrice ?? 0) > 0) {
    params.push(filters.minPrice);
    conditions.push(`p.total_price_inr >= $${params.length}`);
  }
  if ((filters.maxPrice ?? 0) > 0) {
    params.push(filters.maxPrice);
    conditions.push(`p.total_price_inr <= $${params.length}`);
  }
  if ((filters.minArea ?? 0) > 0) {
    params.push(filters.minArea);
    conditions.push(`p.area_sqft >= $${params.length}`);
  }
  if (filters.sellerType) {
    params.push(filters.sellerType);
    conditions.push(`pp.partner_type = $${params.length}`);
  }
  const search = filters.q?.trim().toLowerCase() ?? "";
  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(lower(p.title) LIKE $${params.length} OR lower(p.address_line) LIKE $${params.length} OR lower(p.description) LIKE $${params.length})`
    );
  }

  const limitClause = filters.limit ? `LIMIT ${Math.max(1, Math.min(filters.limit, 50))}` : "";

  return queryRows(
    `SELECT p.*, s.name AS state_name, d.name AS district_name, c.name AS city_name,
            l.name AS locality_name, pp.business_name AS partner_business_name,
            pp.partner_type, pp.verification_badge AS partner_verification_badge,
            pp.rera_registration_no AS partner_rera_no, b.name AS builder_name,
            COALESCE(
              (SELECT json_agg(pa.amenity_name) FROM public.property_amenities pa WHERE pa.property_id = p.id),
              '[]'::json
            ) AS amenities
     FROM public.properties p
     JOIN public.states s ON s.id = p.state_id
     JOIN public.districts d ON d.id = p.district_id
     JOIN public.cities c ON c.id = p.city_id
     LEFT JOIN public.localities l ON l.id = p.locality_id
     JOIN public.partner_profiles pp ON pp.id = p.partner_id
     LEFT JOIN public.builders b ON b.id = p.builder_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY p.is_featured DESC, p.updated_at DESC
     ${limitClause}`,
    params
  );
}

export async function getPublishedBhumiPropertyDetail(idOrSlug: string) {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    let query = supabase
      .from("properties")
      .select(
        `*,
         states(name),
         districts(name),
         cities(name),
         localities(name),
         partner_profiles!inner(business_name, partner_type, phone, verification_badge, rera_registration_no, rera_valid_until, approval_status),
         builders(name, rera_project_no, established_year, completed_projects_count),
         property_amenities(amenity_name)`
      )
      .eq("listing_status", "published")
      .eq("is_active", true)
      .neq("availability_status", "inactive")
      .eq("partner_profiles.approval_status", "approved");

    query = UUID_RE.test(idOrSlug) ? query.eq("id", idOrSlug) : query.eq("slug", idOrSlug);
    const { data: row, error } = await query.maybeSingle();
    if (error || !row) return null;

    const st = (row.states as Record<string, unknown>) ?? {};
    const dt = (row.districts as Record<string, unknown>) ?? {};
    const ct = (row.cities as Record<string, unknown>) ?? {};
    const lc = (row.localities as Record<string, unknown>) ?? {};
    const pp = (row.partner_profiles as Record<string, unknown>) ?? {};
    const bd = (row.builders as Record<string, unknown>) ?? {};
    const am = Array.isArray(row.property_amenities)
      ? (row.property_amenities as Array<{ amenity_name: string }>).map((a) => a.amenity_name)
      : [];

    const property = {
      ...row,
      state_name: String(st.name ?? ""),
      district_name: String(dt.name ?? ""),
      city_name: String(ct.name ?? ""),
      locality_name: (lc.name as string | null) ?? null,
      partner_business_name: String(pp.business_name ?? ""),
      partner_type: String(pp.partner_type ?? ""),
      partner_phone: String(pp.phone ?? ""),
      partner_verification_badge: String(pp.verification_badge ?? "verified_business"),
      partner_rera_no: (pp.rera_registration_no as string | null) ?? null,
      partner_rera_valid_until: (pp.rera_valid_until as string | null) ?? null,
      builder_name: (bd.name as string | null) ?? null,
      builder_rera_no: (bd.rera_project_no as string | null) ?? null,
      established_year: (bd.established_year as number | null) ?? null,
      completed_projects_count: (bd.completed_projects_count as number | null) ?? null,
      image_urls: Array.isArray(row.image_urls) ? (row.image_urls as string[]) : [],
    };

    const { data: docs } = await supabase
      .from("property_documents")
      .select("id, document_type, file_name, review_status, reviewed_at, expiry_date, review_notes, verification_limitations")
      .eq("property_id", row.id)
      .order("created_at", { ascending: false });

    return { property, amenities: am, docs: docs ?? [] };
  }

  const pg = await getLocalPg();
  await seedDatabase(pg);

  const property = await queryOne<{
    id: string;
    partner_id: string;
    title: string;
    slug: string;
    property_type: string;
    description: string;
    state_name: string;
    district_id: string;
    district_name: string;
    city_id: string;
    city_name: string;
    locality_name: string | null;
    address_line: string;
    latitude: string | null;
    longitude: string | null;
    total_price_inr: string;
    area_sqft: string;
    price_per_sqft_inr: string;
    dimensions: string | null;
    facing: string | null;
    road_access: string | null;
    water_available: boolean;
    electricity_available: boolean;
    availability_status: string;
    rera_applicable: boolean;
    rera_number: string | null;
    rera_valid_until: string | null;
    rera_exemption_note: string | null;
    document_review_status: string;
    verification_limitations: string;
    image_urls: string[];
    updated_at: string;
    partner_business_name: string;
    partner_type: string;
    partner_phone: string;
    partner_verification_badge: string;
    partner_rera_no: string | null;
    builder_name: string | null;
    builder_rera_no: string | null;
  }>(
    `SELECT p.*, s.name AS state_name, d.name AS district_name, c.name AS city_name,
            l.name AS locality_name, pp.business_name AS partner_business_name,
            pp.partner_type, pp.phone AS partner_phone, pp.verification_badge AS partner_verification_badge,
            pp.rera_registration_no AS partner_rera_no,
            b.name AS builder_name, b.rera_project_no AS builder_rera_no
     FROM public.properties p
     JOIN public.states s ON s.id = p.state_id
     JOIN public.districts d ON d.id = p.district_id
     JOIN public.cities c ON c.id = p.city_id
     LEFT JOIN public.localities l ON l.id = p.locality_id
     JOIN public.partner_profiles pp ON pp.id = p.partner_id
     LEFT JOIN public.builders b ON b.id = p.builder_id
     WHERE (p.id::text = $1 OR p.slug = $1)
       AND p.listing_status = 'published'
       AND p.is_active = true
       AND p.availability_status <> 'inactive'
       AND pp.approval_status = 'approved'`,
    [idOrSlug]
  );

  if (!property) return null;

  const amenities = await queryRows<{ amenity_name: string }>(
    `SELECT amenity_name FROM public.property_amenities WHERE property_id = $1 ORDER BY amenity_name`,
    [property.id]
  );

  const docs = await queryRows<{
    id: string;
    document_type: string;
    file_name: string;
    review_status: string;
    reviewed_at: string | null;
    expiry_date: string | null;
    review_notes: string | null;
    verification_limitations: string | null;
  }>(
    `SELECT id, document_type, file_name, review_status, reviewed_at, expiry_date, review_notes, verification_limitations
     FROM public.property_documents WHERE property_id = $1 ORDER BY created_at DESC`,
    [property.id]
  );

  return { property, amenities: amenities.map((a) => a.amenity_name), docs };
}

export async function listGeographyHierarchy() {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const [{ data: states }, { data: districts }, { data: rawCities }, { data: localities }] =
      await Promise.all([
        supabase.from("states").select("*").eq("is_active", true).order("name"),
        supabase.from("districts").select("*").eq("is_active", true).order("name"),
        supabase
          .from("cities")
          .select("*, districts(name, states(name))")
          .order("is_pilot", { ascending: false })
          .order("is_operational", { ascending: false })
          .order("name"),
        supabase.from("localities").select("*").eq("is_active", true).order("name"),
      ]);

    const cities = (rawCities ?? []).map((c: Record<string, unknown>) => {
      const dt = (c.districts as Record<string, unknown>) ?? {};
      const st = (dt.states as Record<string, unknown>) ?? {};
      return {
        ...c,
        district_name: String(dt.name ?? ""),
        state_name: String(st.name ?? ""),
      };
    });

    return {
      states: states ?? [],
      districts: districts ?? [],
      cities,
      localities: localities ?? [],
    };
  }

  const pg = await getLocalPg();
  await seedDatabase(pg);

  const states = await queryRows(`SELECT * FROM public.states WHERE is_active = true ORDER BY name`);
  const districts = await queryRows(
    `SELECT * FROM public.districts WHERE is_active = true ORDER BY name`
  );
  const cities = await queryRows(
    `SELECT c.*, d.name AS district_name, s.name AS state_name
     FROM public.cities c
     JOIN public.districts d ON d.id = c.district_id
     JOIN public.states s ON s.id = d.state_id
     ORDER BY c.is_pilot DESC, c.is_operational DESC, c.name`
  );
  const localities = await queryRows(
    `SELECT * FROM public.localities WHERE is_active = true ORDER BY name`
  );

  return { states, districts, cities, localities };
}
