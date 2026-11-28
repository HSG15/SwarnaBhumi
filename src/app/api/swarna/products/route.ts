import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { getLocalPg, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";
import { calculateGoldPriceBreakdown } from "@/lib/services/gold-calculator";
import type { MakingChargeType, Purity } from "@/lib/types/domain";

export async function GET(req: NextRequest) {
  try {
    const pg = await getLocalPg();
    await seedDatabase(pg);

    const sp = req.nextUrl.searchParams;
    const cityId = sp.get("cityId");
    const categorySlug = sp.get("category");
    const purity = sp.get("purity");
    const search = sp.get("q")?.trim().toLowerCase() ?? "";
    const minWeight = Number(sp.get("minWeight") || 0);
    const maxWeight = Number(sp.get("maxWeight") || 0);
    const maxBudget = Number(sp.get("maxBudget") || 0);
    const shopId = sp.get("shopId");

    const ratesRows = await queryRows<{ purity: Purity; rate_per_gram_inr: string }>(
      `SELECT purity, rate_per_gram_inr FROM public.gold_rate_history WHERE is_current = true`
    );
    const rateMap = new Map<Purity, number>(
      ratesRows.map((r) => [r.purity, Number(r.rate_per_gram_inr)])
    );

    const conditions: string[] = [
      `jp.is_published = true`,
      `jp.verification_status = 'approved'`,
      `gs.is_published = true`,
      `pp.approval_status = 'approved'`,
    ];
    const params: unknown[] = [];

    if (cityId) {
      params.push(cityId);
      conditions.push(`gs.city_id = $${params.length}`);
    }
    if (categorySlug) {
      params.push(categorySlug);
      conditions.push(`jc.slug = $${params.length}`);
    }
    if (purity && ["18K", "22K", "24K"].includes(purity)) {
      params.push(purity);
      conditions.push(`jp.purity = $${params.length}`);
    }
    if (shopId) {
      params.push(shopId);
      conditions.push(`jp.shop_id = $${params.length}`);
    }
    if (minWeight > 0) {
      params.push(minWeight);
      conditions.push(`jp.net_gold_weight_g >= $${params.length}`);
    }
    if (maxWeight > 0) {
      params.push(maxWeight);
      conditions.push(`jp.net_gold_weight_g <= $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(lower(jp.name) LIKE $${params.length} OR lower(gs.name) LIKE $${params.length} OR lower(coalesce(jp.description,'')) LIKE $${params.length})`
      );
    }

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
       ORDER BY jp.is_featured DESC, jp.updated_at DESC`,
      params
    );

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
      .filter((item) =>
        maxBudget > 0 ? item.priceBreakdown.estimatedTotalInr <= maxBudget : true
      );

    const categories = await queryRows(
      `SELECT id, name, slug, description FROM public.jewellery_categories ORDER BY display_order`
    );
    const shops = await queryRows(
      `SELECT gs.*, c.name AS city_name, pp.verification_badge
       FROM public.gold_shops gs
       JOIN public.partner_profiles pp ON pp.id = gs.partner_id
       JOIN public.cities c ON c.id = gs.city_id
       WHERE gs.is_published = true AND pp.approval_status = 'approved'
       ORDER BY gs.name`
    );

    return jsonOk({ products: enriched, categories, shops });
  } catch (err) {
    return handleApiError(err);
  }
}
