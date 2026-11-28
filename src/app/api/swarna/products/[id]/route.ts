import { NextRequest } from "next/server";
import { handleApiError, jsonError, jsonOk } from "@/lib/api/http";
import { getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";
import { calculateGoldPriceBreakdown } from "@/lib/services/gold-calculator";
import type { MakingChargeType, Purity } from "@/lib/types/domain";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const pg = await getLocalPg();
    await seedDatabase(pg);
    const { id } = await context.params;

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
      city_name: string;
      district_name: string;
      partner_id: string;
      partner_business_name: string;
      partner_verification_badge: string;
    }>(
      `SELECT jp.*, jc.name AS category_name,
              gs.name AS shop_name, gs.address AS shop_address, gs.phone AS shop_phone,
              gs.bis_license_no, gs.hallmark_center_info, gs.verification_status AS shop_verification_status,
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
         AND pp.approval_status = 'approved'`,
      [id]
    );

    if (!product) {
      return jsonError(404, "Jewellery product not found.");
    }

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
      ratePerGramInr: Number(rateRow?.rate_per_gram_inr ?? 0),
      netGoldWeightG: Number(product.net_gold_weight_g),
      makingChargeType: product.making_charge_type,
      makingChargeValue: Number(product.making_charge_value),
      wastagePct: Number(product.wastage_pct),
      stoneChargesInr: Number(product.stone_charges_inr),
      gstPct: Number(product.gst_pct),
    });

    const schemes = await queryRows(
      `SELECT * FROM public.gold_schemes WHERE shop_id = $1 AND is_active = true`,
      [product.shop_id]
    );

    return jsonOk({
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
      bisVerificationInfo: {
        note: "Customers can independently verify BIS 6-digit alphanumeric HUID codes via the official BIS Care app or bis.gov.in before purchase. Final GST invoice is issued directly by the partner jeweller.",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
