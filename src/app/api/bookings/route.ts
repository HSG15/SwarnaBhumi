import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getBackendMode, queryOne, queryRows } from "@/lib/db/local-pg";
import { submitBookingRequest } from "@/lib/services/booking-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createBookingRequestSchema } from "@/lib/validators";

export async function GET() {
  try {
    const user = await requireAuth();
    const isSuperAdmin = user.roles.includes("admin");
    const isSwarnaAdmin = user.roles.includes("swarna_admin");
    const isBhumiAdmin = user.roles.includes("bhumi_admin");
    const isAreaManager = user.roles.includes("area_manager");
    const isSalesRep = user.roles.includes("sales_rep");
    const isPartner =
      user.roles.includes("gold_partner") || user.roles.includes("property_partner");

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const { data: rawReqs, error } = await sb
        .from("booking_requests")
        .select(
          `*,
           leads(lead_code, customer_name, customer_phone),
           partner_profiles(business_name),
           jewellery_products(name),
           properties(title),
           bookings(id, booking_code, agreed_amount_inr, workflow_stage, seller_invoice_no, agreement_ref, registration_ref, confirmed_at,
             transactions(id, transaction_code, status, gross_value_inr)
           )`
        )
        .order("created_at", { ascending: false });
      if (error) throw error;

      const bookingRequests = (rawReqs ?? []).map((br: Record<string, unknown>) => {
        const l = (br.leads as Record<string, unknown>) ?? {};
        const pp = (br.partner_profiles as Record<string, unknown>) ?? {};
        const jp = (br.jewellery_products as Record<string, unknown>) ?? {};
        const prop = (br.properties as Record<string, unknown>) ?? {};
        const bkArr = Array.isArray(br.bookings) ? br.bookings : br.bookings ? [br.bookings] : [];
        const bk = (bkArr[0] as Record<string, unknown>) ?? {};
        const txArr = Array.isArray(bk.transactions)
          ? bk.transactions
          : bk.transactions
          ? [bk.transactions]
          : [];
        const tx = (txArr[0] as Record<string, unknown>) ?? {};

        return {
          ...br,
          lead_code: l.lead_code ?? null,
          customer_name: l.customer_name ?? null,
          customer_phone: l.customer_phone ?? null,
          partner_name: pp.business_name ?? null,
          product_name: jp.name ?? null,
          property_title: prop.title ?? null,
          booking_id: bk.id ?? null,
          booking_code: bk.booking_code ?? null,
          agreed_amount_inr: bk.agreed_amount_inr ?? null,
          workflow_stage: bk.workflow_stage ?? null,
          seller_invoice_no: bk.seller_invoice_no ?? null,
          agreement_ref: bk.agreement_ref ?? null,
          registration_ref: bk.registration_ref ?? null,
          confirmed_at: bk.confirmed_at ?? null,
          transaction_id: tx.id ?? null,
          transaction_code: tx.transaction_code ?? null,
          transaction_status: tx.status ?? null,
          gross_value_inr: tx.gross_value_inr ?? null,
        };
      });

      const bookingIds = bookingRequests
        .map((r) => r.booking_id as string | null)
        .filter((x): x is string => Boolean(x));

      let paymentRecords: Record<string, unknown>[] = [];
      let bookingEvents: Record<string, unknown>[] = [];
      if (bookingIds.length > 0) {
        const [{ data: pr }, { data: be }] = await Promise.all([
          sb
            .from("payment_records")
            .select("*")
            .in("booking_id", bookingIds)
            .order("recorded_at", { ascending: false }),
          sb
            .from("booking_events")
            .select("*")
            .in("booking_id", bookingIds)
            .order("created_at", { ascending: false }),
        ]);
        paymentRecords = pr ?? [];
        bookingEvents = be ?? [];
      }

      return jsonOk({
        bookingRequests,
        paymentRecords,
        bookingEvents,
        realPaymentsEnabled: process.env.NEXT_PUBLIC_ENABLE_REAL_PAYMENTS === "true",
      });
    }

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!isSuperAdmin) {
      const orParts: string[] = [`br.customer_id = $1`];
      params.push(user.id);

      if (isSwarnaAdmin) {
        orParts.push(`br.vertical = 'swarna'`);
      }
      if (isBhumiAdmin) {
        orParts.push(`br.vertical = 'bhumi'`);
      }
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
