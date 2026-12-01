import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getBackendMode, getLocalPg, queryOne } from "@/lib/db/local-pg";
import { assertUserCanAccessLead, type LeadRecord } from "@/lib/services/crm-service";
import {
  sendShowroomAppointmentConfirmationEmail,
  sendSiteVisitConfirmationEmail,
} from "@/lib/services/email";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { visitActionSchema } from "@/lib/validators";

async function dispatchVisitEmail(params: {
  lead: LeadRecord;
  visitType: "site_visit" | "showroom_appointment";
  visitId: string;
  scheduledAt: string;
  status: string;
  meetingPoint?: string | null;
}) {
  if (!["requested", "confirmed", "rescheduled"].includes(params.status)) return;

  if (params.visitType === "site_visit") {
    let propTitle = "SwarnaBhumi Property";
    if (params.lead.property_id) {
      if (getBackendMode() === "supabase") {
        const sb = await createSupabaseServerClient();
        const { data } = await sb
          .from("properties")
          .select("title")
          .eq("id", params.lead.property_id)
          .maybeSingle();
        if (data?.title) propTitle = String(data.title);
      } else {
        const row = await queryOne<{ title: string }>(
          `SELECT title FROM public.properties WHERE id = $1`,
          [params.lead.property_id]
        );
        if (row?.title) propTitle = row.title;
      }
    }
    await sendSiteVisitConfirmationEmail({
      to: params.lead.customer_email,
      customerName: params.lead.customer_name,
      leadCode: params.lead.lead_code,
      propertyTitle: propTitle,
      meetingPoint: params.meetingPoint,
      scheduledAt: params.scheduledAt,
      status: params.status,
      visitId: params.visitId,
    });
  } else {
    let shopName = "SwarnaBhumi Partner Showroom";
    let productName: string | null = null;
    if (params.lead.gold_shop_id) {
      if (getBackendMode() === "supabase") {
        const sb = await createSupabaseServerClient();
        const { data } = await sb
          .from("gold_shops")
          .select("name")
          .eq("id", params.lead.gold_shop_id)
          .maybeSingle();
        if (data?.name) shopName = String(data.name);
      } else {
        const row = await queryOne<{ name: string }>(
          `SELECT name FROM public.gold_shops WHERE id = $1`,
          [params.lead.gold_shop_id]
        );
        if (row?.name) shopName = row.name;
      }
    }
    if (params.lead.jewellery_product_id) {
      if (getBackendMode() === "supabase") {
        const sb = await createSupabaseServerClient();
        const { data } = await sb
          .from("jewellery_products")
          .select("name")
          .eq("id", params.lead.jewellery_product_id)
          .maybeSingle();
        if (data?.name) productName = String(data.name);
      } else {
        const row = await queryOne<{ name: string }>(
          `SELECT name FROM public.jewellery_products WHERE id = $1`,
          [params.lead.jewellery_product_id]
        );
        if (row?.name) productName = row.name;
      }
    }
    await sendShowroomAppointmentConfirmationEmail({
      to: params.lead.customer_email,
      customerName: params.lead.customer_name,
      leadCode: params.lead.lead_code,
      shopName,
      productName,
      scheduledAt: params.scheduledAt,
      status: params.status,
      appointmentId: params.visitId,
    });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const isSupabase = getBackendMode() === "supabase";

    let lead: LeadRecord | null = null;
    if (isSupabase) {
      const sb = await createSupabaseServerClient();
      const { data } = await sb.from("leads").select("*").eq("id", id).maybeSingle();
      lead = data as LeadRecord | null;
    } else {
      lead = await queryOne<LeadRecord>(`SELECT * FROM public.leads WHERE id = $1`, [id]);
    }
    if (!lead) throw new HttpError(404, "Lead not found.");
    await assertUserCanAccessLead(user, lead);

    const body = await req.json();
    const parsed = visitActionSchema.parse(body);

    if (isSupabase) {
      const sb = await createSupabaseServerClient();

      if (parsed.action === "schedule") {
        if (!parsed.scheduledAt) throw new HttpError(400, "scheduledAt timestamp is required.");
        const visitId = randomUUID();
        const isoDate = new Date(parsed.scheduledAt).toISOString();

        if (parsed.visitType === "site_visit") {
          if (!lead.property_id) throw new HttpError(400, "Lead is not linked to a property.");
          const { error } = await sb.from("site_visits").insert({
            id: visitId,
            lead_id: lead.id,
            property_id: lead.property_id,
            customer_id: lead.customer_id,
            rep_id: lead.assigned_rep_id,
            partner_id: lead.partner_id,
            scheduled_at: isoDate,
            status: "requested",
            meeting_point: parsed.meetingPoint ?? null,
          });
          if (error) throw new HttpError(400, error.message);
        } else {
          if (!lead.gold_shop_id) throw new HttpError(400, "Lead is not linked to a gold shop.");
          const { error } = await sb.from("showroom_appointments").insert({
            id: visitId,
            lead_id: lead.id,
            gold_shop_id: lead.gold_shop_id,
            jewellery_product_id: lead.jewellery_product_id,
            customer_id: lead.customer_id,
            rep_id: lead.assigned_rep_id,
            partner_id: lead.partner_id,
            appointment_type: parsed.appointmentType ?? "showroom_visit",
            scheduled_at: isoDate,
            status: "requested",
          });
          if (error) throw new HttpError(400, error.message);
        }

        await sb
          .from("leads")
          .update({ status: "VISIT_SCHEDULED", last_activity_at: new Date().toISOString() })
          .eq("id", lead.id);
        await sb.from("lead_activities").insert({
          lead_id: lead.id,
          actor_id: user.id,
          activity_type: "visit_scheduled",
          summary: "Visit scheduled by team",
          customer_visible: true,
        });

        await dispatchVisitEmail({
          lead,
          visitType: parsed.visitType,
          visitId,
          scheduledAt: isoDate,
          status: "requested",
          meetingPoint: parsed.meetingPoint,
        });

        return jsonOk({ visitId, status: "requested" }, 201);
      }

      if (!parsed.visitId) {
        throw new HttpError(400, "visitId is required for confirm/reschedule/complete/cancel.");
      }

      const table = parsed.visitType === "site_visit" ? "site_visits" : "showroom_appointments";
      const nextStatus =
        parsed.action === "confirm"
          ? "confirmed"
          : parsed.action === "reschedule"
          ? "rescheduled"
          : parsed.action === "complete"
          ? "completed"
          : "cancelled";

      const upd: Record<string, unknown> = { status: nextStatus };
      if (parsed.scheduledAt) upd.scheduled_at = new Date(parsed.scheduledAt).toISOString();
      if (nextStatus === "confirmed") upd.partner_confirmed_by = user.id;

      const { data: updatedVisit, error: updErr } = await sb
        .from(table)
        .update(upd)
        .eq("id", parsed.visitId)
        .eq("lead_id", lead.id)
        .select("*")
        .single();
      if (updErr) throw new HttpError(400, updErr.message);

      if (parsed.action === "complete") {
        await sb
          .from("leads")
          .update({ status: "VISIT_COMPLETED", last_activity_at: new Date().toISOString() })
          .eq("id", lead.id);
        if (parsed.customerFeedback) {
          await sb.from("visit_feedback").insert({
            visit_type: parsed.visitType,
            visit_id: parsed.visitId,
            lead_id: lead.id,
            recorded_by: user.id,
            interest_level: parsed.interestLevel ?? "interested",
            customer_feedback: parsed.customerFeedback,
            negotiation_notes: parsed.negotiationNotes ?? null,
          });
        }
      }

      await sb.from("lead_activities").insert({
        lead_id: lead.id,
        actor_id: user.id,
        activity_type: `visit_${nextStatus}`,
        summary: `Visit status updated to ${nextStatus}`,
        customer_visible: true,
      });

      await dispatchVisitEmail({
        lead,
        visitType: parsed.visitType,
        visitId: parsed.visitId,
        scheduledAt: String(updatedVisit?.scheduled_at ?? new Date().toISOString()),
        status: nextStatus,
        meetingPoint: (updatedVisit?.meeting_point as string | null) ?? parsed.meetingPoint,
      });

      return jsonOk({ visitId: parsed.visitId, status: nextStatus });
    }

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

        await dispatchVisitEmail({
          lead,
          visitType: parsed.visitType,
          visitId,
          scheduledAt: isoDate,
          status: "requested",
          meetingPoint: parsed.meetingPoint,
        });

        return jsonOk({ visitId, status: "requested" }, 201);
      }

      if (!parsed.visitId) {
        throw new HttpError(400, "visitId is required for confirm/reschedule/complete/cancel.");
      }

      const table = parsed.visitType === "site_visit" ? "site_visits" : "showroom_appointments";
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

      const visitRow = await queryOne<{ scheduled_at: string; meeting_point?: string | null }>(
        `SELECT scheduled_at ${parsed.visitType === "site_visit" ? ", meeting_point" : ""} FROM public.${table} WHERE id = $1`,
        [parsed.visitId]
      );

      await dispatchVisitEmail({
        lead,
        visitType: parsed.visitType,
        visitId: parsed.visitId,
        scheduledAt: visitRow?.scheduled_at ?? new Date().toISOString(),
        status: nextStatus,
        meetingPoint: visitRow?.meeting_point ?? parsed.meetingPoint,
      });

      return jsonOk({ visitId: parsed.visitId, status: nextStatus });
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }
  } catch (err) {
    return handleApiError(err);
  }
}
