import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { queryOne, queryRows } from "@/lib/db/local-pg";

export async function GET() {
  try {
    await requireRole(["admin", "area_manager"]);

    const summary = await queryOne<{
      total_leads: string;
      new_leads: string;
      assigned_leads: string;
      unassigned_leads: string;
      visits_scheduled: string;
      visits_completed: string;
      active_negotiations: string;
      confirmed_bookings: string;
      completed_transactions: string;
      cancelled_leads: string;
      overdue_follow_ups: string;
    }>(
      `SELECT
         COUNT(*)::text AS total_leads,
         COUNT(*) FILTER (WHERE status = 'NEW')::text AS new_leads,
         COUNT(*) FILTER (WHERE assigned_rep_id IS NOT NULL)::text AS assigned_leads,
         COUNT(*) FILTER (WHERE assigned_rep_id IS NULL)::text AS unassigned_leads,
         COUNT(*) FILTER (WHERE status = 'VISIT_SCHEDULED')::text AS visits_scheduled,
         COUNT(*) FILTER (WHERE status = 'VISIT_COMPLETED')::text AS visits_completed,
         COUNT(*) FILTER (WHERE status = 'NEGOTIATION')::text AS active_negotiations,
         COUNT(*) FILTER (WHERE status IN ('BOOKING_INITIATED','BOOKING_CONFIRMED'))::text AS confirmed_bookings,
         COUNT(*) FILTER (WHERE status = 'TRANSACTION_COMPLETED')::text AS completed_transactions,
         COUNT(*) FILTER (WHERE status IN ('CANCELLED','NOT_INTERESTED'))::text AS cancelled_leads,
         (SELECT COUNT(*)::text FROM public.follow_ups WHERE status = 'pending' AND scheduled_at < now()) AS overdue_follow_ups
       FROM public.leads`
    );

    const commissionTotals = await queryOne<{
      expected_total: string;
      payable_total: string;
      received_total: string;
    }>(
      `SELECT
         COALESCE(SUM(expected_amount_inr), 0)::text AS expected_total,
         COALESCE(SUM(payable_amount_inr), 0)::text AS payable_total,
         COALESCE(SUM(received_amount_inr), 0)::text AS received_total
       FROM public.commission_records`
    );

    const repPerformance = await queryRows(
      `SELECT sr.id, sr.employee_code, pr.full_name, sr.supported_vertical, sr.availability_status,
              COUNT(l.id)::int AS total_leads,
              COUNT(l.id) FILTER (WHERE l.status = 'TRANSACTION_COMPLETED')::int AS won_leads
       FROM public.sales_representatives sr
       JOIN public.profiles pr ON pr.id = sr.user_id
       LEFT JOIN public.leads l ON l.assigned_rep_id = sr.id
       GROUP BY sr.id, pr.full_name
       ORDER BY total_leads DESC`
    );

    const partnerPerformance = await queryRows(
      `SELECT pp.id, pp.business_name, pp.partner_type, pp.vertical, pp.approval_status, pp.verification_badge,
              pp.rera_registration_no, pp.bis_registration_no,
              COUNT(l.id)::int AS total_leads,
              COALESCE(SUM(cr.expected_amount_inr), 0)::numeric AS expected_commission_inr
       FROM public.partner_profiles pp
       LEFT JOIN public.leads l ON l.partner_id = pp.id
       LEFT JOIN public.commission_records cr ON cr.partner_id = pp.id
       GROUP BY pp.id
       ORDER BY pp.created_at DESC`
    );

    const pendingListings = {
      products: await queryRows(
        `SELECT jp.*, gs.name AS shop_name, pp.business_name AS partner_name
         FROM public.jewellery_products jp
         JOIN public.gold_shops gs ON gs.id = jp.shop_id
         JOIN public.partner_profiles pp ON pp.id = gs.partner_id
         ORDER BY jp.created_at DESC`
      ),
      shops: await queryRows(
        `SELECT gs.*, pp.business_name AS partner_name, c.name AS city_name
         FROM public.gold_shops gs
         JOIN public.partner_profiles pp ON pp.id = gs.partner_id
         JOIN public.cities c ON c.id = gs.city_id
         ORDER BY gs.created_at DESC`
      ),
      properties: await queryRows(
        `SELECT p.*, pp.business_name AS partner_name, pp.approval_status AS partner_approval_status, c.name AS city_name
         FROM public.properties p
         JOIN public.partner_profiles pp ON pp.id = p.partner_id
         JOIN public.cities c ON c.id = p.city_id
         ORDER BY p.created_at DESC`
      ),
    };

    const statusFunnel = await queryRows(
      `SELECT status, COUNT(*)::int AS count FROM public.leads GROUP BY status ORDER BY count DESC`
    );

    return jsonOk({
      summary,
      commissionTotals,
      repPerformance,
      partnerPerformance,
      pendingListings,
      statusFunnel,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
