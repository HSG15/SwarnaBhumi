import { randomUUID } from "node:crypto";
import { HttpError } from "@/lib/api/http";
import { getBackendMode, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";
import {
  sendCustomerEnquiryConfirmationEmail,
  sendShowroomAppointmentConfirmationEmail,
  sendSiteVisitConfirmationEmail,
  sendVerticalAdminNewEnquiryEmail,
} from "@/lib/services/email";
import {
  selectBestRepresentative,
  type AssignmentCandidate,
  type AssignmentRuleConfig,
} from "@/lib/services/lead-assignment";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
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

async function dispatchLeadNotifications(input: {
  vertical: BusinessVertical;
  leadId: string;
  leadCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  itemName: string;
  shopName: string;
  locationName?: string | null;
  requirements?: string | null;
  preferredVisitDate?: string | null;
  visitId: string | null;
}) {
  const tasks: Array<Promise<unknown>> = [
    sendCustomerEnquiryConfirmationEmail({
      to: input.customerEmail,
      customerName: input.customerName,
      leadCode: input.leadCode,
      vertical: input.vertical,
      itemName: input.itemName,
      locationName: input.locationName,
      requirements: input.requirements,
      leadId: input.leadId,
    }),
    sendVerticalAdminNewEnquiryEmail({
      vertical: input.vertical,
      leadCode: input.leadCode,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      itemName: input.itemName,
      locationName: input.locationName,
      requirements: input.requirements,
      leadId: input.leadId,
    }),
  ];

  if (input.preferredVisitDate && input.visitId) {
    const scheduledAt = new Date(input.preferredVisitDate).toISOString();
    if (input.vertical === "swarna") {
      tasks.push(
        sendShowroomAppointmentConfirmationEmail({
          to: input.customerEmail,
          customerName: input.customerName,
          leadCode: input.leadCode,
          shopName: input.shopName,
          productName: input.itemName,
          scheduledAt,
          status: "requested",
          appointmentId: input.visitId,
        })
      );
    } else {
      tasks.push(
        sendSiteVisitConfirmationEmail({
          to: input.customerEmail,
          customerName: input.customerName,
          leadCode: input.leadCode,
          propertyTitle: input.itemName,
          scheduledAt,
          status: "requested",
          visitId: input.visitId,
        })
      );
    }
  }

  await Promise.all(tasks);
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
  let partnerId = params.partnerId ?? null;
  let goldShopId = params.goldShopId ?? null;
  let districtId = params.districtId ?? null;
  let cityId = params.cityId ?? null;
  let localityId = params.localityId ?? null;

  let itemName = params.vertical === "swarna" ? "Swarna Jewellery Enquiry" : "Bhumi Property Enquiry";
  let shopName = "Partner Showroom";
  let locationName: string | null = null;

  const isSupabase = getBackendMode() === "supabase";

  if (isSupabase) {
    const admin = createSupabaseAdminClient();

    if (params.jewelleryProductId) {
      const { data: prod } = await admin
        .from("jewellery_products")
        .select("name, shop_id, gold_shops!inner(name, partner_id, district_id, city_id, locality_id, cities(name))")
        .eq("id", params.jewelleryProductId)
        .maybeSingle();
      if (!prod) throw new HttpError(404, "Referenced jewellery product was not found.");
      const gs = (prod.gold_shops as unknown as Record<string, unknown>) ?? {};
      const ct = (gs.cities as Record<string, unknown>) ?? {};
      goldShopId = String(prod.shop_id);
      partnerId = String(gs.partner_id ?? "");
      districtId = districtId ?? ((gs.district_id as string | null) ?? null);
      cityId = cityId ?? ((gs.city_id as string | null) ?? null);
      localityId = localityId ?? ((gs.locality_id as string | null) ?? null);
      itemName = String(prod.name);
      shopName = String(gs.name ?? shopName);
      locationName = String(ct.name ?? "") || null;
    } else if (goldShopId) {
      const { data: shop } = await admin
        .from("gold_shops")
        .select("name, partner_id, district_id, city_id, locality_id, cities(name)")
        .eq("id", goldShopId)
        .maybeSingle();
      if (!shop) throw new HttpError(404, "Referenced gold shop was not found.");
      const ct = (shop.cities as unknown as Record<string, unknown>) ?? {};
      partnerId = String(shop.partner_id);
      districtId = districtId ?? ((shop.district_id as string | null) ?? null);
      cityId = cityId ?? ((shop.city_id as string | null) ?? null);
      localityId = localityId ?? ((shop.locality_id as string | null) ?? null);
      shopName = String(shop.name);
      itemName = shopName;
      locationName = String(ct.name ?? "") || null;
    } else if (params.propertyId) {
      const { data: prop } = await admin
        .from("properties")
        .select("title, partner_id, district_id, city_id, locality_id, cities(name)")
        .eq("id", params.propertyId)
        .maybeSingle();
      if (!prop) throw new HttpError(404, "Referenced property was not found.");
      const ct = (prop.cities as unknown as Record<string, unknown>) ?? {};
      partnerId = String(prop.partner_id);
      districtId = districtId ?? ((prop.district_id as string | null) ?? null);
      cityId = cityId ?? ((prop.city_id as string | null) ?? null);
      localityId = localityId ?? ((prop.locality_id as string | null) ?? null);
      itemName = String(prop.title);
      locationName = String(ct.name ?? "") || null;
    }

    const [{ data: rulesRaw }, { data: repsRaw }, { data: territoriesRaw }, { data: activeLeadCounts }] =
      await Promise.all([
        admin.from("assignment_rules").select("*").eq("is_active", true).order("priority"),
        admin
          .from("sales_representatives")
          .select("*")
          .eq("is_active", true)
          .eq("is_area_manager", false),
        admin.from("sales_territories").select("rep_id, district_id, city_id"),
        admin
          .from("leads")
          .select("assigned_rep_id, status")
          .not("assigned_rep_id", "is", null)
          .not("status", "in", "(TRANSACTION_COMPLETED,CANCELLED,NOT_INTERESTED)"),
      ]);

    const repCountMap = new Map<string, number>();
    for (const row of activeLeadCounts ?? []) {
      const rId = String(row.assigned_rep_id);
      repCountMap.set(rId, (repCountMap.get(rId) ?? 0) + 1);
    }

    const rules: AssignmentRuleConfig[] = (rulesRaw ?? []).map((r) => ({
      id: String(r.id),
      ruleName: String(r.rule_name),
      vertical: r.vertical,
      districtId: r.district_id,
      cityId: r.city_id,
      mode: r.mode,
      allowBusyFallback: Boolean(r.allow_busy_fallback),
      priority: Number(r.priority),
    }));

    const candidates: AssignmentCandidate[] = (repsRaw ?? []).map((rep) => ({
      repId: String(rep.id),
      userId: String(rep.user_id),
      supportedVertical: rep.supported_vertical,
      availabilityStatus: rep.availability_status,
      maxActiveLeads: Number(rep.max_active_leads),
      currentActiveLeads: repCountMap.get(String(rep.id)) ?? 0,
      lastAssignedAt: rep.last_assigned_at,
      territories: (territoriesRaw ?? [])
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

    const { error: leadErr } = await admin.from("leads").insert({
      id: leadId,
      lead_code: leadCode,
      customer_id: params.actor?.id ?? null,
      customer_name: params.customerName,
      customer_email: params.customerEmail,
      customer_phone: params.customerPhone,
      vertical: params.vertical,
      gold_shop_id: goldShopId,
      jewellery_product_id: params.jewelleryProductId ?? null,
      property_id: params.propertyId ?? null,
      partner_id: partnerId,
      assigned_rep_id: decision.assignedRepId,
      district_id: districtId,
      city_id: cityId,
      locality_id: localityId,
      lead_source: params.leadSource,
      status: initialStatus,
      priority: params.priority,
      customer_requirements: params.customerRequirements ?? null,
      budget_min_inr: params.budgetMinInr ?? null,
      budget_max_inr: params.budgetMaxInr ?? null,
    });
    if (leadErr) throw new HttpError(400, leadErr.message);

    await admin.from("lead_assignments").insert({
      lead_id: leadId,
      previous_rep_id: null,
      new_rep_id: decision.assignedRepId,
      assignment_mode: decision.mode,
      rule_id: decision.ruleId,
      assigned_by: params.actor?.id ?? null,
      reason: decision.reason,
    });

    await admin.from("lead_activities").insert({
      lead_id: leadId,
      actor_id: params.actor?.id ?? null,
      activity_type: "lead_created",
      summary: `Enquiry ${leadCode} submitted for ${
        params.vertical === "swarna" ? "Swarna Gold & Jewellery" : "Bhumi Real Estate"
      }`,
      customer_visible: true,
    });

    if (decision.assignedRepId) {
      await admin
        .from("sales_representatives")
        .update({ last_assigned_at: new Date().toISOString() })
        .eq("id", decision.assignedRepId);
      await admin.from("lead_activities").insert({
        lead_id: leadId,
        actor_id: params.actor?.id ?? null,
        activity_type: "rep_assigned",
        summary: "SwarnaBhumi representative assigned to coordinate your request",
        customer_visible: true,
      });
    }

    let visitId: string | null = null;
    if (params.preferredVisitDate) {
      const visitDateIso = new Date(params.preferredVisitDate).toISOString();
      if (params.vertical === "bhumi" && params.propertyId) {
        visitId = randomUUID();
        await admin.from("site_visits").insert({
          id: visitId,
          lead_id: leadId,
          property_id: params.propertyId,
          customer_id: params.actor?.id ?? null,
          rep_id: decision.assignedRepId,
          partner_id: partnerId,
          scheduled_at: visitDateIso,
          status: "requested",
        });
      } else if (params.vertical === "swarna" && goldShopId) {
        visitId = randomUUID();
        await admin.from("showroom_appointments").insert({
          id: visitId,
          lead_id: leadId,
          gold_shop_id: goldShopId,
          jewellery_product_id: params.jewelleryProductId ?? null,
          customer_id: params.actor?.id ?? null,
          rep_id: decision.assignedRepId,
          partner_id: partnerId,
          appointment_type: params.appointmentType ?? "showroom_visit",
          scheduled_at: visitDateIso,
          status: "requested",
        });
      }
      await admin.from("lead_activities").insert({
        lead_id: leadId,
        actor_id: params.actor?.id ?? null,
        activity_type: "visit_requested",
        summary: "Visit / showroom appointment requested",
        customer_visible: true,
      });
    }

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
    }

    await writeAuditLog({
      actorId: params.actor?.id ?? null,
      action: "lead_created",
      entityType: params.vertical === "swarna" ? "swarna_lead" : "bhumi_lead",
      entityId: leadId,
      details: {
        leadCode,
        vertical: params.vertical,
        assignedRepId: decision.assignedRepId,
      },
    });

    // Brevo transactional email notifications (fail-safe, concurrent & logged)
    await dispatchLeadNotifications({
      vertical: params.vertical,
      leadId,
      leadCode,
      customerName: params.customerName,
      customerEmail: params.customerEmail,
      customerPhone: params.customerPhone,
      itemName,
      shopName,
      locationName,
      requirements: params.customerRequirements,
      preferredVisitDate: params.preferredVisitDate,
      visitId,
    });

    return {
      id: leadId,
      leadCode,
      status: initialStatus,
      assignedRepId: decision.assignedRepId,
      assignmentReason: decision.reason,
    };
  }

  // Local-PG path
  const pg = await getLocalPg();

  if (params.jewelleryProductId) {
    const prod = await queryOne<{
      shop_id: string;
      partner_id: string;
      district_id: string | null;
      city_id: string;
      locality_id: string | null;
      name: string;
      shop_name: string;
      city_name: string;
    }>(
      `SELECT jp.shop_id, gs.partner_id, gs.district_id, gs.city_id, gs.locality_id, jp.name,
              gs.name AS shop_name, c.name AS city_name
       FROM public.jewellery_products jp
       JOIN public.gold_shops gs ON gs.id = jp.shop_id
       LEFT JOIN public.cities c ON c.id = gs.city_id
       WHERE jp.id = $1`,
      [params.jewelleryProductId]
    );
    if (!prod) throw new HttpError(404, "Referenced jewellery product was not found.");
    goldShopId = prod.shop_id;
    partnerId = prod.partner_id;
    districtId = districtId ?? prod.district_id;
    cityId = cityId ?? prod.city_id;
    localityId = localityId ?? prod.locality_id;
    itemName = prod.name;
    shopName = prod.shop_name;
    locationName = prod.city_name ?? null;
  } else if (goldShopId) {
    const shop = await queryOne<{
      partner_id: string;
      district_id: string | null;
      city_id: string;
      locality_id: string | null;
      name: string;
      city_name: string;
    }>(
      `SELECT gs.partner_id, gs.district_id, gs.city_id, gs.locality_id, gs.name, c.name AS city_name
       FROM public.gold_shops gs LEFT JOIN public.cities c ON c.id = gs.city_id WHERE gs.id = $1`,
      [goldShopId]
    );
    if (!shop) throw new HttpError(404, "Referenced gold shop was not found.");
    partnerId = shop.partner_id;
    districtId = districtId ?? shop.district_id;
    cityId = cityId ?? shop.city_id;
    localityId = localityId ?? shop.locality_id;
    shopName = shop.name;
    itemName = shop.name;
    locationName = shop.city_name ?? null;
  } else if (params.propertyId) {
    const prop = await queryOne<{
      partner_id: string;
      district_id: string;
      city_id: string;
      locality_id: string | null;
      title: string;
      city_name: string;
    }>(
      `SELECT p.partner_id, p.district_id, p.city_id, p.locality_id, p.title, c.name AS city_name
       FROM public.properties p LEFT JOIN public.cities c ON c.id = p.city_id WHERE p.id = $1`,
      [params.propertyId]
    );
    if (!prop) throw new HttpError(404, "Referenced property was not found.");
    partnerId = prop.partner_id;
    districtId = districtId ?? prop.district_id;
    cityId = cityId ?? prop.city_id;
    localityId = localityId ?? prop.locality_id;
    itemName = prop.title;
    locationName = prop.city_name ?? null;
  }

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
  let visitId: string | null = null;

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
        visitId = randomUUID();
        await pg.query(
          `INSERT INTO public.site_visits (id, lead_id, property_id, customer_id, rep_id, partner_id, scheduled_at, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'requested')`,
          [
            visitId,
            leadId,
            params.propertyId,
            params.actor?.id ?? null,
            decision.assignedRepId,
            partnerId,
            visitDateIso,
          ]
        );
      } else if (params.vertical === "swarna" && goldShopId) {
        visitId = randomUUID();
        await pg.query(
          `INSERT INTO public.showroom_appointments (id, lead_id, gold_shop_id, jewellery_product_id, customer_id, rep_id, partner_id, appointment_type, scheduled_at, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'requested')`,
          [
            visitId,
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
    entityType: params.vertical === "swarna" ? "swarna_lead" : "bhumi_lead",
    entityId: leadId,
    details: {
      leadCode,
      vertical: params.vertical,
      assignedRepId: decision.assignedRepId,
      assignmentMode: decision.mode,
    },
  });

  // Brevo transactional emails (fail-safe, concurrent & logged)
  await dispatchLeadNotifications({
    vertical: params.vertical,
    leadId,
    leadCode,
    customerName: params.customerName,
    customerEmail: params.customerEmail,
    customerPhone: params.customerPhone,
    itemName,
    shopName,
    locationName,
    requirements: params.customerRequirements,
    preferredVisitDate: params.preferredVisitDate,
    visitId,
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
  if (user.roles.includes("swarna_admin") && lead.vertical === "swarna") return;
  if (user.roles.includes("bhumi_admin") && lead.vertical === "bhumi") return;

  if (getBackendMode() === "supabase") {
    const admin = createSupabaseAdminClient();
    if (user.roles.includes("area_manager")) {
      const { data: rep } = await admin
        .from("sales_representatives")
        .select("id")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();
      if (rep) {
        const { data: territories } = await admin
          .from("sales_territories")
          .select("district_id, city_id")
          .eq("rep_id", rep.id);
        const inTerritory = (territories ?? []).some(
          (t) =>
            (lead.city_id && t.city_id === lead.city_id) ||
            (lead.district_id && t.district_id === lead.district_id)
        );
        if (inTerritory) return;
      }
    }
    if (user.roles.includes("sales_rep")) {
      const { data: rep } = await admin
        .from("sales_representatives")
        .select("id")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();
      if (rep && lead.assigned_rep_id === rep.id) return;
    }
    if (
      (user.roles.includes("gold_partner") || user.roles.includes("property_partner")) &&
      lead.partner_id
    ) {
      const { data: ownPartner } = await admin
        .from("partner_profiles")
        .select("id")
        .eq("id", lead.partner_id)
        .eq("owner_user_id", user.id)
        .maybeSingle();
      if (ownPartner) return;
      const { data: staffPartner } = await admin
        .from("partner_users")
        .select("partner_id")
        .eq("partner_id", lead.partner_id)
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();
      if (staffPartner) return;
    }
    if (lead.customer_id && lead.customer_id === user.id) return;
    throw new HttpError(403, "You are not authorized to access this lead.");
  }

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
