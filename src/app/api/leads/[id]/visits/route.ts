import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getLocalPg, queryOne } from "@/lib/db/local-pg";
import { assertUserCanAccessLead, type LeadRecord } from "@/lib/services/crm-service";
import { visitActionSchema } from "@/lib/validators";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const lead = await queryOne<LeadRecord>(`SELECT * FROM public.leads WHERE id = $1`, [id]);
    if (!lead) throw new HttpError(404, "Lead not found.");
    await assertUserCanAccessLead(user, lead);

    const body = await req.json();
    const parsed = visitActionSchema.parse(body);

    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      if (parsed.action === "schedule") {
        if (!parsed.scheduledAt) {
          throw new HttpError(400, "scheduledAt timestamp is required.");
        }
        const visitId = randomUUID();
        const isoDate = new Date(parsed.scheduledAt).toISOString();

        if (parsed.visitType === "site_visit") {
          if (!lead.property_id) {
            throw new HttpError(400, "Lead is not linked to a property.");
          }
          await pg.query(
            `INSERT INTO public.site_visits (id, lead_id, property_id, customer_id, rep_id, partner_id, scheduled_at, status, meeting_point)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'requested',$8)`,
            [
              visitId,
              lead.id,
              lead.property_id,
              lead.customer_id,
              lead.assigned_rep_id,
              lead.partner_id,
              isoDate,
              parsed.meetingPoint ?? null,
            ]
          );
        } else {
          if (!lead.gold_shop_id) {
            throw new HttpError(400, "Lead is not linked to a gold shop.");
          }
          await pg.query(
            `INSERT INTO public.showroom_appointments (id, lead_id, gold_shop_id, jewellery_product_id, customer_id, rep_id, partner_id, appointment_type, scheduled_at, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'requested')`,
            [
              visitId,
              lead.id,
              lead.gold_shop_id,
              lead.jewellery_product_id,
              lead.customer_id,
              lead.assigned_rep_id,
              lead.partner_id,
              parsed.appointmentType ?? "showroom_visit",
              isoDate,
            ]
          );
        }

        await pg.query(
          `UPDATE public.leads SET status = 'VISIT_SCHEDULED', last_activity_at = now() WHERE id = $1`,
          [lead.id]
        );
        await pg.query(
          `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
           VALUES ($1, $2, 'visit_scheduled', 'Visit scheduled by team', true)`,
          [lead.id, user.id]
        );
        await pg.exec("COMMIT");
        return jsonOk({ visitId, status: "requested" }, 201);
      }

      if (!parsed.visitId) {
        throw new HttpError(400, "visitId is required for confirm/reschedule/complete/cancel.");
      }

      const table =
        parsed.visitType === "site_visit" ? "site_visits" : "showroom_appointments";
      const nextStatus =
        parsed.action === "confirm"
          ? "confirmed"
          : parsed.action === "reschedule"
          ? "rescheduled"
          : parsed.action === "complete"
          ? "completed"
          : "cancelled";

      await pg.query(
        `UPDATE public.${table}
         SET status = $1,
             scheduled_at = COALESCE($2::timestamptz, scheduled_at),
             partner_confirmed_by = CASE WHEN $1 = 'confirmed' THEN $3 ELSE partner_confirmed_by END
         WHERE id = $4 AND lead_id = $5`,
        [
          nextStatus,
          parsed.scheduledAt ? new Date(parsed.scheduledAt).toISOString() : null,
          user.id,
          parsed.visitId,
          lead.id,
        ]
      );

      if (parsed.action === "complete") {
        await pg.query(
          `UPDATE public.leads SET status = 'VISIT_COMPLETED', last_activity_at = now() WHERE id = $1`,
          [lead.id]
        );
        if (parsed.customerFeedback) {
          await pg.query(
            `INSERT INTO public.visit_feedback (visit_type, visit_id, lead_id, recorded_by, interest_level, customer_feedback, negotiation_notes)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [
              parsed.visitType,
              parsed.visitId,
              lead.id,
              user.id,
              parsed.interestLevel ?? "interested",
              parsed.customerFeedback,
              parsed.negotiationNotes ?? null,
            ]
          );
        }
      }

      await pg.query(
        `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
         VALUES ($1, $2, $3, $4, true)`,
        [lead.id, user.id, `visit_${nextStatus}`, `Visit status updated to ${nextStatus}`]
      );

      await pg.exec("COMMIT");
      return jsonOk({ visitId: parsed.visitId, status: nextStatus });
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }
  } catch (err) {
    return handleApiError(err);
  }
}
