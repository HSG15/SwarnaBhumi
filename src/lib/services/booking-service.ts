import { randomUUID } from "node:crypto";
import { HttpError } from "@/lib/api/http";
import { getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";
import {
  calculateCommissionAmount,
  resolveCommissionRule,
  type CommissionRuleInput,
} from "@/lib/services/commission-calculator";
import type { BusinessVertical, SessionUser } from "@/lib/types/domain";

export async function submitBookingRequest(params: {
  actor: SessionUser;
  leadId: string;
  requestedTerms: string;
  quotedAmountInr: number;
}) {
  const lead = await queryOne<{
    id: string;
    lead_code: string;
    vertical: BusinessVertical;
    customer_id: string | null;
    partner_id: string | null;
    assigned_rep_id: string | null;
    jewellery_product_id: string | null;
    property_id: string | null;
  }>(`SELECT * FROM public.leads WHERE id = $1`, [params.leadId]);

  if (!lead) throw new HttpError(404, "Lead not found.");
  if (!lead.partner_id) {
    throw new HttpError(400, "Lead must be linked to an approved partner before booking.");
  }

  // Only lead customer, assigned rep, or admin can initiate booking request
  const isOwner = lead.customer_id === params.actor.id;
  const isAdmin = params.actor.roles.includes("admin");
  let isAssignedRep = false;
  if (params.actor.roles.includes("sales_rep") || params.actor.roles.includes("area_manager")) {
    const rep = await queryOne<{ id: string }>(
      `SELECT id FROM public.sales_representatives WHERE user_id = $1`,
      [params.actor.id]
    );
    isAssignedRep = Boolean(rep && rep.id === lead.assigned_rep_id);
  }
  if (!isOwner && !isAdmin && !isAssignedRep) {
    throw new HttpError(403, "Not authorized to initiate a booking request for this lead.");
  }

  const requestId = randomUUID();
  const requestCode = `BR-${lead.vertical === "swarna" ? "SW" : "BH"}-${randomUUID()
    .slice(0, 6)
    .toUpperCase()}`;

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
      [lead.id, params.actor.id, `Booking request ${requestCode} submitted (₹${params.quotedAmountInr.toLocaleString("en-IN")})`]
    );
    await pg.exec("COMMIT");
  } catch (err) {
    await pg.exec("ROLLBACK");
    throw err;
  }

  const partnerOwner = await queryOne<{ owner_user_id: string }>(
    `SELECT owner_user_id FROM public.partner_profiles WHERE id = $1`,
    [lead.partner_id]
  );
  if (partnerOwner) {
    await createNotification({
      userId: partnerOwner.owner_user_id,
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

function toIsoDate(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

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
