import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { assertUserCanAccessLead, type LeadRecord } from "@/lib/services/crm-service";
import { updateLeadSchema } from "@/lib/validators";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;

    const lead = await queryOne<LeadRecord>(
      `SELECT l.*, c.name AS city_name, d.name AS district_name,
              jp.name AS product_name, gs.name AS shop_name,
              p.title AS property_title, pp.business_name AS partner_name,
              rep_prof.full_name AS assigned_rep_name, rep_prof.phone AS assigned_rep_phone
       FROM public.leads l
       LEFT JOIN public.cities c ON c.id = l.city_id
       LEFT JOIN public.districts d ON d.id = l.district_id
       LEFT JOIN public.jewellery_products jp ON jp.id = l.jewellery_product_id
       LEFT JOIN public.gold_shops gs ON gs.id = l.gold_shop_id
       LEFT JOIN public.properties p ON p.id = l.property_id
       LEFT JOIN public.partner_profiles pp ON pp.id = l.partner_id
       LEFT JOIN public.sales_representatives sr ON sr.id = l.assigned_rep_id
       LEFT JOIN public.profiles rep_prof ON rep_prof.id = sr.user_id
       WHERE l.id = $1`,
      [id]
    );
    if (!lead) throw new HttpError(404, "Lead not found.");
    await assertUserCanAccessLead(user, lead);

    const isStaff =
      user.roles.includes("admin") ||
      user.roles.includes("area_manager") ||
      user.roles.includes("sales_rep");
    const isPartner =
      user.roles.includes("gold_partner") || user.roles.includes("property_partner");

    const activities = await queryRows(
      `SELECT la.id, la.activity_type, la.summary, la.customer_visible, la.created_at,
              pr.full_name AS actor_name
       FROM public.lead_activities la
       LEFT JOIN public.profiles pr ON pr.id = la.actor_id
       WHERE la.lead_id = $1 ${!isStaff && !isPartner ? "AND la.customer_visible = true" : ""}
       ORDER BY la.created_at DESC`,
      [id]
    );

    const siteVisits = await queryRows(
      `SELECT sv.*, p.title AS property_title
       FROM public.site_visits sv
       JOIN public.properties p ON p.id = sv.property_id
       WHERE sv.lead_id = $1 ORDER BY sv.scheduled_at DESC`,
      [id]
    );

    const showroomAppointments = await queryRows(
      `SELECT sa.*, gs.name AS shop_name, jp.name AS product_name
       FROM public.showroom_appointments sa
       JOIN public.gold_shops gs ON gs.id = sa.gold_shop_id
       LEFT JOIN public.jewellery_products jp ON jp.id = sa.jewellery_product_id
       WHERE sa.lead_id = $1 ORDER BY sa.scheduled_at DESC`,
      [id]
    );

    const bookingRequests = await queryRows(
      `SELECT * FROM public.booking_requests WHERE lead_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    // Strictly hide internal notes & assignment logs from pure customers
    const notes = isStaff
      ? await queryRows(
          `SELECT ln.*, pr.full_name AS author_name
           FROM public.lead_notes ln
           JOIN public.profiles pr ON pr.id = ln.author_id
           WHERE ln.lead_id = $1 ORDER BY ln.created_at DESC`,
          [id]
        )
      : [];

    const assignments = isStaff
      ? await queryRows(
          `SELECT la.*, prev_p.full_name AS previous_rep_name, new_p.full_name AS new_rep_name
           FROM public.lead_assignments la
           LEFT JOIN public.sales_representatives prev_r ON prev_r.id = la.previous_rep_id
           LEFT JOIN public.profiles prev_p ON prev_p.id = prev_r.user_id
           LEFT JOIN public.sales_representatives new_r ON new_r.id = la.new_rep_id
           LEFT JOIN public.profiles new_p ON new_p.id = new_r.user_id
           WHERE la.lead_id = $1 ORDER BY la.created_at DESC`,
          [id]
        )
      : [];

    const followUps = isStaff
      ? await queryRows(
          `SELECT * FROM public.follow_ups WHERE lead_id = $1 ORDER BY scheduled_at DESC`,
          [id]
        )
      : [];

    return jsonOk({
      lead: isStaff || isPartner ? lead : { ...lead, priority: undefined },
      activities,
      siteVisits,
      showroomAppointments,
      bookingRequests,
      notes,
      assignments,
      followUps,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const isStaff =
      user.roles.includes("admin") ||
      user.roles.includes("area_manager") ||
      user.roles.includes("sales_rep");
    const isPartner =
      user.roles.includes("gold_partner") || user.roles.includes("property_partner");

    if (!isStaff && !isPartner) {
      throw new HttpError(403, "Customers cannot directly modify internal CRM lead states.");
    }

    const { id } = await context.params;
    const lead = await queryOne<LeadRecord>(`SELECT * FROM public.leads WHERE id = $1`, [id]);
    if (!lead) throw new HttpError(404, "Lead not found.");
    await assertUserCanAccessLead(user, lead);

    const body = await req.json();
    const parsed = updateLeadSchema.parse(body);

    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      if (parsed.status || parsed.priority || parsed.nextFollowUpAt !== undefined) {
        await pg.query(
          `UPDATE public.leads
           SET status = COALESCE($1, status),
               priority = COALESCE($2, priority),
               next_follow_up_at = CASE WHEN $3::boolean THEN $4::timestamptz ELSE next_follow_up_at END,
               last_activity_at = now()
           WHERE id = $5`,
          [
            parsed.status ?? null,
            parsed.priority ?? null,
            parsed.nextFollowUpAt !== undefined,
            parsed.nextFollowUpAt ?? null,
            id,
          ]
        );
      }

      if (parsed.status && parsed.status !== lead.status) {
        await pg.query(
          `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
           VALUES ($1, $2, 'status_changed', $3, true)`,
          [id, user.id, `Lead progress updated from ${lead.status} to ${parsed.status}`]
        );
      }

      if (parsed.noteText || parsed.callOutcome) {
        await pg.query(
          `INSERT INTO public.lead_notes (lead_id, author_id, note_text, call_outcome, is_internal)
           VALUES ($1, $2, $3, $4, true)`,
          [id, user.id, parsed.noteText ?? `Call outcome: ${parsed.callOutcome}`, parsed.callOutcome ?? null]
        );
        await pg.query(
          `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
           VALUES ($1, $2, $3, $4, false)`,
          [
            id,
            user.id,
            parsed.callOutcome ? "call_logged" : "internal_note",
            parsed.callOutcome
              ? `Call outcome recorded: ${parsed.callOutcome}`
              : "Internal sales note added",
          ]
        );
      }

      if (parsed.nextFollowUpAt) {
        await pg.query(
          `INSERT INTO public.follow_ups (lead_id, rep_id, scheduled_at, status, notes)
           VALUES ($1, $2, $3::timestamptz, 'pending', $4)`,
          [
            id,
            lead.assigned_rep_id,
            parsed.nextFollowUpAt,
            parsed.followUpNotes ?? "Scheduled follow-up call",
          ]
        );
      }

      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    await writeAuditLog({
      actorId: user.id,
      action: "lead_updated",
      entityType: "lead",
      entityId: id,
      details: { status: parsed.status, callOutcome: parsed.callOutcome },
    });

    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
