import type { GoldPriceBreakdown, MakingChargeType, Purity } from "@/lib/types/domain";

export interface GoldPriceInput {
  purity: Purity;
  ratePerGramInr: number;
  netGoldWeightG: number;
  makingChargeType: MakingChargeType;
  makingChargeValue: number;
  wastagePct: number;
  stoneChargesInr: number;
  gstPct: number;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes transparent indicative gold jewellery price breakdown.
 * Distinct from final showroom GST invoice issued by the jeweller.
 */
export function calculateGoldPriceBreakdown(input: GoldPriceInput): GoldPriceBreakdown {
  const rate = Math.max(0, Number(input.ratePerGramInr));
  const netWeight = Math.max(0, Number(input.netGoldWeightG));
  const goldValueInr = roundCurrency(netWeight * rate);
  const wastagePct = Math.max(0, Number(input.wastagePct));
  const wastageValueInr = roundCurrency(goldValueInr * (wastagePct / 100));

  let makingChargesInr = 0;
  const mcVal = Math.max(0, Number(input.makingChargeValue));
  if (input.makingChargeType === "per_gram") {
    makingChargesInr = roundCurrency(netWeight * mcVal);
  } else if (input.makingChargeType === "percentage") {
    makingChargesInr = roundCurrency(goldValueInr * (mcVal / 100));
  } else {
    makingChargesInr = roundCurrency(mcVal);
  }

  const stoneChargesInr = roundCurrency(Math.max(0, Number(input.stoneChargesInr)));
  const subtotalInr = roundCurrency(
    goldValueInr + wastageValueInr + makingChargesInr + stoneChargesInr
  );
  const gstPct = Math.max(0, Number(input.gstPct));
  const gstInr = roundCurrency(subtotalInr * (gstPct / 100));
  const estimatedTotalInr = roundCurrency(subtotalInr + gstInr);

  return {
    purity: input.purity,
    ratePerGramInr: rate,
    netGoldWeightG: netWeight,
    goldValueInr,
    wastagePct,
    wastageValueInr,
    makingChargeType: input.makingChargeType,
    makingChargeValue: mcVal,
    makingChargesInr,
    stoneChargesInr,
    subtotalInr,
    gstPct,
    gstInr,
    estimatedTotalInr,
  };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatInrExact(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
