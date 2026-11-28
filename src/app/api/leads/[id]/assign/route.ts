import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { getLocalPg, queryOne } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";
import { assertUserCanAccessLead, type LeadRecord } from "@/lib/services/crm-service";
import { assignLeadSchema } from "@/lib/validators";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["admin", "area_manager"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = assignLeadSchema.parse(body);

    const lead = await queryOne<LeadRecord>(`SELECT * FROM public.leads WHERE id = $1`, [id]);
    if (!lead) throw new HttpError(404, "Lead not found.");
    await assertUserCanAccessLead(user, lead);

    let repUserId: string | null = null;
    if (parsed.repId) {
      const rep = await queryOne<{ id: string; user_id: string; is_active: boolean }>(
        `SELECT id, user_id, is_active FROM public.sales_representatives WHERE id = $1`,
        [parsed.repId]
      );
      if (!rep || !rep.is_active) {
        throw new HttpError(400, "Target sales representative is inactive or not found.");
      }
      repUserId = rep.user_id;
    }

    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      await pg.query(
        `UPDATE public.leads SET assigned_rep_id = $1, last_activity_at = now() WHERE id = $2`,
        [parsed.repId, id]
      );
      await pg.query(
        `INSERT INTO public.lead_assignments (lead_id, previous_rep_id, new_rep_id, assignment_mode, assigned_by, reason)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, lead.assigned_rep_id, parsed.repId, parsed.mode, user.id, parsed.reason]
      );
      await pg.query(
        `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
         VALUES ($1, $2, 'lead_reassigned', $3, true)`,
        [id, user.id, "Lead assignment updated by operations team"]
      );
      if (parsed.repId) {
        await pg.query(
          `UPDATE public.sales_representatives SET last_assigned_at = now() WHERE id = $1`,
          [parsed.repId]
        );
      }
      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    if (repUserId) {
      await createNotification({
        userId: repUserId,
        title: `Lead Assigned: ${lead.lead_code}`,
        body: `Reason: ${parsed.reason}`,
        category: "crm",
        linkUrl: "/dashboard/sales",
      });
    }

    await writeAuditLog({
      actorId: user.id,
      action: "lead_reassigned",
      entityType: "lead",
      entityId: id,
      details: {
        previousRepId: lead.assigned_rep_id,
        newRepId: parsed.repId,
        reason: parsed.reason,
      },
    });

    return jsonOk({ assignedRepId: parsed.repId });
  } catch (err) {
    return handleApiError(err);
  }
}
