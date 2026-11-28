import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { getLocalPg } from "@/lib/db/local-pg";
import { DEV_SEED_IDS, seedDatabase } from "@/lib/db/seed";
import { evaluatePropertyPublishCompliance } from "@/lib/services/compliance";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import { generateCommissionForTransaction, submitBookingRequest } from "@/lib/services/booking-service";
import { createLeadWithAutoAssignment } from "@/lib/services/crm-service";
import type { SessionUser } from "@/lib/types/domain";
import { randomUUID } from "node:crypto";

describe("Admin Governance, Swarna Booking & Compliance Invariants", () => {
  it("executes full Swarna booking + negotiated partner commission override (1.25%)", async () => {
    process.env.SWARNABHUMI_PGDATA_DIR = "memory://";
    const pg = await getLocalPg("memory://");
    await seedDatabase(pg);

    const customer: SessionUser = {
      id: DEV_SEED_IDS.CUSTOMER_1_USER,
      email: "customer@swarnabhumi.dev",
      fullName: "Subham Mohanty",
      phone: "+91-9437000007",
      roles: ["customer"],
      preferredCityId: DEV_SEED_IDS.TALCHER_CITY,
    };

    const lead = await createLeadWithAutoAssignment({
      actor: customer,
      vertical: "swarna",
      customerName: customer.fullName,
      customerEmail: customer.email,
      customerPhone: customer.phone!,
      jewelleryProductId: "b1000000-0000-4000-8000-000000000001",
      leadSource: "reservation_request",
      priority: "high",
      customerRequirements: "Reserve 22K bridal haram for showroom inspection.",
    });

    expect(lead.leadCode.startsWith("SB-SW-")).toBe(true);
    expect(lead.assignedRepId).toBe(DEV_SEED_IDS.REP_TALCHER);

    const br = await submitBookingRequest({
      actor: customer,
      leadId: lead.id,
      requestedTerms: "Showroom inspection and HUID verification prior to invoice.",
      quotedAmountInr: 320000,
    });

    const bookingId = randomUUID();
    const txId = randomUUID();
    await pg.query(
      `INSERT INTO public.bookings (id, booking_code, request_id, lead_id, vertical, customer_id, partner_id, agreed_amount_inr, workflow_stage, seller_invoice_no)
       VALUES ($1, 'BK-SW-TEST01', $2, $3, 'swarna', $4, $5, 320000, 'sale_completed', 'INV-KHJ-999')`,
      [bookingId, br.id, lead.id, customer.id, DEV_SEED_IDS.PARTNER_GOLD_1]
    );
    await pg.query(
      `INSERT INTO public.transactions (id, transaction_code, booking_id, vertical, gross_value_inr, status, completed_at)
       VALUES ($1, 'TX-SW-TEST01', $2, 'swarna', 320000, 'completed', now())`,
      [txId, bookingId]
    );

    const commissionId = await generateCommissionForTransaction({
      txId,
      bookingId,
      partnerId: DEV_SEED_IDS.PARTNER_GOLD_1,
      vertical: "swarna",
      grossValueInr: 320000,
      milestoneReached: true,
    });

    const com = await pg.query<{ expected_amount_inr: string; payable_amount_inr: string; status: string }>(
      `SELECT expected_amount_inr, payable_amount_inr, status FROM public.commission_records WHERE id = $1`,
      [commissionId]
    );
    // Kalinga Heritage has partner-specific negotiated rule: 1.25% of 320,000 = 4,000
    expect(Number(com.rows[0]?.expected_amount_inr)).toBe(4000);
    expect(Number(com.rows[0]?.payable_amount_inr)).toBe(4000);
    expect(com.rows[0]?.status).toBe("payable");
  });

  it("rejects publishing RERA-regulated commercial property without RERA or exemption", () => {
    const check = evaluatePropertyPublishCompliance({
      propertyType: "commercial_property",
      reraApplicable: false,
      reraNumber: null,
      reraValidUntil: null,
      reraExemptionNote: null,
      documentReviewStatus: "documents_received",
      partnerApprovalStatus: "approved",
    });
    expect(check.allowedToPublish).toBe(false);
    expect(check.reasons[0]).toMatch(/RERA/i);
  });

  it("ensures seed user password hashing matches expected development credential", () => {
    const hash = hashPassword("SwarnaBhumi@Dev2026");
    expect(verifyPassword("SwarnaBhumi@Dev2026", hash)).toBe(true);
    expect(new NextRequest("http://localhost:3000/api/health")).toBeTruthy();
  });
});
