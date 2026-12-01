import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { executeSql, getBackendMode, queryOne, queryRows } from "@/lib/db/local-pg";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const favSchema = z.object({
  itemType: z.enum(["jewellery_product", "property"]),
  itemId: z.string().uuid(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const { data: favs } = await sb
        .from("favourites")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      const prodIds = (favs ?? [])
        .filter((f) => f.item_type === "jewellery_product")
        .map((f) => f.item_id as string);
      const propIds = (favs ?? [])
        .filter((f) => f.item_type === "property")
        .map((f) => f.item_id as string);

      const [{ data: prods }, { data: props }] = await Promise.all([
        prodIds.length > 0
          ? sb
              .from("jewellery_products")
              .select("id, name, slug, purity, net_gold_weight_g, image_urls, gold_shops(name)")
              .in("id", prodIds)
          : Promise.resolve({ data: [] }),
        propIds.length > 0
          ? sb
              .from("properties")
              .select("id, title, slug, property_type, total_price_inr, area_sqft, image_urls, cities(name)")
              .in("id", propIds)
          : Promise.resolve({ data: [] }),
      ]);

      const prodMap = new Map((prods ?? []).map((p: Record<string, unknown>) => [p.id, p]));
      const propMap = new Map((props ?? []).map((p: Record<string, unknown>) => [p.id, p]));

      const products = (favs ?? [])
        .filter((f) => f.item_type === "jewellery_product" && prodMap.has(f.item_id))
        .map((f) => {
          const p = prodMap.get(f.item_id) as Record<string, unknown>;
          return {
            favourite_id: f.id,
            item_id: f.item_id,
            name: p.name,
            slug: p.slug,
            purity: p.purity,
            net_gold_weight_g: p.net_gold_weight_g,
            image_urls: p.image_urls,
            shop_name: ((p.gold_shops as Record<string, unknown>) ?? {}).name ?? "",
          };
        });

      const properties = (favs ?? [])
        .filter((f) => f.item_type === "property" && propMap.has(f.item_id))
        .map((f) => {
          const p = propMap.get(f.item_id) as Record<string, unknown>;
          return {
            favourite_id: f.id,
            item_id: f.item_id,
            title: p.title,
            slug: p.slug,
            property_type: p.property_type,
            total_price_inr: p.total_price_inr,
            area_sqft: p.area_sqft,
            image_urls: p.image_urls,
            city_name: ((p.cities as Record<string, unknown>) ?? {}).name ?? "",
          };
        });

      return jsonOk({ products, properties });
    }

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

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const { data: existing } = await sb
        .from("favourites")
        .select("id")
        .eq("user_id", user.id)
        .eq("item_type", parsed.itemType)
        .eq("item_id", parsed.itemId)
        .maybeSingle();

      if (existing) {
        await sb.from("favourites").delete().eq("id", existing.id);
        return jsonOk({ saved: false });
      }
      await sb.from("favourites").insert({
        user_id: user.id,
        item_type: parsed.itemType,
        item_id: parsed.itemId,
      });
      return jsonOk({ saved: true }, 201);
    }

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
