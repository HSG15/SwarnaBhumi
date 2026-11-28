import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { executeSql, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { commissionRuleSchema } from "@/lib/validators";

const settleSchema = z.object({
  commissionRecordId: z.string().uuid(),
  settlementReference: z.string().trim().min(3).max(120),
  amountInr: z.number().positive().optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function GET() {
  try {
    await requireRole(["admin"]);
    const rules = await queryRows(
      `SELECT cr.*, pp.business_name AS partner_name
       FROM public.commission_rules cr
       LEFT JOIN public.partner_profiles pp ON pp.id = cr.partner_id
       ORDER BY cr.priority ASC`
    );
    const records = await queryRows(
      `SELECT rec.*, pp.business_name AS partner_name, b.booking_code, b.vertical,
              rl.rule_name, cs.settlement_code
       FROM public.commission_records rec
       JOIN public.partner_profiles pp ON pp.id = rec.partner_id
       JOIN public.bookings b ON b.id = rec.booking_id
       LEFT JOIN public.commission_rules rl ON rl.id = rec.rule_id
       LEFT JOIN public.commission_settlements cs ON cs.id = rec.settlement_id
       ORDER BY rec.created_at DESC`
    );
    return jsonOk({ rules, records });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRole(["admin"]);
    const body = await req.json();
    const parsed = commissionRuleSchema.parse(body);

    const ruleId = randomUUID();
    await executeSql(
      `INSERT INTO public.commission_rules (id, rule_name, revenue_stream, vertical, partner_id, calculation_type, rate_pct, fixed_amount_inr, trigger_milestone, priority)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        ruleId,
        parsed.ruleName,
        parsed.revenueStream,
        parsed.vertical,
        parsed.partnerId ?? null,
        parsed.calculationType,
        parsed.ratePct,
        parsed.fixedAmountInr,
        parsed.triggerMilestone,
        parsed.priority,
      ]
    );

    await writeAuditLog({
      actorId: admin.id,
      action: "commission_rule_created",
      entityType: "commission_rule",
      entityId: ruleId,
      details: parsed,
    });
    return jsonOk({ ruleId }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireRole(["admin"]);
    const body = await req.json();
    const parsed = settleSchema.parse(body);

    const record = await queryOne<{
      id: string;
      partner_id: string;
      payable_amount_inr: string;
      received_amount_inr: string;
      status: string;
    }>(`SELECT * FROM public.commission_records WHERE id = $1`, [parsed.commissionRecordId]);

    if (!record) throw new HttpError(404, "Commission record not found.");
    const payable = Number(record.payable_amount_inr);
    const alreadyReceived = Number(record.received_amount_inr);
    const remaining = Math.max(0, payable - alreadyReceived);
    if (remaining <= 0) {
      throw new HttpError(400, "Commission record has already been settled or is not yet payable.");
    }

    const settleAmount = Math.min(remaining, parsed.amountInr ?? remaining);
    const newReceived = alreadyReceived + settleAmount;
    const nextStatus = newReceived >= payable ? "settled" : "partially_settled";

    const settlementId = randomUUID();
    const settlementCode = `SET-${randomUUID().slice(0, 6).toUpperCase()}`;

    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      await pg.query(
        `INSERT INTO public.commission_settlements (id, settlement_code, partner_id, total_amount_inr, settlement_reference, settled_by, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          settlementId,
          settlementCode,
          record.partner_id,
          settleAmount,
          parsed.settlementReference,
          admin.id,
          parsed.notes ?? null,
        ]
      );
      await pg.query(
        `UPDATE public.commission_records
         SET received_amount_inr = $1, status = $2, settlement_id = $3
         WHERE id = $4`,
        [newReceived, nextStatus, settlementId, record.id]
      );
      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    await writeAuditLog({
      actorId: admin.id,
      action: "commission_settled",
      entityType: "commission_record",
      entityId: record.id,
      details: {
        settlementId,
        settlementCode,
        settleAmount,
        settlementReference: parsed.settlementReference,
      },
    });

    return jsonOk({ settlementId, settlementCode, status: nextStatus });
  } catch (err) {
    return handleApiError(err);
  }
}
