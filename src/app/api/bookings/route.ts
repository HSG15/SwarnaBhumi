import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { queryOne, queryRows } from "@/lib/db/local-pg";
import { submitBookingRequest } from "@/lib/services/booking-service";
import { createBookingRequestSchema } from "@/lib/validators";

export async function GET() {
  try {
    const user = await requireAuth();
    const isAdmin = user.roles.includes("admin");
    const isAreaManager = user.roles.includes("area_manager");
    const isSalesRep = user.roles.includes("sales_rep");
    const isPartner =
      user.roles.includes("gold_partner") || user.roles.includes("property_partner");

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!isAdmin) {
      const orParts: string[] = [`br.customer_id = $1`];
      params.push(user.id);

      if (isPartner) {
        orParts.push(
          `br.partner_id IN (
             SELECT id FROM public.partner_profiles WHERE owner_user_id = $1
             UNION
             SELECT partner_id FROM public.partner_users WHERE user_id = $1 AND is_active = true
           )`
        );
      }
      if (isSalesRep || isAreaManager) {
        const rep = await queryOne<{ id: string }>(
          `SELECT id FROM public.sales_representatives WHERE user_id = $1`,
          [user.id]
        );
        if (rep) {
          params.push(rep.id);
          orParts.push(`l.assigned_rep_id = $${params.length}`);
        }
      }
      conditions.push(`(${orParts.join(" OR ")})`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const bookingRequests = await queryRows(
      `SELECT br.*, l.lead_code, l.customer_name, l.customer_phone,
              pp.business_name AS partner_name,
              jp.name AS product_name, p.title AS property_title,
              b.id AS booking_id, b.booking_code, b.agreed_amount_inr, b.workflow_stage,
              b.seller_invoice_no, b.agreement_ref, b.registration_ref, b.confirmed_at,
              t.id AS transaction_id, t.transaction_code, t.status AS transaction_status, t.gross_value_inr
       FROM public.booking_requests br
       JOIN public.leads l ON l.id = br.lead_id
       JOIN public.partner_profiles pp ON pp.id = br.partner_id
       LEFT JOIN public.jewellery_products jp ON jp.id = br.jewellery_product_id
       LEFT JOIN public.properties p ON p.id = br.property_id
       LEFT JOIN public.bookings b ON b.request_id = br.id
       LEFT JOIN public.transactions t ON t.booking_id = b.id
       ${whereSql}
       ORDER BY br.created_at DESC`,
      params
    );

    const bookingIds = bookingRequests
      .map((r) => r.booking_id as string | null)
      .filter((x): x is string => Boolean(x));

    let paymentRecords: Record<string, unknown>[] = [];
    let bookingEvents: Record<string, unknown>[] = [];
    if (bookingIds.length > 0) {
      paymentRecords = await queryRows(
        `SELECT * FROM public.payment_records WHERE booking_id = ANY($1::uuid[]) ORDER BY recorded_at DESC`,
        [bookingIds]
      );
      bookingEvents = await queryRows(
        `SELECT * FROM public.booking_events WHERE booking_id = ANY($1::uuid[]) ORDER BY created_at DESC`,
        [bookingIds]
      );
    }

    return jsonOk({
      bookingRequests,
      paymentRecords,
      bookingEvents,
      realPaymentsEnabled: process.env.NEXT_PUBLIC_ENABLE_REAL_PAYMENTS === "true",
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = createBookingRequestSchema.parse(body);

    const created = await submitBookingRequest({
      actor: user,
      leadId: parsed.leadId,
      requestedTerms: parsed.requestedTerms,
      quotedAmountInr: parsed.quotedAmountInr,
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
