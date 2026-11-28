import { describe, expect, it } from "vitest";
import { getLocalPg } from "@/lib/db/local-pg";
import { DEV_SEED_IDS, seedDatabase } from "@/lib/db/seed";
import { createLeadWithAutoAssignment } from "@/lib/services/crm-service";
import { generateCommissionForTransaction, submitBookingRequest } from "@/lib/services/booking-service";
import type { SessionUser } from "@/lib/types/domain";
import { randomUUID } from "node:crypto";

describe("Brokerage End-to-End Domain Integration", () => {
  it("executes Lead Creation -> Auto Assignment -> Booking Request -> Confirmation -> Commission Calculation", async () => {
    process.env.SWARNABHUMI_PGDATA_DIR = "memory://";
    const pg = await getLocalPg("memory://");
    await seedDatabase(pg);

    const customerUser: SessionUser = {
      id: DEV_SEED_IDS.CUSTOMER_1_USER,
      email: "customer@swarnabhumi.dev",
      fullName: "Subham Mohanty",
      phone: "+91-9437000007",
      roles: ["customer"],
      preferredCityId: DEV_SEED_IDS.TALCHER_CITY,
    };

    // 1. Customer submits Bhumi enquiry -> Auto-assigned to Talcher rep
    const leadRes = await createLeadWithAutoAssignment({
      actor: customerUser,
      vertical: "bhumi",
      customerName: customerUser.fullName,
      customerEmail: customerUser.email,
      customerPhone: customerUser.phone!,
      propertyId: "c1000000-0000-4000-8000-000000000001",
      leadSource: "site_visit",
      priority: "high",
      customerRequirements: "Need site visit this weekend",
      preferredVisitDate: "2026-12-05T10:00:00Z",
    });

    expect(leadRes.leadCode.startsWith("SB-BH-")).toBe(true);
    expect(leadRes.assignedRepId).toBe(DEV_SEED_IDS.REP_TALCHER);
    expect(leadRes.status).toBe("VISIT_SCHEDULED");

    // 2. Submit booking request
    const reqRes = await submitBookingRequest({
      actor: customerUser,
      leadId: leadRes.id,
      requestedTerms: "Agreed ₹26,00,000 subject to final advocate title report.",
      quotedAmountInr: 2600000,
    });
    expect(reqRes.requestCode.startsWith("BR-BH-")).toBe(true);

    // 3. Simulate partner confirmation + transaction completion + commission generation
    const bookingId = randomUUID();
    const txId = randomUUID();
    await pg.query(
      `INSERT INTO public.bookings (id, booking_code, request_id, lead_id, vertical, customer_id, partner_id, agreed_amount_inr, workflow_stage)
       VALUES ($1, 'BK-BH-TEST01', $2, $3, 'bhumi', $4, $5, 2600000, 'transaction_completed')`,
      [bookingId, reqRes.id, leadRes.id, customerUser.id, DEV_SEED_IDS.PARTNER_BHUMI_1]
    );
    await pg.query(
      `INSERT INTO public.transactions (id, transaction_code, booking_id, vertical, gross_value_inr, status, completed_at)
       VALUES ($1, 'TX-TEST01', $2, 'bhumi', 2600000, 'completed', now())`,
      [txId, bookingId]
    );

    const commissionId = await generateCommissionForTransaction({
      txId,
      bookingId,
      partnerId: DEV_SEED_IDS.PARTNER_BHUMI_1,
      vertical: "bhumi",
      grossValueInr: 2600000,
      milestoneReached: true,
    });

    expect(commissionId).toBeTruthy();
    const comRow = await pg.query<{
      expected_amount_inr: string;
      payable_amount_inr: string;
      status: string;
    }>(`SELECT expected_amount_inr, payable_amount_inr, status FROM public.commission_records WHERE id = $1`, [
      commissionId,
    ]);
    // 2.0% of 26,00,000 = 52,000
    expect(Number(comRow.rows[0]?.expected_amount_inr)).toBe(52000);
    expect(Number(comRow.rows[0]?.payable_amount_inr)).toBe(52000);
    expect(comRow.rows[0]?.status).toBe("payable");
  });
});
