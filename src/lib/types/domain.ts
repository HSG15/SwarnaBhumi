export type AppRole =
  | "customer"
  | "gold_partner"
  | "property_partner"
  | "sales_rep"
  | "area_manager"
  | "admin"
  | "swarna_admin"
  | "bhumi_admin";

export type BusinessVertical = "swarna" | "bhumi";

export type LeadStatus =
  | "NEW"
  | "CONTACTED"
  | "QUALIFIED"
  | "VISIT_SCHEDULED"
  | "VISIT_COMPLETED"
  | "NEGOTIATION"
  | "BOOKING_INITIATED"
  | "BOOKING_CONFIRMED"
  | "TRANSACTION_COMPLETED"
  | "CANCELLED"
  | "NOT_INTERESTED"
  | "FOLLOW_UP_REQUIRED";

export const ALL_LEAD_STATUSES: LeadStatus[] = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "VISIT_SCHEDULED",
  "VISIT_COMPLETED",
  "NEGOTIATION",
  "BOOKING_INITIATED",
  "BOOKING_CONFIRMED",
  "TRANSACTION_COMPLETED",
  "CANCELLED",
  "NOT_INTERESTED",
  "FOLLOW_UP_REQUIRED",
];

export type Purity = "18K" | "22K" | "24K";
export type MakingChargeType = "per_gram" | "percentage" | "flat";

export type PropertyType =
  | "residential_plot"
  | "commercial_plot"
  | "agricultural_land"
  | "independent_house"
  | "apartment"
  | "villa"
  | "commercial_property";

export type PartnerApprovalStatus =
  | "draft"
  | "pending_review"
  | "approved"
  | "rejected"
  | "suspended";

export type DocumentReviewStatus =
  | "not_submitted"
  | "documents_received"
  | "under_review"
  | "reviewed_with_notes"
  | "legally_verified";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  roles: AppRole[];
  preferredCityId: string | null;
}

export interface GoldRateSnapshot {
  purity: Purity;
  ratePerGramInr: number;
  sourceName: string;
  sourceNote: string | null;
  effectiveDate: string;
}

export interface GoldPriceBreakdown {
  purity: Purity;
  ratePerGramInr: number;
  netGoldWeightG: number;
  goldValueInr: number;
  wastagePct: number;
  wastageValueInr: number;
  makingChargeType: MakingChargeType;
  makingChargeValue: number;
  makingChargesInr: number;
  stoneChargesInr: number;
  subtotalInr: number;
  gstPct: number;
  gstInr: number;
  estimatedTotalInr: number;
}
