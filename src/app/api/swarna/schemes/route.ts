import { handleApiError, jsonOk } from "@/lib/api/http";
import { getLocalPg, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";

export async function GET() {
  try {
    const pg = await getLocalPg();
    await seedDatabase(pg);

    const schemes = await queryRows(
      `SELECT gs.*, sh.name AS shop_name, sh.city_id, c.name AS city_name,
              sh.bis_license_no, pp.verification_badge
       FROM public.gold_schemes gs
       JOIN public.gold_shops sh ON sh.id = gs.shop_id
       JOIN public.partner_profiles pp ON pp.id = sh.partner_id
       JOIN public.cities c ON c.id = sh.city_id
       WHERE gs.is_active = true AND sh.is_published = true AND pp.approval_status = 'approved'
       ORDER BY gs.min_monthly_inr ASC`
    );

    return jsonOk({ schemes });
  } catch (err) {
    return handleApiError(err);
  }
}
