import { describe, expect, it } from "vitest";
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from "@/lib/auth/crypto";
import { calculateCommissionAmount, resolveCommissionRule, type CommissionRuleInput } from "@/lib/services/commission-calculator";
import { evaluatePropertyPublishCompliance } from "@/lib/services/compliance";
import { calculateGoldPriceBreakdown } from "@/lib/services/gold-calculator";
import { selectBestRepresentative, type AssignmentCandidate, type AssignmentRuleConfig } from "@/lib/services/lead-assignment";

describe("Gold Price Calculator (Swarna)", () => {
  it("calculates percentage making charges, wastage, and 3% GST accurately", () => {
    const res = calculateGoldPriceBreakdown({
      purity: "22K",
      ratePerGramInr: 7000,
      netGoldWeightG: 10,
      makingChargeType: "percentage",
      makingChargeValue: 10,
      wastagePct: 2,
      stoneChargesInr: 1000,
      gstPct: 3,
    });
    // gold = 70,000; wastage = 1,400; making = 7,000; stone = 1,000 => subtotal = 79,400
    // gst = 3% of 79,400 = 2,382 => total = 81,782
    expect(res.goldValueInr).toBe(70000);
    expect(res.wastageValueInr).toBe(1400);
    expect(res.makingChargesInr).toBe(7000);
    expect(res.subtotalInr).toBe(79400);
    expect(res.gstInr).toBe(2382);
    expect(res.estimatedTotalInr).toBe(81782);
  });

  it("supports per-gram and flat making charges", () => {
    const perGram = calculateGoldPriceBreakdown({
      purity: "22K",
      ratePerGramInr: 7000,
      netGoldWeightG: 20,
      makingChargeType: "per_gram",
      makingChargeValue: 500,
      wastagePct: 0,
      stoneChargesInr: 0,
      gstPct: 3,
    });
    expect(perGram.makingChargesInr).toBe(10000);
    expect(perGram.estimatedTotalInr).toBe(154500);

    const flat = calculateGoldPriceBreakdown({
      purity: "24K",
      ratePerGramInr: 7800,
      netGoldWeightG: 10,
      makingChargeType: "flat",
      makingChargeValue: 1200,
      wastagePct: 0,
      stoneChargesInr: 0,
      gstPct: 3,
    });
    expect(flat.makingChargesInr).toBe(1200);
    expect(flat.estimatedTotalInr).toBe(81576);
  });
});

describe("Lead Assignment Engine", () => {
  const candidates: AssignmentCandidate[] = [
    {
      repId: "rep-talcher",
      userId: "u-1",
      supportedVertical: "both",
      availabilityStatus: "available",
      maxActiveLeads: 10,
      currentActiveLeads: 2,
      lastAssignedAt: "2026-01-01T00:00:00Z",
      territories: [{ districtId: "angul", cityId: "talcher" }],
    },
    {
      repId: "rep-angul",
      userId: "u-2",
      supportedVertical: "bhumi",
      availabilityStatus: "available",
      maxActiveLeads: 10,
      currentActiveLeads: 1,
      lastAssignedAt: "2026-01-02T00:00:00Z",
      territories: [{ districtId: "angul", cityId: "angul" }],
    },
    {
      repId: "rep-bbsr-full",
      userId: "u-3",
      supportedVertical: "both",
      availabilityStatus: "available",
      maxActiveLeads: 5,
      currentActiveLeads: 5,
      lastAssignedAt: null,
      territories: [{ districtId: "khordha", cityId: "bbsr" }],
    },
  ];

  const rules: AssignmentRuleConfig[] = [
    {
      id: "rule-1",
      ruleName: "Angul Pilot Auto",
      vertical: "both",
      districtId: "angul",
      cityId: null,
      mode: "auto_balanced",
      allowBusyFallback: false,
      priority: 10,
    },
  ];

  it("prioritizes exact city match over district-only match", () => {
    const decision = selectBestRepresentative({
      vertical: "bhumi",
      districtId: "angul",
      cityId: "talcher",
      rules,
      candidates,
    });
    expect(decision.mode).toBe("auto");
    expect(decision.assignedRepId).toBe("rep-talcher");
  });

  it("returns unassigned fallback when eligible reps are at capacity", () => {
    const decision = selectBestRepresentative({
      vertical: "swarna",
      districtId: "khordha",
      cityId: "bbsr",
      rules: [],
      candidates,
    });
    expect(decision.mode).toBe("unassigned_fallback");
    expect(decision.assignedRepId).toBeNull();
  });
});

describe("Commission Resolution & Calculation", () => {
  const rules: CommissionRuleInput[] = [
    {
      id: "r-default",
      ruleName: "Default Swarna 1%",
      revenueStream: "swarna_transaction_referral",
      vertical: "swarna",
      partnerId: null,
      agreementId: null,
      calculationType: "percentage",
      ratePct: 1,
      fixedAmountInr: 0,
      triggerMilestone: "transaction_completed",
      effectiveFrom: "2026-01-01",
      effectiveUntil: null,
      priority: 100,
      isActive: true,
    },
    {
      id: "r-partner",
      ruleName: "Partner Override 1.5%",
      revenueStream: "swarna_transaction_referral",
      vertical: "swarna",
      partnerId: "partner-1",
      agreementId: "agr-1",
      calculationType: "hybrid",
      ratePct: 1.5,
      fixedAmountInr: 500,
      triggerMilestone: "transaction_completed",
      effectiveFrom: "2026-01-01",
      effectiveUntil: null,
      priority: 50,
      isActive: true,
    },
  ];

  it("prefers partner-specific rules over global defaults and computes hybrid amounts", () => {
    const rule = resolveCommissionRule({
      rules,
      vertical: "swarna",
      partnerId: "partner-1",
      asOfDate: new Date("2026-06-01"),
    });
    expect(rule?.id).toBe("r-partner");

    const expectedOnly = calculateCommissionAmount({
      grossTransactionInr: 200000,
      rule,
      milestoneReached: false,
    });
    expect(expectedOnly.expectedAmountInr).toBe(3500);
    expect(expectedOnly.payableAmountInr).toBe(0);

    const payable = calculateCommissionAmount({
      grossTransactionInr: 200000,
      rule,
      milestoneReached: true,
    });
    expect(payable.payableAmountInr).toBe(3500);
  });
});

describe("Bhumi RERA & Document Compliance Gate", () => {
  it("blocks publishing RERA-regulated apartments missing RERA registration", () => {
    const res = evaluatePropertyPublishCompliance({
      propertyType: "apartment",
      reraApplicable: true,
      reraNumber: null,
      reraValidUntil: null,
      reraExemptionNote: null,
      documentReviewStatus: "documents_received",
      partnerApprovalStatus: "approved",
    });
    expect(res.allowedToPublish).toBe(false);
    expect(res.reasons.length).toBeGreaterThan(0);
  });

  it("allows publishing when partner is approved, RERA is valid, and docs are submitted", () => {
    const res = evaluatePropertyPublishCompliance(
      {
        propertyType: "apartment",
        reraApplicable: true,
        reraNumber: "RP/19/2025/01142",
        reraValidUntil: "2029-06-30",
        reraExemptionNote: null,
        documentReviewStatus: "reviewed_with_notes",
        partnerApprovalStatus: "approved",
      },
      new Date("2026-11-28")
    );
    expect(res.allowedToPublish).toBe(true);
    expect(res.reasons).toEqual([]);
  });
});

describe("Auth Crypto Helpers", () => {
  it("hashes passwords with scrypt and verifies signed session tokens", () => {
    const hash = hashPassword("SwarnaBhumi@2026");
    expect(verifyPassword("SwarnaBhumi@2026", hash)).toBe(true);
    expect(verifyPassword("wrong-password", hash)).toBe(false);

    const token = signSessionToken("user-uuid-1", "test@swarnabhumi.dev");
    const parsed = verifySessionToken(token);
    expect(parsed?.userId).toBe("user-uuid-1");
    expect(verifySessionToken(`${token}tampered`)).toBeNull();
  });
});
