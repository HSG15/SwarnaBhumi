import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { queryOne, queryRows } from "@/lib/db/local-pg";

export async function GET() {
  try {
    const user = await requireRole(["admin", "gold_partner", "property_partner"]);
    const isAdmin = user.roles.includes("admin");

    if (isAdmin) {
      const records = await queryRows(
        `SELECT cr.*, pp.business_name AS partner_name, b.booking_code, b.vertical,
                rl.rule_name, cs.settlement_code
         FROM public.commission_records cr
         JOIN public.partner_profiles pp ON pp.id = cr.partner_id
         JOIN public.bookings b ON b.id = cr.booking_id
         LEFT JOIN public.commission_rules rl ON rl.id = cr.rule_id
         LEFT JOIN public.commission_settlements cs ON cs.id = cr.settlement_id
         ORDER BY cr.created_at DESC`
      );
      const settlements = await queryRows(
        `SELECT cs.*, pp.business_name AS partner_name
         FROM public.commission_settlements cs
         LEFT JOIN public.partner_profiles pp ON pp.id = cs.partner_id
         ORDER BY cs.settled_at DESC`
      );
      return jsonOk({ records, settlements });
    }

    const partner = await queryOne<{ id: string }>(
      `SELECT id FROM public.partner_profiles WHERE owner_user_id = $1`,
      [user.id]
    );
    if (!partner) return jsonOk({ records: [], settlements: [] });

    const records = await queryRows(
      `SELECT cr.*, b.booking_code, b.vertical, rl.rule_name
       FROM public.commission_records cr
       JOIN public.bookings b ON b.id = cr.booking_id
       LEFT JOIN public.commission_rules rl ON rl.id = cr.rule_id
       WHERE cr.partner_id = $1
       ORDER BY cr.created_at DESC`,
      [partner.id]
    );
    const settlements = await queryRows(
      `SELECT * FROM public.commission_settlements WHERE partner_id = $1 ORDER BY settled_at DESC`,
      [partner.id]
    );
    return jsonOk({ records, settlements });
  } catch (err) {
    return handleApiError(err);
  }
}
