import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { getSessionUser, requireAuth } from "@/lib/auth/session";
import { executeSql, getBackendMode, queryRows } from "@/lib/db/local-pg";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const recentSchema = z.object({
  itemType: z.enum(["jewellery_product", "property"]),
  itemId: z.string().uuid(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const { data: rows } = await sb
        .from("recently_viewed")
        .select("item_type, item_id, viewed_at")
        .eq("user_id", user.id)
        .order("viewed_at", { ascending: false })
        .limit(12);

      const prodIds = (rows ?? [])
        .filter((r) => r.item_type === "jewellery_product")
        .map((r) => r.item_id as string);
      const propIds = (rows ?? [])
        .filter((r) => r.item_type === "property")
        .map((r) => r.item_id as string);

      const [{ data: prods }, { data: props }] = await Promise.all([
        prodIds.length > 0
          ? sb.from("jewellery_products").select("id, name, slug").in("id", prodIds)
          : Promise.resolve({ data: [] }),
        propIds.length > 0
          ? sb.from("properties").select("id, title, slug").in("id", propIds)
          : Promise.resolve({ data: [] }),
      ]);
      const prodMap = new Map((prods ?? []).map((p) => [p.id, p]));
      const propMap = new Map((props ?? []).map((p) => [p.id, p]));

      const items = (rows ?? []).map((r) => {
        const meta =
          r.item_type === "jewellery_product"
            ? prodMap.get(r.item_id)
            : propMap.get(r.item_id);
        return {
          item_type: r.item_type,
          item_id: r.item_id,
          viewed_at: r.viewed_at,
          title: meta ? ("name" in meta ? meta.name : meta.title) : null,
          slug: meta?.slug ?? null,
        };
      });
      return jsonOk({ items });
    }

    const items = await queryRows(
      `SELECT rv.item_type, rv.item_id, rv.viewed_at,
              COALESCE(jp.name, p.title) AS title,
              COALESCE(jp.slug, p.slug) AS slug
       FROM public.recently_viewed rv
       LEFT JOIN public.jewellery_products jp ON rv.item_type = 'jewellery_product' AND jp.id = rv.item_id
       LEFT JOIN public.properties p ON rv.item_type = 'property' AND p.id = rv.item_id
       WHERE rv.user_id = $1
       ORDER BY rv.viewed_at DESC
       LIMIT 12`,
      [user.id]
    );
    return jsonOk({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return jsonOk({ tracked: false });
    const body = await req.json();
    const parsed = recentSchema.parse(body);

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      await sb.from("recently_viewed").upsert(
        {
          user_id: user.id,
          item_type: parsed.itemType,
          item_id: parsed.itemId,
          viewed_at: new Date().toISOString(),
        },
        { onConflict: "user_id,item_type,item_id" }
      );
      return jsonOk({ tracked: true });
    }

    await executeSql(
      `INSERT INTO public.recently_viewed (user_id, item_type, item_id, viewed_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (user_id, item_type, item_id)
       DO UPDATE SET viewed_at = now()`,
      [user.id, parsed.itemType, parsed.itemId]
    );
    return jsonOk({ tracked: true });
  } catch (err) {
    return handleApiError(err);
  }
}
