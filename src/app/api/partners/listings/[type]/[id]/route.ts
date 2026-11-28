import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { executeSql, queryOne } from "@/lib/db/local-pg";

const patchListingSchema = z.object({
  availabilityStatus: z
    .enum(["available", "under_negotiation", "booked", "sold", "inactive"])
    .optional(),
  stockStatus: z.enum(["in_stock", "made_to_order", "out_of_stock"]).optional(),
  totalPriceInr: z.number().positive().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const user = await requireRole(["gold_partner", "property_partner", "admin"]);
    const { type, id } = await context.params;
    const body = await req.json();
    const parsed = patchListingSchema.parse(body);

    const partner = await queryOne<{ id: string }>(
      `SELECT id FROM public.partner_profiles WHERE owner_user_id = $1`,
      [user.id]
    );
    const isAdmin = user.roles.includes("admin");

    if (type === "property") {
      const prop = await queryOne<{ id: string; partner_id: string; area_sqft: string }>(
        `SELECT id, partner_id, area_sqft FROM public.properties WHERE id = $1`,
        [id]
      );
      if (!prop) throw new HttpError(404, "Property not found.");
      if (!isAdmin && prop.partner_id !== partner?.id) {
        throw new HttpError(403, "Forbidden.");
      }
      const nextPricePerSqft = parsed.totalPriceInr
        ? Math.round((parsed.totalPriceInr / Number(prop.area_sqft)) * 100) / 100
        : null;
      await executeSql(
        `UPDATE public.properties
         SET availability_status = COALESCE($1, availability_status),
             total_price_inr = COALESCE($2, total_price_inr),
             price_per_sqft_inr = COALESCE($3, price_per_sqft_inr)
         WHERE id = $4`,
        [parsed.availabilityStatus ?? null, parsed.totalPriceInr ?? null, nextPricePerSqft, id]
      );
      return jsonOk({ updated: true });
    }

    if (type === "jewellery_product") {
      const prod = await queryOne<{ id: string; partner_id: string }>(
        `SELECT jp.id, gs.partner_id
         FROM public.jewellery_products jp
         JOIN public.gold_shops gs ON gs.id = jp.shop_id
         WHERE jp.id = $1`,
        [id]
      );
      if (!prod) throw new HttpError(404, "Product not found.");
      if (!isAdmin && prod.partner_id !== partner?.id) {
        throw new HttpError(403, "Forbidden.");
      }
      await executeSql(
        `UPDATE public.jewellery_products
         SET stock_status = COALESCE($1, stock_status)
         WHERE id = $2`,
        [parsed.stockStatus ?? null, id]
      );
      return jsonOk({ updated: true });
    }

    throw new HttpError(400, "Unsupported listing type.");
  } catch (err) {
    return handleApiError(err);
  }
}
