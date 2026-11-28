import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import {
  createGoldShopSchema,
  createJewelleryProductSchema,
  createPropertySchema,
} from "@/lib/validators";

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 60) +
    "-" +
    randomUUID().slice(0, 5)
  );
}

const createSchemeSchema = z.object({
  shopId: z.string().uuid(),
  title: z.string().trim().min(3).max(160),
  durationMonths: z.number().int().min(3).max(60),
  minMonthlyInr: z.number().positive(),
  bonusBenefit: z.string().trim().min(4).max(300),
  termsSummary: z.string().trim().min(5).max(1000),
});

export async function GET() {
  try {
    const user = await requireRole(["gold_partner", "property_partner", "admin"]);
    const partner = await queryOne<{ id: string; approval_status: string }>(
      `SELECT id, approval_status FROM public.partner_profiles WHERE owner_user_id = $1`,
      [user.id]
    );
    if (!partner) {
      throw new HttpError(404, "No partner profile found.");
    }

    const shops = await queryRows(`SELECT * FROM public.gold_shops WHERE partner_id = $1`, [
      partner.id,
    ]);
    const products = await queryRows(
      `SELECT jp.* FROM public.jewellery_products jp JOIN public.gold_shops gs ON gs.id = jp.shop_id WHERE gs.partner_id = $1`,
      [partner.id]
    );
    const properties = await queryRows(`SELECT * FROM public.properties WHERE partner_id = $1`, [
      partner.id,
    ]);
    return jsonOk({ partner, shops, products, properties });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(["gold_partner", "property_partner", "admin"]);
    const partner = await queryOne<{ id: string; approval_status: string }>(
      `SELECT id, approval_status FROM public.partner_profiles WHERE owner_user_id = $1`,
      [user.id]
    );
    if (!partner) {
      throw new HttpError(403, "Partner profile required.");
    }
    if (partner.approval_status !== "approved") {
      throw new HttpError(
        403,
        "Your partner account must be approved by an administrator before creating marketplace listings."
      );
    }

    const body = await req.json();
    const kind = body?.kind as string;
    const pg = await getLocalPg();

    if (kind === "gold_shop") {
      const parsed = createGoldShopSchema.parse(body.data);
      const id = randomUUID();
      await pg.query(
        `INSERT INTO public.gold_shops (id, partner_id, name, slug, district_id, city_id, locality_id, address, phone, bis_license_no, hallmark_center_info, base_making_charge_pct, description, is_published, verification_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,false,'documents_received')`,
        [
          id,
          partner.id,
          parsed.name,
          slugify(parsed.name),
          parsed.districtId ?? null,
          parsed.cityId,
          parsed.localityId ?? null,
          parsed.address,
          parsed.phone,
          parsed.bisLicenseNo ?? null,
          parsed.hallmarkCenterInfo ?? null,
          parsed.baseMakingChargePct,
          parsed.description ?? null,
        ]
      );
      await writeAuditLog({
        actorId: user.id,
        action: "gold_shop_created",
        entityType: "gold_shop",
        entityId: id,
      });
      return jsonOk({ id, kind: "gold_shop" }, 201);
    }

    if (kind === "jewellery_product") {
      const parsed = createJewelleryProductSchema.parse(body.data);
      const shop = await queryOne<{ id: string }>(
        `SELECT id FROM public.gold_shops WHERE id = $1 AND partner_id = $2`,
        [parsed.shopId, partner.id]
      );
      if (!shop) throw new HttpError(403, "Gold shop not owned by your partner account.");

      const id = randomUUID();
      await pg.query(
        `INSERT INTO public.jewellery_products (
           id, shop_id, category_id, name, slug, sku, description, purity, gross_weight_g, net_gold_weight_g,
           stone_weight_g, making_charge_type, making_charge_value, wastage_pct, stone_charges_inr, gst_pct,
           huid_code, stock_status, image_urls, is_published, verification_status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'["/images/swarna-necklace.svg"]'::jsonb,false,'pending_review')`,
        [
          id,
          parsed.shopId,
          parsed.categoryId,
          parsed.name,
          slugify(parsed.name),
          parsed.sku ?? null,
          parsed.description ?? null,
          parsed.purity,
          parsed.grossWeightG,
          parsed.netGoldWeightG,
          parsed.stoneWeightG,
          parsed.makingChargeType,
          parsed.makingChargeValue,
          parsed.wastagePct,
          parsed.stoneChargesInr,
          parsed.gstPct,
          parsed.huidCode ?? null,
          parsed.stockStatus,
        ]
      );
      await writeAuditLog({
        actorId: user.id,
        action: "jewellery_product_created",
        entityType: "jewellery_product",
        entityId: id,
      });
      return jsonOk({ id, kind: "jewellery_product" }, 201);
    }

    if (kind === "gold_scheme") {
      const parsed = createSchemeSchema.parse(body.data);
      const shop = await queryOne<{ id: string }>(
        `SELECT id FROM public.gold_shops WHERE id = $1 AND partner_id = $2`,
        [parsed.shopId, partner.id]
      );
      if (!shop) throw new HttpError(403, "Gold shop not owned by your partner account.");
      const id = randomUUID();
      await pg.query(
        `INSERT INTO public.gold_schemes (id, shop_id, title, duration_months, min_monthly_inr, bonus_benefit, terms_summary)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          id,
          parsed.shopId,
          parsed.title,
          parsed.durationMonths,
          parsed.minMonthlyInr,
          parsed.bonusBenefit,
          parsed.termsSummary,
        ]
      );
      return jsonOk({ id, kind: "gold_scheme" }, 201);
    }

    if (kind === "property") {
      const parsed = createPropertySchema.parse(body.data);
      const id = randomUUID();
      const pricePerSqft = Math.round((parsed.totalPriceInr / parsed.areaSqft) * 100) / 100;

      await pg.exec("BEGIN");
      try {
        await pg.query(
          `INSERT INTO public.properties (
             id, partner_id, builder_id, title, slug, property_type, description,
             state_id, district_id, city_id, locality_id, address_line, latitude, longitude,
             total_price_inr, area_sqft, price_per_sqft_inr, dimensions, facing, road_access,
             water_available, electricity_available, rera_applicable, rera_number, rera_valid_until,
             rera_exemption_note, listing_status, image_urls
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,'pending_approval','["/images/bhumi-plot.svg"]'::jsonb)`,
          [
            id,
            partner.id,
            parsed.builderId ?? null,
            parsed.title,
            slugify(parsed.title),
            parsed.propertyType,
            parsed.description,
            parsed.stateId,
            parsed.districtId,
            parsed.cityId,
            parsed.localityId ?? null,
            parsed.addressLine,
            parsed.latitude ?? null,
            parsed.longitude ?? null,
            parsed.totalPriceInr,
            parsed.areaSqft,
            pricePerSqft,
            parsed.dimensions ?? null,
            parsed.facing ?? null,
            parsed.roadAccess ?? null,
            parsed.waterAvailable,
            parsed.electricityAvailable,
            parsed.reraApplicable,
            parsed.reraNumber ?? null,
            parsed.reraValidUntil ?? null,
            parsed.reraExemptionNote ?? null,
          ]
        );

        for (const amenity of parsed.amenities ?? []) {
          await pg.query(
            `INSERT INTO public.property_amenities (property_id, amenity_name) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [id, amenity]
          );
        }

        await pg.query(
          `INSERT INTO public.verification_requests (entity_type, entity_id, requested_by, status, notes)
           VALUES ('property', $1, $2, 'pending', $3)`,
          [id, user.id, `Property listing submitted for compliance review: ${parsed.title}`]
        );

        await pg.exec("COMMIT");
      } catch (err) {
        await pg.exec("ROLLBACK");
        throw err;
      }

      await writeAuditLog({
        actorId: user.id,
        action: "property_created",
        entityType: "property",
        entityId: id,
      });
      return jsonOk({ id, kind: "property", listingStatus: "pending_approval" }, 201);
    }

    throw new HttpError(400, "Unknown listing kind.");
  } catch (err) {
    return handleApiError(err);
  }
}
