import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getBackendMode, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { assertUserCanAccessLead, type LeadRecord } from "@/lib/services/crm-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateLeadSchema } from "@/lib/validators";

function isStaffForLead(user: { roles: string[] }, leadVertical: string): boolean {
  if (user.roles.includes("admin")) return true;
  if (user.roles.includes("swarna_admin") && leadVertical === "swarna") return true;
  if (user.roles.includes("bhumi_admin") && leadVertical === "bhumi") return true;
  if (user.roles.includes("area_manager") || user.roles.includes("sales_rep")) return true;
  return false;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;

    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      const { data: leadRaw } = await supabase
        .from("leads")
        .select(
          `*, cities(name), districts(name), jewellery_products(name), gold_shops(name),
           properties(title), partner_profiles(business_name),
           sales_representatives(profiles(full_name, phone))`
        )
        .eq("id", id)
        .maybeSingle();
      if (!leadRaw) throw new HttpError(404, "Lead not found.");
      const lead = leadRaw as unknown as LeadRecord;
      await assertUserCanAccessLead(user, lead);

      const isStaff = isStaffForLead(user, lead.vertical);
      const isPartner =
        user.roles.includes("gold_partner") || user.roles.includes("property_partner");

      let actQ = supabase
        .from("lead_activities")
        .select("id, activity_type, summary, customer_visible, created_at, profiles(full_name)")
        .eq("lead_id", id)
        .order("created_at", { ascending: false });
      if (!isStaff && !isPartner) actQ = actQ.eq("customer_visible", true);

      const [
        { data: activities },
        { data: siteVisits },
        { data: showroomAppointments },
        { data: bookingRequests },
        { data: notes },
        { data: assignments },
        { data: followUps },
      ] = await Promise.all([
        actQ,
        supabase
          .from("site_visits")
          .select("*, properties(title)")
          .eq("lead_id", id)
          .order("scheduled_at", { ascending: false }),
        supabase
          .from("showroom_appointments")
          .select("*, gold_shops(name), jewellery_products(name)")
          .eq("lead_id", id)
          .order("scheduled_at", { ascending: false }),
        supabase
          .from("booking_requests")
          .select("*")
          .eq("lead_id", id)
          .order("created_at", { ascending: false }),
        isStaff
          ? supabase
              .from("lead_notes")
              .select("*, profiles(full_name)")
              .eq("lead_id", id)
              .order("created_at", { ascending: false })
          : Promise.resolve({ data: [] }),
        isStaff
          ? supabase
              .from("lead_assignments")
              .select("*")
              .eq("lead_id", id)
              .order("created_at", { ascending: false })
          : Promise.resolve({ data: [] }),
        isStaff
          ? supabase
              .from("follow_ups")
              .select("*")
              .eq("lead_id", id)
              .order("scheduled_at", { ascending: false })
          : Promise.resolve({ data: [] }),
      ]);

      return jsonOk({
        lead: isStaff || isPartner ? leadRaw : { ...leadRaw, priority: undefined },
        activities: (activities ?? []).map((a: Record<string, unknown>) => ({
          ...a,
          actor_name: ((a.profiles as Record<string, unknown>) ?? {}).full_name ?? null,
        })),
        siteVisits: (siteVisits ?? []).map((sv: Record<string, unknown>) => ({
          ...sv,
          property_title: ((sv.properties as Record<string, unknown>) ?? {}).title ?? "",
        })),
        showroomAppointments: (showroomAppointments ?? []).map((sa: Record<string, unknown>) => ({
          ...sa,
          shop_name: ((sa.gold_shops as Record<string, unknown>) ?? {}).name ?? "",
          product_name: ((sa.jewellery_products as Record<string, unknown>) ?? {}).name ?? null,
        })),
        bookingRequests: bookingRequests ?? [],
        notes: (notes ?? []).map((n: Record<string, unknown>) => ({
          ...n,
          author_name: ((n.profiles as Record<string, unknown>) ?? {}).full_name ?? "",
        })),
        assignments: assignments ?? [],
        followUps: followUps ?? [],
      });
    }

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

    const isStaff = isStaffForLead(user, lead.vertical);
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
    const { id } = await context.params;
    let lead: LeadRecord | null = null;

    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase.from("leads").select("*").eq("id", id).maybeSingle();
      lead = data as LeadRecord | null;
    } else {
      lead = await queryOne<LeadRecord>(`SELECT * FROM public.leads WHERE id = $1`, [id]);
    }
    if (!lead) throw new HttpError(404, "Lead not found.");

    const isStaff = isStaffForLead(user, lead.vertical);
    const isPartner =
      user.roles.includes("gold_partner") || user.roles.includes("property_partner");

    if (!isStaff && !isPartner) {
      throw new HttpError(403, "Customers or cross-vertical admins cannot modify this lead.");
    }

    await assertUserCanAccessLead(user, lead);
    const body = await req.json();
    const parsed = updateLeadSchema.parse(body);

    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      if (parsed.status || parsed.priority || parsed.nextFollowUpAt !== undefined) {
        const upd: Record<string, unknown> = { last_activity_at: new Date().toISOString() };
        if (parsed.status) upd.status = parsed.status;
        if (parsed.priority) upd.priority = parsed.priority;
        if (parsed.nextFollowUpAt !== undefined) upd.next_follow_up_at = parsed.nextFollowUpAt;
        const { error } = await supabase.from("leads").update(upd).eq("id", id);
        if (error) throw new HttpError(400, error.message);
      }

      if (parsed.status && parsed.status !== lead.status) {
        await supabase.from("lead_activities").insert({
          lead_id: id,
          actor_id: user.id,
          activity_type: "status_changed",
          summary: `Lead progress updated from ${lead.status} to ${parsed.status}`,
          customer_visible: true,
        });
      }

      if (parsed.noteText || parsed.callOutcome) {
        await supabase.from("lead_notes").insert({
          lead_id: id,
          author_id: user.id,
          note_text: parsed.noteText ?? `Call outcome: ${parsed.callOutcome}`,
          call_outcome: parsed.callOutcome ?? null,
          is_internal: true,
        });
        await supabase.from("lead_activities").insert({
          lead_id: id,
          actor_id: user.id,
          activity_type: parsed.callOutcome ? "call_logged" : "internal_note",
          summary: parsed.callOutcome
            ? `Call outcome recorded: ${parsed.callOutcome}`
            : "Internal sales note added",
          customer_visible: false,
        });
      }

      if (parsed.nextFollowUpAt) {
        await supabase.from("follow_ups").insert({
          lead_id: id,
          rep_id: lead.assigned_rep_id,
          scheduled_at: parsed.nextFollowUpAt,
          status: "pending",
          notes: parsed.followUpNotes ?? "Scheduled follow-up call",
        });
      }
    } else {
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
            [
              id,
              user.id,
              parsed.noteText ?? `Call outcome: ${parsed.callOutcome}`,
              parsed.callOutcome ?? null,
            ]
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
    }

    await writeAuditLog({
      actorId: user.id,
      action: "lead_updated",
      entityType: lead.vertical === "swarna" ? "swarna_lead" : "bhumi_lead",
      entityId: id,
      details: { status: parsed.status, callOutcome: parsed.callOutcome },
    });

    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
