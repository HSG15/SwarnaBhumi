import { z } from "zod";
import { ALL_LEAD_STATUSES } from "@/lib/types/domain";

export const registerSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  phone: z.string().trim().min(10, "Valid 10+ digit phone is required").max(20).optional(),
  preferredCityId: z.string().uuid().optional().nullable(),
  acceptedTerms: z.boolean().refine((val) => val === true, {
    message: "You must agree to the Terms of Use and Privacy Policy.",
  }),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const createLeadSchema = z.object({
  vertical: z.enum(["swarna", "bhumi"]),
  customerName: z.string().trim().min(2).max(120),
  customerEmail: z.string().trim().email().max(160),
  customerPhone: z.string().trim().min(8).max(20),
  goldShopId: z.string().uuid().optional().nullable(),
  jewelleryProductId: z.string().uuid().optional().nullable(),
  propertyId: z.string().uuid().optional().nullable(),
  partnerId: z.string().uuid().optional().nullable(),
  districtId: z.string().uuid().optional().nullable(),
  cityId: z.string().uuid().optional().nullable(),
  localityId: z.string().uuid().optional().nullable(),
  leadSource: z
    .enum([
      "website_enquiry",
      "showroom_appointment",
      "reservation_request",
      "site_visit",
      "callback_request",
      "booking_interest",
      "manual_entry",
    ])
    .default("website_enquiry"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  customerRequirements: z.string().trim().max(2000).optional().nullable(),
  budgetMinInr: z.number().nonnegative().optional().nullable(),
  budgetMaxInr: z.number().nonnegative().optional().nullable(),
  preferredVisitDate: z.string().optional().nullable(),
  appointmentType: z.enum(["showroom_visit", "product_reservation"]).optional(),
});

export const updateLeadSchema = z.object({
  status: z.enum(ALL_LEAD_STATUSES as [string, ...string[]]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  nextFollowUpAt: z.string().datetime().optional().nullable(),
  noteText: z.string().trim().min(1).max(2000).optional(),
  callOutcome: z
    .enum([
      "connected",
      "no_answer",
      "callback_requested",
      "wrong_number",
      "qualified",
      "declined",
    ])
    .optional(),
  followUpNotes: z.string().trim().max(500).optional(),
});

export const assignLeadSchema = z.object({
  repId: z.string().uuid().nullable(),
  mode: z.enum(["manual", "reassignment", "override"]).default("manual"),
  reason: z.string().trim().min(3, "Assignment reason is required").max(500),
});

export const visitActionSchema = z.object({
  visitType: z.enum(["site_visit", "showroom_appointment"]),
  visitId: z.string().uuid().optional(),
  action: z.enum(["schedule", "confirm", "reschedule", "complete", "cancel"]),
  scheduledAt: z.string().optional(),
  meetingPoint: z.string().trim().max(300).optional(),
  appointmentType: z.enum(["showroom_visit", "product_reservation"]).optional(),
  interestLevel: z
    .enum(["ready_to_book", "interested", "needs_time", "price_mismatch", "not_suitable"])
    .optional(),
  customerFeedback: z.string().trim().max(1000).optional(),
  negotiationNotes: z.string().trim().max(1000).optional(),
});

export const partnerApplySchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  partnerType: z.enum(["gold_shop", "builder", "property_owner", "real_estate_agent"]),
  vertical: z.enum(["swarna", "bhumi", "both"]),
  stateId: z.string().uuid().optional().nullable(),
  districtId: z.string().uuid().optional().nullable(),
  cityId: z.string().uuid().optional().nullable(),
  localityId: z.string().uuid().optional().nullable(),
  address: z.string().trim().min(5).max(300),
  phone: z.string().trim().min(8).max(20),
  email: z.string().trim().email().optional().nullable(),
  gstNumber: z.string().trim().max(25).optional().nullable(),
  panNumber: z.string().trim().max(20).optional().nullable(),
  bisRegistrationNo: z.string().trim().max(60).optional().nullable(),
  reraRegistrationNo: z.string().trim().max(60).optional().nullable(),
  reraValidUntil: z.string().optional().nullable(),
  description: z.string().trim().max(1500).optional().nullable(),
});

export const createGoldShopSchema = z.object({
  name: z.string().trim().min(2).max(160),
  districtId: z.string().uuid().optional().nullable(),
  cityId: z.string().uuid(),
  localityId: z.string().uuid().optional().nullable(),
  address: z.string().trim().min(5).max(300),
  phone: z.string().trim().min(8).max(20),
  bisLicenseNo: z.string().trim().max(60).optional().nullable(),
  hallmarkCenterInfo: z.string().trim().max(200).optional().nullable(),
  baseMakingChargePct: z.number().min(0).max(100),
  description: z.string().trim().max(1500).optional().nullable(),
});

export const createJewelleryProductSchema = z.object({
  shopId: z.string().uuid(),
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(160),
  sku: z.string().trim().max(60).optional().nullable(),
  description: z.string().trim().max(1500).optional().nullable(),
  purity: z.enum(["18K", "22K", "24K"]),
  grossWeightG: z.number().positive(),
  netGoldWeightG: z.number().positive(),
  stoneWeightG: z.number().min(0).default(0),
  makingChargeType: z.enum(["per_gram", "percentage", "flat"]),
  makingChargeValue: z.number().min(0),
  wastagePct: z.number().min(0).max(50).default(0),
  stoneChargesInr: z.number().min(0).default(0),
  gstPct: z.number().min(0).max(28).default(3),
  huidCode: z.string().trim().max(40).optional().nullable(),
  stockStatus: z.enum(["in_stock", "made_to_order", "out_of_stock"]).default("in_stock"),
});

export const createPropertySchema = z.object({
  builderId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(5).max(180),
  propertyType: z.enum([
    "residential_plot",
    "commercial_plot",
    "agricultural_land",
    "independent_house",
    "apartment",
    "villa",
    "commercial_property",
  ]),
  description: z.string().trim().min(10).max(3000),
  stateId: z.string().uuid(),
  districtId: z.string().uuid(),
  cityId: z.string().uuid(),
  localityId: z.string().uuid().optional().nullable(),
  addressLine: z.string().trim().min(5).max(300),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  totalPriceInr: z.number().positive(),
  areaSqft: z.number().positive(),
  dimensions: z.string().trim().max(80).optional().nullable(),
  facing: z.string().trim().max(40).optional().nullable(),
  roadAccess: z.string().trim().max(120).optional().nullable(),
  waterAvailable: z.boolean().default(false),
  electricityAvailable: z.boolean().default(false),
  reraApplicable: z.boolean().default(false),
  reraNumber: z.string().trim().max(60).optional().nullable(),
  reraValidUntil: z.string().optional().nullable(),
  reraExemptionNote: z.string().trim().max(500).optional().nullable(),
  amenities: z.array(z.string().trim().min(1).max(60)).optional(),
});

export const createBookingRequestSchema = z.object({
  leadId: z.string().uuid(),
  requestedTerms: z.string().trim().min(5).max(1500),
  quotedAmountInr: z.number().positive(),
});

export const updateBookingWorkflowSchema = z.object({
  action: z.enum([
    "partner_confirm",
    "partner_reject",
    "advance_stage",
    "record_mock_payment",
    "complete_transaction",
  ]),
  workflowStage: z.string().trim().max(80).optional(),
  sellerInvoiceNo: z.string().trim().max(80).optional(),
  agreementRef: z.string().trim().max(80).optional(),
  registrationRef: z.string().trim().max(80).optional(),
  agreedAmountInr: z.number().positive().optional(),
  paymentAmountInr: z.number().positive().optional(),
  paymentMode: z
    .enum([
      "demo_mock_payment",
      "cash_at_showroom",
      "upi_at_showroom",
      "bank_transfer_seller",
      "cheque_seller",
    ])
    .optional(),
  referenceNo: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const goldRateUpdateSchema = z.object({
  rates: z
    .array(
      z.object({
        purity: z.enum(["18K", "22K", "24K"]),
        ratePerGramInr: z.number().positive().max(100000),
      })
    )
    .min(1),
  sourceName: z.string().trim().min(2).max(160),
  sourceNote: z.string().trim().max(400).optional().nullable(),
});

export const commissionRuleSchema = z.object({
  ruleName: z.string().trim().min(2).max(160),
  revenueStream: z.string().trim().min(2).max(80),
  vertical: z.enum(["swarna", "bhumi", "all"]),
  partnerId: z.string().uuid().optional().nullable(),
  calculationType: z.enum(["percentage", "fixed", "hybrid"]),
  ratePct: z.number().min(0).max(50),
  fixedAmountInr: z.number().min(0),
  triggerMilestone: z.string().trim().min(2).max(80).default("transaction_completed"),
  priority: z.number().int().min(1).max(1000).default(100),
});

// ---------------------------------------------------------------------------
// Customer Email OTP & Password Recovery Schemas (No manual OTPs — Supabase native)
// ---------------------------------------------------------------------------
export const sendOtpSchema = z.object({
  email: z.string().trim().email().max(160),
  mode: z.enum(["login", "signup"]).default("login"),
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(10).max(20).optional(),
  preferredCityId: z.string().uuid().optional().nullable(),
  password: z.string().min(8, "Password must be at least 8 characters").max(128).optional(),
});

export const verifyOtpSchema = z.object({
  email: z.string().trim().email().max(160),
  token: z
    .string()
    .trim()
    .regex(/^\d{6,10}$/, "Please enter the 8-digit verification code sent to your email"),
  type: z.enum(["email", "signup", "recovery"]).default("email"),
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(10).max(20).optional(),
  preferredCityId: z.string().uuid().optional().nullable(),
});

export const resendOtpSchema = z.object({
  email: z.string().trim().email().max(160),
  type: z.enum(["signup", "email"]).default("signup"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(160),
});

export const resetPasswordSchema = z.object({
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  email: z.string().trim().email().max(160).optional(),
  token: z
    .string()
    .trim()
    .regex(/^\d{6,10}$/, "Enter a valid 8-digit recovery code")
    .optional(),
});

// ---------------------------------------------------------------------------
// Vertical Admin (Swarna-Admin & Bhumi-Admin) Listing Management Schemas
// ---------------------------------------------------------------------------
export const swarnaAdminProductSchema = z.object({
  shopId: z.string().uuid().optional(),
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(160),
  sku: z.string().trim().max(60).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  purity: z.enum(["18K", "22K", "24K"]),
  grossWeightG: z.number().positive(),
  netGoldWeightG: z.number().positive(),
  stoneWeightG: z.number().min(0).default(0),
  makingChargeType: z.enum(["per_gram", "percentage", "flat"]),
  makingChargeValue: z.number().min(0),
  wastagePct: z.number().min(0).max(50).default(0),
  stoneChargesInr: z.number().min(0).default(0),
  gstPct: z.number().min(0).max(28).default(3),
  huidCode: z.string().trim().max(40).optional().nullable(),
  stockStatus: z.enum(["in_stock", "made_to_order", "out_of_stock"]).default("in_stock"),
  listingStatus: z.enum(["draft", "published", "archived"]).default("draft"),
  isFeatured: z.boolean().default(false),
  imageUrls: z.array(z.string().trim().min(1).max(1000)).max(10).default([]),
});

export const swarnaAdminProductPatchSchema = swarnaAdminProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const swarnaCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().nullable(),
  displayOrder: z.number().int().min(0).max(500).default(10),
});

export const swarnaSchemeSchema = z.object({
  shopId: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(160),
  durationMonths: z.number().int().min(3).max(60),
  minMonthlyInr: z.number().positive(),
  bonusBenefit: z.string().trim().min(4).max(300),
  termsSummary: z.string().trim().min(5).max(1000),
  isActive: z.boolean().default(true),
});

export const bhumiAdminPropertySchema = z.object({
  partnerId: z.string().uuid().optional(),
  builderId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(5).max(180),
  propertyType: z.enum([
    "residential_plot",
    "commercial_plot",
    "agricultural_land",
    "independent_house",
    "apartment",
    "villa",
    "commercial_property",
  ]),
  description: z.string().trim().min(10).max(3000),
  stateId: z.string().uuid(),
  districtId: z.string().uuid(),
  cityId: z.string().uuid(),
  localityId: z.string().uuid().optional().nullable(),
  addressLine: z.string().trim().min(5).max(300),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  totalPriceInr: z.number().positive(),
  areaSqft: z.number().positive(),
  dimensions: z.string().trim().max(80).optional().nullable(),
  facing: z.string().trim().max(40).optional().nullable(),
  roadAccess: z.string().trim().max(120).optional().nullable(),
  waterAvailable: z.boolean().default(false),
  electricityAvailable: z.boolean().default(false),
  availabilityStatus: z
    .enum(["available", "under_negotiation", "booked", "sold", "inactive"])
    .default("available"),
  listingStatus: z.enum(["draft", "published", "archived"]).default("draft"),
  documentReviewStatus: z
    .enum([
      "not_submitted",
      "documents_received",
      "under_review",
      "reviewed_with_notes",
      "legally_verified",
    ])
    .default("documents_received"),
  reraApplicable: z.boolean().default(false),
  reraNumber: z.string().trim().max(60).optional().nullable(),
  reraValidUntil: z.string().optional().nullable(),
  reraExemptionNote: z.string().trim().max(500).optional().nullable(),
  verificationLimitations: z.string().trim().max(1000).optional(),
  isFeatured: z.boolean().default(false),
  imageUrls: z.array(z.string().trim().min(1).max(1000)).max(12).default([]),
  amenities: z.array(z.string().trim().min(1).max(60)).optional(),
});

export const bhumiAdminPropertyPatchSchema = bhumiAdminPropertySchema.partial().extend({
  isActive: z.boolean().optional(),
});
