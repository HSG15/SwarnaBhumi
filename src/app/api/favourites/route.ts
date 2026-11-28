import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { executeSql, queryOne, queryRows } from "@/lib/db/local-pg";

const favSchema = z.object({
  itemType: z.enum(["jewellery_product", "property"]),
  itemId: z.string().uuid(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const products = await queryRows(
      `SELECT f.id AS favourite_id, f.item_id, jp.name, jp.slug, jp.purity, jp.net_gold_weight_g, jp.image_urls, gs.name AS shop_name
       FROM public.favourites f
       JOIN public.jewellery_products jp ON jp.id = f.item_id
       JOIN public.gold_shops gs ON gs.id = jp.shop_id
       WHERE f.user_id = $1 AND f.item_type = 'jewellery_product'
       ORDER BY f.created_at DESC`,
      [user.id]
    );
    const properties = await queryRows(
      `SELECT f.id AS favourite_id, f.item_id, p.title, p.slug, p.property_type, p.total_price_inr, p.area_sqft, p.image_urls, c.name AS city_name
       FROM public.favourites f
       JOIN public.properties p ON p.id = f.item_id
       JOIN public.cities c ON c.id = p.city_id
       WHERE f.user_id = $1 AND f.item_type = 'property'
       ORDER BY f.created_at DESC`,
      [user.id]
    );
    return jsonOk({ products, properties });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = favSchema.parse(body);

    const existing = await queryOne<{ id: string }>(
      `SELECT id FROM public.favourites WHERE user_id = $1 AND item_type = $2 AND item_id = $3`,
      [user.id, parsed.itemType, parsed.itemId]
    );

    if (existing) {
      await executeSql(`DELETE FROM public.favourites WHERE id = $1`, [existing.id]);
      return jsonOk({ saved: false });
    }

    await executeSql(
      `INSERT INTO public.favourites (user_id, item_type, item_id) VALUES ($1, $2, $3)`,
      [user.id, parsed.itemType, parsed.itemId]
    );
    return jsonOk({ saved: true }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
