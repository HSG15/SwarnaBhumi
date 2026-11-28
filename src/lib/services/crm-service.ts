import { randomUUID } from "node:crypto";
import { HttpError } from "@/lib/api/http";
import { getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";
import {
  selectBestRepresentative,
  type AssignmentCandidate,
  type AssignmentRuleConfig,
} from "@/lib/services/lead-assignment";
import type { BusinessVertical, LeadStatus, SessionUser } from "@/lib/types/domain";

export interface LeadRecord {
  id: string;
  lead_code: string;
  customer_id: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  vertical: BusinessVertical;
  gold_shop_id: string | null;
  jewellery_product_id: string | null;
  property_id: string | null;
  partner_id: string | null;
  assigned_rep_id: string | null;
  district_id: string | null;
  city_id: string | null;
  locality_id: string | null;
  lead_source: string;
  status: LeadStatus;
  priority: string;
  customer_requirements: string | null;
  budget_min_inr: string | null;
  budget_max_inr: string | null;
  next_follow_up_at: string | null;
  last_activity_at: string;
  created_at: string;
  updated_at: string;
}

async function generateLeadCode(vertical: BusinessVertical): Promise<string> {
  const prefix = vertical === "swarna" ? "SB-SW" : "SB-BH";
  const year = new Date().getFullYear();
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}

export async function createLeadWithAutoAssignment(params: {
  actor: SessionUser | null;
  vertical: BusinessVertical;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  goldShopId?: string | null;
  jewelleryProductId?: string | null;
  propertyId?: string | null;
  partnerId?: string | null;
  districtId?: string | null;
  cityId?: string | null;
  localityId?: string | null;
  leadSource: string;
  priority: "low" | "medium" | "high" | "urgent";
  customerRequirements?: string | null;
  budgetMinInr?: number | null;
  budgetMaxInr?: number | null;
  preferredVisitDate?: string | null;
  appointmentType?: "showroom_visit" | "product_reservation";
}) {
  const pg = await getLocalPg();

  let partnerId = params.partnerId ?? null;
  let goldShopId = params.goldShopId ?? null;
  let districtId = params.districtId ?? null;
  let cityId = params.cityId ?? null;
  let localityId = params.localityId ?? null;

  if (params.jewelleryProductId) {
    const prod = await queryOne<{
      shop_id: string;
      partner_id: string;
      district_id: string | null;
      city_id: string;
      locality_id: string | null;
      name: string;
    }>(
      `SELECT jp.shop_id, gs.partner_id, gs.district_id, gs.city_id, gs.locality_id, jp.name
       FROM public.jewellery_products jp
       JOIN public.gold_shops gs ON gs.id = jp.shop_id
       WHERE jp.id = $1`,
      [params.jewelleryProductId]
    );
    if (!prod) throw new HttpError(404, "Referenced jewellery product was not found.");
    goldShopId = prod.shop_id;
    partnerId = prod.partner_id;
    districtId = districtId ?? prod.district_id;
    cityId = cityId ?? prod.city_id;
    localityId = localityId ?? prod.locality_id;
  } else if (goldShopId) {
    const shop = await queryOne<{
      partner_id: string;
      district_id: string | null;
      city_id: string;
      locality_id: string | null;
    }>(
      `SELECT partner_id, district_id, city_id, locality_id FROM public.gold_shops WHERE id = $1`,
      [goldShopId]
    );
    if (!shop) throw new HttpError(404, "Referenced gold shop was not found.");
    partnerId = shop.partner_id;
    districtId = districtId ?? shop.district_id;
    cityId = cityId ?? shop.city_id;
    localityId = localityId ?? shop.locality_id;
  } else if (params.propertyId) {
    const prop = await queryOne<{
      partner_id: string;
      district_id: string;
      city_id: string;
      locality_id: string | null;
    }>(
      `SELECT partner_id, district_id, city_id, locality_id FROM public.properties WHERE id = $1`,
      [params.propertyId]
    );
    if (!prop) throw new HttpError(404, "Referenced property was not found.");
    partnerId = prop.partner_id;
    districtId = districtId ?? prop.district_id;
    cityId = cityId ?? prop.city_id;
    localityId = localityId ?? prop.locality_id;
  }

  // Load rules & rep pool
  const rulesRaw = await queryRows<{
    id: string;
    rule_name: string;
    vertical: "swarna" | "bhumi" | "both" | null;
    district_id: string | null;
    city_id: string | null;
    mode: "auto_balanced" | "territory_first" | "manual_queue";
    allow_busy_fallback: boolean;
    priority: number;
  }>(
    `SELECT id, rule_name, vertical, district_id, city_id, mode, allow_busy_fallback, priority
     FROM public.assignment_rules WHERE is_active = true ORDER BY priority ASC`
  );

  const rules: AssignmentRuleConfig[] = rulesRaw.map((r) => ({
    id: r.id,
    ruleName: r.rule_name,
    vertical: r.vertical,
    districtId: r.district_id,
    cityId: r.city_id,
    mode: r.mode,
    allowBusyFallback: r.allow_busy_fallback,
    priority: r.priority,
  }));

  const repsRaw = await queryRows<{
    id: string;
    user_id: string;
    supported_vertical: "swarna" | "bhumi" | "both";
    availability_status: "available" | "busy" | "on_leave" | "offline";
    max_active_leads: number;
    last_assigned_at: string | null;
    active_count: string;
  }>(
    `SELECT sr.id, sr.user_id, sr.supported_vertical, sr.availability_status,
            sr.max_active_leads, sr.last_assigned_at,
            COUNT(l.id) FILTER (WHERE l.status NOT IN ('TRANSACTION_COMPLETED','CANCELLED','NOT_INTERESTED')) AS active_count
     FROM public.sales_representatives sr
     LEFT JOIN public.leads l ON l.assigned_rep_id = sr.id
     WHERE sr.is_active = true AND sr.is_area_manager = false
     GROUP BY sr.id`
  );

  const territoriesRaw = await queryRows<{
    rep_id: string;
    district_id: string | null;
    city_id: string | null;
  }>(`SELECT rep_id, district_id, city_id FROM public.sales_territories`);

  const candidates: AssignmentCandidate[] = repsRaw.map((rep) => ({
    repId: rep.id,
    userId: rep.user_id,
    supportedVertical: rep.supported_vertical,
    availabilityStatus: rep.availability_status,
    maxActiveLeads: rep.max_active_leads,
    currentActiveLeads: Number(rep.active_count || 0),
    lastAssignedAt: rep.last_assigned_at,
    territories: territoriesRaw
      .filter((t) => t.rep_id === rep.id)
      .map((t) => ({ districtId: t.district_id, cityId: t.city_id })),
  }));

  const decision = selectBestRepresentative({
    vertical: params.vertical,
    districtId,
    cityId,
    rules,
    candidates,
  });

  const leadId = randomUUID();
  const leadCode = await generateLeadCode(params.vertical);
  const initialStatus: LeadStatus = params.preferredVisitDate ? "VISIT_SCHEDULED" : "NEW";

  await pg.exec("BEGIN");
  try {
    await pg.query(
      `INSERT INTO public.leads (
        id, lead_code, customer_id, customer_name, customer_email, customer_phone,
        vertical, gold_shop_id, jewellery_product_id, property_id, partner_id,
        assigned_rep_id, district_id, city_id, locality_id, lead_source, status,
        priority, customer_requirements, budget_min_inr, budget_max_inr
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [
        leadId,
        leadCode,
        params.actor?.id ?? null,
        params.customerName,
        params.customerEmail,
        params.customerPhone,
        params.vertical,
        goldShopId,
        params.jewelleryProductId ?? null,
        params.propertyId ?? null,
        partnerId,
        decision.assignedRepId,
        districtId,
        cityId,
        localityId,
        params.leadSource,
        initialStatus,
        params.priority,
        params.customerRequirements ?? null,
        params.budgetMinInr ?? null,
        params.budgetMaxInr ?? null,
      ]
    );

    await pg.query(
      `INSERT INTO public.lead_assignments (lead_id, previous_rep_id, new_rep_id, assignment_mode, rule_id, assigned_by, reason)
       VALUES ($1, NULL, $2, $3, $4, $5, $6)`,
      [
        leadId,
        decision.assignedRepId,
        decision.mode,
        decision.ruleId,
        params.actor?.id ?? null,
        decision.reason,
      ]
    );

    await pg.query(
      `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
       VALUES ($1, $2, 'lead_created', $3, true)`,
      [
        leadId,
        params.actor?.id ?? null,
        `Enquiry ${leadCode} submitted for ${params.vertical === "swarna" ? "Swarna Gold & Jewellery" : "Bhumi Real Estate"}`,
      ]
    );

    if (decision.assignedRepId) {
      await pg.query(
        `UPDATE public.sales_representatives SET last_assigned_at = now() WHERE id = $1`,
        [decision.assignedRepId]
      );
      await pg.query(
        `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
         VALUES ($1, $2, 'rep_assigned', 'SwarnaBhumi representative assigned to coordinate your request', true)`,
        [leadId, params.actor?.id ?? null]
      );
    }

    if (params.preferredVisitDate) {
      const visitDateIso = new Date(params.preferredVisitDate).toISOString();
      if (params.vertical === "bhumi" && params.propertyId) {
        await pg.query(
          `INSERT INTO public.site_visits (lead_id, property_id, customer_id, rep_id, partner_id, scheduled_at, status)
           VALUES ($1,$2,$3,$4,$5,$6,'requested')`,
          [
            leadId,
            params.propertyId,
            params.actor?.id ?? null,
            decision.assignedRepId,
            partnerId,
            visitDateIso,
          ]
        );
      } else if (params.vertical === "swarna" && goldShopId) {
        await pg.query(
          `INSERT INTO public.showroom_appointments (lead_id, gold_shop_id, jewellery_product_id, customer_id, rep_id, partner_id, appointment_type, scheduled_at, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'requested')`,
          [
            leadId,
            goldShopId,
            params.jewelleryProductId ?? null,
            params.actor?.id ?? null,
            decision.assignedRepId,
            partnerId,
            params.appointmentType ?? "showroom_visit",
            visitDateIso,
          ]
        );
      }
      await pg.query(
        `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
         VALUES ($1, $2, 'visit_requested', 'Visit / showroom appointment requested', true)`,
        [leadId, params.actor?.id ?? null]
      );
    }

    await pg.exec("COMMIT");
  } catch (err) {
    await pg.exec("ROLLBACK");
    throw err;
  }

  // Post-commit notifications
  if (decision.assignedRepId) {
    const repUser = candidates.find((c) => c.repId === decision.assignedRepId);
    if (repUser) {
      await createNotification({
        userId: repUser.userId,
        title: `New Lead Assigned: ${leadCode}`,
        body: `${params.customerName} submitted a ${params.vertical.toUpperCase()} enquiry.`,
        category: "crm",
        linkUrl: "/dashboard/sales",
      });
    }
  } else {
    const admins = await queryRows<{ user_id: string }>(
      `SELECT user_id FROM public.user_roles WHERE role = 'admin' AND is_active = true`
    );
    for (const adm of admins) {
      await createNotification({
        userId: adm.user_id,
        title: `Unassigned Lead Alert: ${leadCode}`,
        body: `Lead ${leadCode} could not be auto-assigned (${decision.reason}).`,
        category: "crm",
        linkUrl: "/dashboard/admin",
      });
    }
  }

  if (partnerId) {
    const partnerOwner = await queryOne<{ owner_user_id: string }>(
      `SELECT owner_user_id FROM public.partner_profiles WHERE id = $1`,
      [partnerId]
    );
    if (partnerOwner) {
      await createNotification({
        userId: partnerOwner.owner_user_id,
        title: `New Customer Enquiry (${leadCode})`,
        body: `${params.customerName} enquired about your ${params.vertical} listing.`,
        category: "partner",
        linkUrl: "/dashboard/partner",
      });
    }
  }

  await writeAuditLog({
    actorId: params.actor?.id ?? null,
    action: "lead_created",
    entityType: "lead",
    entityId: leadId,
    details: {
      leadCode,
      vertical: params.vertical,
      assignedRepId: decision.assignedRepId,
      assignmentMode: decision.mode,
    },
  });

  return {
    id: leadId,
    leadCode,
    status: initialStatus,
    assignedRepId: decision.assignedRepId,
    assignmentReason: decision.reason,
  };
}

export async function assertUserCanAccessLead(user: SessionUser, lead: LeadRecord) {
  if (user.roles.includes("admin")) return;

  if (user.roles.includes("area_manager")) {
    const mgrTerritories = await queryRows<{ district_id: string | null; city_id: string | null }>(
      `SELECT st.district_id, st.city_id
       FROM public.sales_representatives sr
       JOIN public.sales_territories st ON st.rep_id = sr.id
       WHERE sr.user_id = $1 AND sr.is_active = true`,
      [user.id]
    );
    const inTerritory = mgrTerritories.some(
      (t) =>
        (lead.city_id && t.city_id === lead.city_id) ||
        (lead.district_id && t.district_id === lead.district_id)
    );
    if (inTerritory) return;
  }

  if (user.roles.includes("sales_rep")) {
    const rep = await queryOne<{ id: string }>(
      `SELECT id FROM public.sales_representatives WHERE user_id = $1 AND is_active = true`,
      [user.id]
    );
    if (rep && lead.assigned_rep_id === rep.id) return;
  }

  if (
    (user.roles.includes("gold_partner") || user.roles.includes("property_partner")) &&
    lead.partner_id
  ) {
    const partnerAccess = await queryOne<{ id: string }>(
      `SELECT id FROM public.partner_profiles WHERE id = $1 AND owner_user_id = $2
       UNION
       SELECT partner_id AS id FROM public.partner_users WHERE partner_id = $1 AND user_id = $2 AND is_active = true`,
      [lead.partner_id, user.id]
    );
    if (partnerAccess) return;
  }

  if (lead.customer_id && lead.customer_id === user.id) return;

  throw new HttpError(403, "You are not authorized to access this lead.");
}
