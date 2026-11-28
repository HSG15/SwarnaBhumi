import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { getSessionUser, requireAuth } from "@/lib/auth/session";
import { executeSql, queryRows } from "@/lib/db/local-pg";

const recentSchema = z.object({
  itemType: z.enum(["jewellery_product", "property"]),
  itemId: z.string().uuid(),
});

export async function GET() {
  try {
    const user = await requireAuth();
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
