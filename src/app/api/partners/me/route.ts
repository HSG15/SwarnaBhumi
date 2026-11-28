import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { queryOne, queryRows } from "@/lib/db/local-pg";

export async function GET() {
  try {
    const user = await requireAuth();

    const partner = await queryOne<{ id: string }>(
      `SELECT pp.*, c.name AS city_name, d.name AS district_name
       FROM public.partner_profiles pp
       LEFT JOIN public.cities c ON c.id = pp.city_id
       LEFT JOIN public.districts d ON d.id = pp.district_id
       WHERE pp.owner_user_id = $1
          OR pp.id IN (SELECT partner_id FROM public.partner_users WHERE user_id = $1 AND is_active = true)
       ORDER BY pp.created_at DESC LIMIT 1`,
      [user.id]
    );

    if (!partner) {
      return jsonOk({ partner: null, documents: [], shops: [], products: [], schemes: [], builders: [], properties: [] });
    }

    const documents = await queryRows(
      `SELECT * FROM public.partner_documents WHERE partner_id = $1 ORDER BY created_at DESC`,
      [partner.id]
    );
    const shops = await queryRows(
      `SELECT gs.*, c.name AS city_name FROM public.gold_shops gs JOIN public.cities c ON c.id = gs.city_id WHERE gs.partner_id = $1 ORDER BY gs.created_at DESC`,
      [partner.id]
    );
    const products = await queryRows(
      `SELECT jp.*, gs.name AS shop_name, jc.name AS category_name
       FROM public.jewellery_products jp
       JOIN public.gold_shops gs ON gs.id = jp.shop_id
       JOIN public.jewellery_categories jc ON jc.id = jp.category_id
       WHERE gs.partner_id = $1 ORDER BY jp.created_at DESC`,
      [partner.id]
    );
    const schemes = await queryRows(
      `SELECT sch.*, gs.name AS shop_name
       FROM public.gold_schemes sch
       JOIN public.gold_shops gs ON gs.id = sch.shop_id
       WHERE gs.partner_id = $1 ORDER BY sch.created_at DESC`,
      [partner.id]
    );
    const builders = await queryRows(
      `SELECT * FROM public.builders WHERE partner_id = $1 ORDER BY created_at DESC`,
      [partner.id]
    );
    const properties = await queryRows(
      `SELECT p.*, c.name AS city_name, d.name AS district_name
       FROM public.properties p
       JOIN public.cities c ON c.id = p.city_id
       JOIN public.districts d ON d.id = p.district_id
       WHERE p.partner_id = $1 ORDER BY p.created_at DESC`,
      [partner.id]
    );

    return jsonOk({
      partner,
      documents,
      shops,
      products,
      schemes,
      builders,
      properties,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
