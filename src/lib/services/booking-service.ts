import { randomUUID } from "node:crypto";
import { HttpError } from "@/lib/api/http";
import { getBackendMode, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";
import {
  calculateCommissionAmount,
  resolveCommissionRule,
  type CommissionRuleInput,
} from "@/lib/services/commission-calculator";
import { sendBookingConfirmationEmail } from "@/lib/services/email";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { BusinessVertical, SessionUser } from "@/lib/types/domain";

function toIsoDate(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

export async function submitBookingRequest(params: {
  actor: SessionUser;
  leadId: string;
  requestedTerms: string;
  quotedAmountInr: number;
}) {
  const isSupabase = getBackendMode() === "supabase";
  let lead: {
    id: string;
    lead_code: string;
    vertical: BusinessVertical;
    customer_id: string | null;
    customer_email: string;
    customer_name: string;
    partner_id: string | null;
    assigned_rep_id: string | null;
    jewellery_product_id: string | null;
    property_id: string | null;
  } | null = null;

  if (isSupabase) {
    const admin = createSupabaseAdminClient();
    const { data } = await admin.from("leads").select("*").eq("id", params.leadId).maybeSingle();
    lead = data;
  } else {
    lead = await queryOne(`SELECT * FROM public.leads WHERE id = $1`, [params.leadId]);
  }

  if (!lead) throw new HttpError(404, "Lead not found.");
  if (!lead.partner_id) {
    throw new HttpError(400, "Lead must be linked to an approved partner before booking.");
  }

  const isOwner = lead.customer_id === params.actor.id;
  const isAdmin =
    params.actor.roles.includes("admin") ||
    (lead.vertical === "swarna" && params.actor.roles.includes("swarna_admin")) ||
    (lead.vertical === "bhumi" && params.actor.roles.includes("bhumi_admin"));
  let isAssignedRep = false;
  if (params.actor.roles.includes("sales_rep") || params.actor.roles.includes("area_manager")) {
    if (isSupabase) {
      const admin = createSupabaseAdminClient();
      const { data: rep } = await admin
        .from("sales_representatives")
        .select("id")
        .eq("user_id", params.actor.id)
        .maybeSingle();
      isAssignedRep = Boolean(rep && rep.id === lead.assigned_rep_id);
    } else {
      const rep = await queryOne<{ id: string }>(
        `SELECT id FROM public.sales_representatives WHERE user_id = $1`,
        [params.actor.id]
      );
      isAssignedRep = Boolean(rep && rep.id === lead.assigned_rep_id);
    }
  }
  if (!isOwner && !isAdmin && !isAssignedRep) {
    throw new HttpError(403, "Not authorized to initiate a booking request for this lead.");
  }

  const requestId = randomUUID();
  const requestCode = `BR-${lead.vertical === "swarna" ? "SW" : "BH"}-${randomUUID()
    .slice(0, 6)
    .toUpperCase()}`;

  let partnerOwnerUserId: string | null = null;
  let partnerName = "Verified Seller Partner";

  if (isSupabase) {
    const admin = createSupabaseAdminClient();
    const { error: insErr } = await admin.from("booking_requests").insert({
      id: requestId,
      request_code: requestCode,
      lead_id: lead.id,
      vertical: lead.vertical,
      customer_id: lead.customer_id,
      partner_id: lead.partner_id,
      jewellery_product_id: lead.jewellery_product_id,
      property_id: lead.property_id,
      requested_terms: params.requestedTerms,
      quoted_amount_inr: params.quotedAmountInr,
      status: "submitted",
    });
    if (insErr) throw new HttpError(400, insErr.message);

    await admin
      .from("leads")
      .update({ status: "BOOKING_INITIATED", last_activity_at: new Date().toISOString() })
      .eq("id", lead.id);
    await admin.from("lead_activities").insert({
      lead_id: lead.id,
      actor_id: params.actor.id,
      activity_type: "booking_initiated",
      summary: `Booking request ${requestCode} submitted (₹${params.quotedAmountInr.toLocaleString("en-IN")})`,
      customer_visible: true,
    });

    const { data: pp } = await admin
      .from("partner_profiles")
      .select("owner_user_id, business_name")
      .eq("id", lead.partner_id)
      .maybeSingle();
    if (pp) {
      partnerOwnerUserId = String(pp.owner_user_id);
      partnerName = String(pp.business_name);
    }
  } else {
    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      await pg.query(
        `INSERT INTO public.booking_requests (
           id, request_code, lead_id, vertical, customer_id, partner_id,
           jewellery_product_id, property_id, requested_terms, quoted_amount_inr, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'submitted')`,
        [
          requestId,
          requestCode,
          lead.id,
          lead.vertical,
          lead.customer_id,
          lead.partner_id,
          lead.jewellery_product_id,
          lead.property_id,
          params.requestedTerms,
          params.quotedAmountInr,
        ]
      );
      await pg.query(
        `UPDATE public.leads SET status = 'BOOKING_INITIATED', last_activity_at = now() WHERE id = $1`,
        [lead.id]
      );
      await pg.query(
        `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
         VALUES ($1, $2, 'booking_initiated', $3, true)`,
        [
          lead.id,
          params.actor.id,
          `Booking request ${requestCode} submitted (₹${params.quotedAmountInr.toLocaleString("en-IN")})`,
        ]
      );
      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    const partnerOwner = await queryOne<{ owner_user_id: string; business_name: string }>(
      `SELECT owner_user_id, business_name FROM public.partner_profiles WHERE id = $1`,
      [lead.partner_id]
    );
    if (partnerOwner) {
      partnerOwnerUserId = partnerOwner.owner_user_id;
      partnerName = partnerOwner.business_name;
    }
  }

  if (partnerOwnerUserId) {
    await createNotification({
      userId: partnerOwnerUserId,
      title: `Booking Request ${requestCode}`,
      body: `A booking request of ₹${params.quotedAmountInr.toLocaleString("en-IN")} awaits partner confirmation.`,
      category: "booking",
      linkUrl: "/dashboard/partner",
    });
  }

  await writeAuditLog({
    actorId: params.actor.id,
    action: "booking_request_submitted",
    entityType: "booking_request",
    entityId: requestId,
    details: { requestCode, leadId: lead.id, quotedAmountInr: params.quotedAmountInr },
  });

  if (lead.customer_email) {
    await sendBookingConfirmationEmail({
      to: lead.customer_email,
      customerName: lead.customer_name,
      requestCode,
      vertical: lead.vertical,
      amountInr: params.quotedAmountInr,
      partnerName,
      statusLabel: "Request Submitted",
      entityId: requestId,
    });
  }

  return { id: requestId, requestCode, status: "submitted" };
}

export async function generateCommissionForTransaction(params: {
  txId: string;
  bookingId: string;
  partnerId: string;
  vertical: BusinessVertical;
  grossValueInr: number;
  milestoneReached: boolean;
}) {
  if (getBackendMode() === "supabase") {
    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("commission_records")
      .select("id, expected_amount_inr, status")
      .eq("transaction_id", params.txId)
      .maybeSingle();

    if (existing) {
      if (params.milestoneReached) {
        await admin
          .from("commission_records")
          .update({
            payable_amount_inr: existing.expected_amount_inr,
            status: existing.status === "expected" ? "payable" : existing.status,
          })
          .eq("id", existing.id);
      }
      return existing.id as string;
    }

    const { data: rulesRaw } = await admin
      .from("commission_rules")
      .select("*")
      .eq("is_active", true);

    const rules: CommissionRuleInput[] = (rulesRaw ?? []).map((r) => ({
      id: String(r.id),
      ruleName: String(r.rule_name),
      revenueStream: String(r.revenue_stream),
      vertical: r.vertical,
      partnerId: r.partner_id,
      agreementId: r.agreement_id,
      calculationType: r.calculation_type,
      ratePct: Number(r.rate_pct),
      fixedAmountInr: Number(r.fixed_amount_inr),
      triggerMilestone: String(r.trigger_milestone),
      effectiveFrom: toIsoDate(r.effective_from) ?? "1970-01-01",
      effectiveUntil: toIsoDate(r.effective_until),
      priority: Number(r.priority),
      isActive: Boolean(r.is_active),
    }));

    const matchedRule = resolveCommissionRule({
      rules,
      vertical: params.vertical,
      partnerId: params.partnerId,
    });
    const computed = calculateCommissionAmount({
      grossTransactionInr: params.grossValueInr,
      rule: matchedRule,
      milestoneReached: params.milestoneReached,
    });
    if (!matchedRule || computed.expectedAmountInr <= 0) return null;

    const commissionId = randomUUID();
    const commissionCode = `COM-${randomUUID().slice(0, 6).toUpperCase()}`;
    await admin.from("commission_records").insert({
      id: commissionId,
      commission_code: commissionCode,
      transaction_id: params.txId,
      booking_id: params.bookingId,
      partner_id: params.partnerId,
      rule_id: computed.ruleId,
      agreement_ref: computed.agreementRef,
      gross_transaction_inr: params.grossValueInr,
      expected_amount_inr: computed.expectedAmountInr,
      payable_amount_inr: computed.payableAmountInr,
      status: params.milestoneReached ? "payable" : "expected",
    });
    return commissionId;
  }

  const existing = await queryOne<{ id: string }>(
    `SELECT id FROM public.commission_records WHERE transaction_id = $1`,
    [params.txId]
  );
  if (existing) {
    if (params.milestoneReached) {
      await getLocalPg().then((pg) =>
        pg.query(
          `UPDATE public.commission_records
           SET payable_amount_inr = expected_amount_inr,
               status = CASE WHEN status = 'expected' THEN 'payable' ELSE status END
           WHERE id = $1`,
          [existing.id]
        )
      );
    }
    return existing.id;
  }

  const rulesRaw = await queryRows<{
    id: string;
    rule_name: string;
    revenue_stream: string;
    vertical: "swarna" | "bhumi" | "all";
    partner_id: string | null;
    agreement_id: string | null;
    calculation_type: "percentage" | "fixed" | "hybrid";
    rate_pct: string;
    fixed_amount_inr: string;
    trigger_milestone: string;
    effective_from: string;
    effective_until: string | null;
    priority: number;
    is_active: boolean;
  }>(`SELECT * FROM public.commission_rules WHERE is_active = true`);

  const rules: CommissionRuleInput[] = rulesRaw.map((r) => ({
    id: r.id,
    ruleName: r.rule_name,
    revenueStream: r.revenue_stream,
    vertical: r.vertical,
    partnerId: r.partner_id,
    agreementId: r.agreement_id,
    calculationType: r.calculation_type,
    ratePct: Number(r.rate_pct),
    fixedAmountInr: Number(r.fixed_amount_inr),
    triggerMilestone: r.trigger_milestone,
    effectiveFrom: toIsoDate(r.effective_from) ?? "1970-01-01",
    effectiveUntil: toIsoDate(r.effective_until),
    priority: r.priority,
    isActive: r.is_active,
  }));

  const matchedRule = resolveCommissionRule({
    rules,
    vertical: params.vertical,
    partnerId: params.partnerId,
  });

  const computed = calculateCommissionAmount({
    grossTransactionInr: params.grossValueInr,
    rule: matchedRule,
    milestoneReached: params.milestoneReached,
  });

  if (!matchedRule || computed.expectedAmountInr <= 0) {
    return null;
  }

  const commissionId = randomUUID();
  const commissionCode = `COM-${randomUUID().slice(0, 6).toUpperCase()}`;
  const pg = await getLocalPg();
  await pg.query(
    `INSERT INTO public.commission_records (
       id, commission_code, transaction_id, booking_id, partner_id, rule_id,
       agreement_ref, gross_transaction_inr, expected_amount_inr, payable_amount_inr, status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      commissionId,
      commissionCode,
      params.txId,
      params.bookingId,
      params.partnerId,
      computed.ruleId,
      computed.agreementRef,
      params.grossValueInr,
      computed.expectedAmountInr,
      computed.payableAmountInr,
      params.milestoneReached ? "payable" : "expected",
    ]
  );

  return commissionId;
}
