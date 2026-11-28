import type { BusinessVertical } from "@/lib/types/domain";

export interface CommissionRuleInput {
  id: string;
  ruleName: string;
  revenueStream: string;
  vertical: "swarna" | "bhumi" | "all";
  partnerId: string | null;
  agreementId: string | null;
  calculationType: "percentage" | "fixed" | "hybrid";
  ratePct: number;
  fixedAmountInr: number;
  triggerMilestone: string;
  effectiveFrom: string;
  effectiveUntil: string | null;
  priority: number;
  isActive: boolean;
}

export interface CommissionComputationResult {
  ruleId: string | null;
  ruleName: string;
  agreementRef: string | null;
  expectedAmountInr: number;
  payableAmountInr: number;
}

function roundCurrency(v: number): number {
  return Math.round(v * 100) / 100;
}

export function resolveCommissionRule(params: {
  rules: CommissionRuleInput[];
  vertical: BusinessVertical;
  partnerId: string;
  revenueStream?: string;
  asOfDate?: Date;
}): CommissionRuleInput | null {
  const now = params.asOfDate ?? new Date();
  const isoDay = now.toISOString().slice(0, 10);
  const stream = params.revenueStream ?? (params.vertical === "swarna"
    ? "swarna_transaction_referral"
    : "bhumi_transaction_brokerage");

  const candidates = params.rules.filter((r) => {
    if (!r.isActive) return false;
    if (r.vertical !== "all" && r.vertical !== params.vertical) return false;
    if (r.revenueStream !== stream) return false;
    if (r.partnerId && r.partnerId !== params.partnerId) return false;
    if (r.effectiveFrom > isoDay) return false;
    if (r.effectiveUntil && r.effectiveUntil < isoDay) return false;
    return true;
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    // Partner-specific rules always take precedence over generic rules
    const aPartnerSpec = a.partnerId === params.partnerId ? 1 : 0;
    const bPartnerSpec = b.partnerId === params.partnerId ? 1 : 0;
    if (bPartnerSpec !== aPartnerSpec) return bPartnerSpec - aPartnerSpec;
    return a.priority - b.priority;
  });

  return candidates[0] ?? null;
}

export function calculateCommissionAmount(params: {
  grossTransactionInr: number;
  rule: CommissionRuleInput | null;
  milestoneReached: boolean;
}): CommissionComputationResult {
  if (!params.rule) {
    return {
      ruleId: null,
      ruleName: "No matching active rule",
      agreementRef: null,
      expectedAmountInr: 0,
      payableAmountInr: 0,
    };
  }

  const gross = Math.max(0, params.grossTransactionInr);
  let computed = 0;

  if (params.rule.calculationType === "percentage") {
    computed = roundCurrency(gross * (params.rule.ratePct / 100));
  } else if (params.rule.calculationType === "fixed") {
    computed = roundCurrency(params.rule.fixedAmountInr);
  } else {
    computed = roundCurrency(
      params.rule.fixedAmountInr + gross * (params.rule.ratePct / 100)
    );
  }

  return {
    ruleId: params.rule.id,
    ruleName: params.rule.ruleName,
    agreementRef: params.rule.agreementId,
    expectedAmountInr: computed,
    payableAmountInr: params.milestoneReached ? computed : 0,
  };
}
