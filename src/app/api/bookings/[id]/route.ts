import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { getBackendMode, getLocalPg, queryOne } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";
import { generateCommissionForTransaction } from "@/lib/services/booking-service";
import { sendBookingConfirmationEmail } from "@/lib/services/email";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { BusinessVertical } from "@/lib/types/domain";
import { updateBookingWorkflowSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole([
      "gold_partner",
      "property_partner",
      "admin",
      "swarna_admin",
      "bhumi_admin",
      "sales_rep",
    ]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateBookingWorkflowSchema.parse(body);

    const isSupabase = getBackendMode() === "supabase";

    let requestRow: {
      id: string;
      request_code: string;
      lead_id: string;
      vertical: BusinessVertical;
      customer_id: string | null;
      partner_id: string;
      quoted_amount_inr: string;
      status: string;
      customer_email?: string;
      customer_name?: string;
      partner_name?: string;
    } | null = null;

    if (isSupabase) {
      const admin = createSupabaseAdminClient();
      const { data: byReq } = await admin
        .from("booking_requests")
        .select("*, leads(customer_email, customer_name), partner_profiles(business_name)")
        .eq("id", id)
        .maybeSingle();

      let raw = byReq;
      if (!raw) {
        const { data: byBooking } = await admin
          .from("bookings")
          .select("request_id")
          .eq("id", id)
          .maybeSingle();
        if (byBooking?.request_id) {
          const { data: fetched } = await admin
            .from("booking_requests")
            .select("*, leads(customer_email, customer_name), partner_profiles(business_name)")
            .eq("id", byBooking.request_id)
            .maybeSingle();
          raw = fetched;
        }
      }
      if (raw) {
        requestRow = {
          ...raw,
          customer_email: ((raw.leads as Record<string, unknown>) ?? {}).customer_email as string,
          customer_name: ((raw.leads as Record<string, unknown>) ?? {}).customer_name as string,
          partner_name: ((raw.partner_profiles as Record<string, unknown>) ?? {}).business_name as string,
        };
      }
    } else {
      requestRow = await queryOne(
        `SELECT br.*, l.customer_email, l.customer_name, pp.business_name AS partner_name
         FROM public.booking_requests br
         JOIN public.leads l ON l.id = br.lead_id
         JOIN public.partner_profiles pp ON pp.id = br.partner_id
         LEFT JOIN public.bookings b ON b.request_id = br.id
         WHERE br.id = $1 OR b.id = $1`,
        [id]
      );
    }

    if (!requestRow) throw new HttpError(404, "Booking request not found.");

    const isSuperAdmin = user.roles.includes("admin");
    const isMatchingVerticalAdmin =
      (user.roles.includes("swarna_admin") && requestRow.vertical === "swarna") ||
      (user.roles.includes("bhumi_admin") && requestRow.vertical === "bhumi");

    if (!isSuperAdmin && !isMatchingVerticalAdmin) {
      if (user.roles.includes("sales_rep")) {
        if (parsed.action !== "advance_stage") {
          throw new HttpError(
            403,
            "Sales reps may update progress notes/stages; partner confirmation and completion require partner or vertical admin."
          );
        }
      } else {
        let ownsPartner = false;
        if (isSupabase) {
          const admin = createSupabaseAdminClient();
          const { data } = await admin
            .from("partner_profiles")
            .select("id")
            .eq("id", requestRow.partner_id)
            .eq("owner_user_id", user.id)
            .maybeSingle();
          ownsPartner = Boolean(data);
        } else {
          const row = await queryOne<{ id: string }>(
            `SELECT id FROM public.partner_profiles WHERE id = $1 AND owner_user_id = $2`,
            [requestRow.partner_id, user.id]
          );
          ownsPartner = Boolean(row);
        }
        if (!ownsPartner) {
          throw new HttpError(403, "Not authorized for this booking vertical/partner.");
        }
      }
    }

    if (isSupabase) {
      const admin = createSupabaseAdminClient();

      if (parsed.action === "partner_reject") {
        await admin.from("booking_requests").update({ status: "rejected" }).eq("id", requestRow.id);
        await admin.from("lead_activities").insert({
          lead_id: requestRow.lead_id,
          actor_id: user.id,
          activity_type: "booking_rejected",
          summary: `Booking request rejected: ${parsed.notes ?? "Terms declined"}`,
          customer_visible: true,
        });
        return jsonOk({ status: "rejected" });
      }

      if (parsed.action === "partner_confirm") {
        const { data: existingBooking } = await admin
          .from("bookings")
          .select("id, booking_code")
          .eq("request_id", requestRow.id)
          .maybeSingle();
        if (existingBooking) {
          return jsonOk({
            bookingId: existingBooking.id,
            bookingCode: existingBooking.booking_code,
          });
        }

        const bookingId = randomUUID();
        const bookingCode = `BK-${requestRow.vertical === "swarna" ? "SW" : "BH"}-${randomUUID()
          .slice(0, 6)
          .toUpperCase()}`;
        const txId = randomUUID();
        const txCode = `TX-${randomUUID().slice(0, 6).toUpperCase()}`;
        const agreedAmount = parsed.agreedAmountInr ?? Number(requestRow.quoted_amount_inr);
        const initialStage = "partner_confirmed";

        await admin.from("booking_requests").update({ status: "converted" }).eq("id", requestRow.id);
        await admin.from("bookings").insert({
          id: bookingId,
          booking_code: bookingCode,
          request_id: requestRow.id,
          lead_id: requestRow.lead_id,
          vertical: requestRow.vertical,
          customer_id: requestRow.customer_id,
          partner_id: requestRow.partner_id,
          agreed_amount_inr: agreedAmount,
          workflow_stage: initialStage,
          seller_invoice_no: parsed.sellerInvoiceNo ?? null,
          agreement_ref: parsed.agreementRef ?? null,
          confirmed_by: user.id,
          confirmed_at: new Date().toISOString(),
        });
        await admin.from("booking_events").insert({
          booking_id: bookingId,
          actor_id: user.id,
          event_type: "booking_confirmed",
          stage_from: "submitted",
          stage_to: initialStage,
          summary: `Booking confirmed by seller (${bookingCode})`,
        });
        await admin.from("transactions").insert({
          id: txId,
          transaction_code: txCode,
          booking_id: bookingId,
          vertical: requestRow.vertical,
          gross_value_inr: agreedAmount,
          status: "in_progress",
        });
        await admin
          .from("leads")
          .update({ status: "BOOKING_CONFIRMED", last_activity_at: new Date().toISOString() })
          .eq("id", requestRow.lead_id);
        await admin.from("lead_activities").insert({
          lead_id: requestRow.lead_id,
          actor_id: user.id,
          activity_type: "booking_confirmed",
          summary: `Booking ${bookingCode} confirmed by partner`,
          customer_visible: true,
        });

        await generateCommissionForTransaction({
          txId,
          bookingId,
          partnerId: requestRow.partner_id,
          vertical: requestRow.vertical,
          grossValueInr: agreedAmount,
          milestoneReached: false,
        });

        if (requestRow.customer_id) {
          await createNotification({
            userId: requestRow.customer_id,
            title: `Booking Confirmed: ${bookingCode}`,
            body: `Your ${requestRow.vertical.toUpperCase()} booking has been confirmed.`,
            category: "booking",
            linkUrl: "/dashboard/customer",
          });
        }
        if (requestRow.customer_email) {
          await sendBookingConfirmationEmail({
            to: requestRow.customer_email,
            customerName: requestRow.customer_name || "Customer",
            requestCode: requestRow.request_code,
            bookingCode,
            vertical: requestRow.vertical,
            amountInr: agreedAmount,
            partnerName: requestRow.partner_name || "Verified Partner",
            statusLabel: "Confirmed",
            entityId: bookingId,
          });
        }
        await writeAuditLog({
          actorId: user.id,
          action: "booking_confirmed",
          entityType: "booking",
          entityId: bookingId,
          details: { bookingCode, agreedAmount },
        });

        return jsonOk({ bookingId, bookingCode, transactionId: txId });
      }

      const { data: booking } = await admin
        .from("bookings")
        .select("*")
        .eq("request_id", requestRow.id)
        .maybeSingle();
      if (!booking) {
        throw new HttpError(400, "Booking must be confirmed by partner before progressing workflow.");
      }

      const { data: tx } = await admin
        .from("transactions")
        .select("*")
        .eq("booking_id", booking.id)
        .maybeSingle();
      if (!tx) throw new HttpError(404, "Transaction record missing.");

      if (parsed.action === "advance_stage") {
        const nextStage = parsed.workflowStage || "in_progress";
        const upd: Record<string, unknown> = { workflow_stage: nextStage };
        if (parsed.sellerInvoiceNo) upd.seller_invoice_no = parsed.sellerInvoiceNo;
        if (parsed.agreementRef) upd.agreement_ref = parsed.agreementRef;
        if (parsed.registrationRef) upd.registration_ref = parsed.registrationRef;
        await admin.from("bookings").update(upd).eq("id", booking.id);
        await admin.from("booking_events").insert({
          booking_id: booking.id,
          actor_id: user.id,
          event_type: "stage_updated",
          stage_from: booking.workflow_stage,
          stage_to: nextStage,
          summary: parsed.notes ?? `Workflow moved to ${nextStage}`,
        });
        return jsonOk({ bookingId: booking.id, workflowStage: nextStage });
      }

      if (parsed.action === "record_mock_payment") {
        if (process.env.NEXT_PUBLIC_ENABLE_REAL_PAYMENTS === "true") {
          throw new HttpError(
            400,
            "Live gateway flow required when NEXT_PUBLIC_ENABLE_REAL_PAYMENTS is enabled."
          );
        }
        const amt = parsed.paymentAmountInr ?? Number(booking.agreed_amount_inr);
        const ref = parsed.referenceNo || `MOCK-PAY-${randomUUID().slice(0, 6).toUpperCase()}`;
        const payMode = parsed.paymentMode ?? "demo_mock_payment";
        const paymentId = randomUUID();

        await admin.from("payment_records").insert({
          id: paymentId,
          transaction_id: tx.id,
          booking_id: booking.id,
          amount_inr: amt,
          payment_mode: payMode,
          reference_no: ref,
          is_mock: payMode === "demo_mock_payment",
          recorded_by: user.id,
          notes:
            parsed.notes ??
            "Authorized offline/demo payment declaration (no funds held by SwarnaBhumi).",
        });
        await admin.from("booking_events").insert({
          booking_id: booking.id,
          actor_id: user.id,
          event_type: "payment_recorded",
          stage_from: booking.workflow_stage,
          stage_to: booking.workflow_stage,
          summary: `Payment info logged (${payMode}: ₹${amt.toLocaleString("en-IN")}, Ref: ${ref})`,
        });
        await writeAuditLog({
          actorId: user.id,
          action: "payment_record_logged",
          entityType: "payment_record",
          entityId: paymentId,
          details: { bookingId: booking.id, amountInr: amt, paymentMode: payMode, referenceNo: ref },
        });
        return jsonOk({ paymentId, referenceNo: ref });
      }

      if (parsed.action === "complete_transaction") {
        const nextStage =
          requestRow.vertical === "swarna" ? "sale_completed" : "transaction_completed";
        const upd: Record<string, unknown> = { workflow_stage: nextStage };
        if (parsed.sellerInvoiceNo) upd.seller_invoice_no = parsed.sellerInvoiceNo;
        if (parsed.registrationRef) upd.registration_ref = parsed.registrationRef;
        await admin.from("bookings").update(upd).eq("id", booking.id);
        await admin
          .from("transactions")
          .update({
            status: "completed",
            completed_at: new Date().toISOString(),
            verified_by: user.id,
          })
          .eq("id", tx.id);
        await admin
          .from("leads")
          .update({ status: "TRANSACTION_COMPLETED", last_activity_at: new Date().toISOString() })
          .eq("id", requestRow.lead_id);
        await admin.from("lead_activities").insert({
          lead_id: requestRow.lead_id,
          actor_id: user.id,
          activity_type: "transaction_completed",
          summary: "Transaction completed successfully",
          customer_visible: true,
        });
        await admin.from("booking_events").insert({
          booking_id: booking.id,
          actor_id: user.id,
          event_type: "transaction_completed",
          stage_from: booking.workflow_stage,
          stage_to: nextStage,
          summary: "Transaction marked completed",
        });

        const commissionId = await generateCommissionForTransaction({
          txId: String(tx.id),
          bookingId: String(booking.id),
          partnerId: requestRow.partner_id,
          vertical: requestRow.vertical,
          grossValueInr: Number(tx.gross_value_inr),
          milestoneReached: true,
        });

        if (requestRow.customer_email) {
          await sendBookingConfirmationEmail({
            to: requestRow.customer_email,
            customerName: requestRow.customer_name || "Customer",
            requestCode: requestRow.request_code,
            bookingCode: String(booking.booking_code),
            vertical: requestRow.vertical,
            amountInr: Number(tx.gross_value_inr),
            partnerName: requestRow.partner_name || "Verified Partner",
            statusLabel: "Completed",
            entityId: String(booking.id),
          });
        }

        await writeAuditLog({
          actorId: user.id,
          action: "transaction_completed",
          entityType: "transaction",
          entityId: String(tx.id),
          details: { bookingId: booking.id, commissionId },
        });
        return jsonOk({ status: "completed", commissionId });
      }

      throw new HttpError(400, "Unsupported booking workflow action.");
    }

    // Local-PG path
    const pg = await getLocalPg();

    if (parsed.action === "partner_reject") {
      await pg.exec("BEGIN");
      try {
        await pg.query(
          `UPDATE public.booking_requests SET status = 'rejected' WHERE id = $1`,
          [requestRow.id]
        );
        await pg.query(
          `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
           VALUES ($1, $2, 'booking_rejected', $3, true)`,
          [requestRow.lead_id, user.id, `Booking request rejected: ${parsed.notes ?? "Terms declined"}`]
        );
        await pg.exec("COMMIT");
      } catch (err) {
        await pg.exec("ROLLBACK");
        throw err;
      }
      return jsonOk({ status: "rejected" });
    }

    if (parsed.action === "partner_confirm") {
      const existingBooking = await queryOne<{ id: string; booking_code: string }>(
        `SELECT id, booking_code FROM public.bookings WHERE request_id = $1`,
        [requestRow.id]
      );
      if (existingBooking) {
        return jsonOk({ bookingId: existingBooking.id, bookingCode: existingBooking.booking_code });
      }

      const bookingId = randomUUID();
      const bookingCode = `BK-${requestRow.vertical === "swarna" ? "SW" : "BH"}-${randomUUID()
        .slice(0, 6)
        .toUpperCase()}`;
      const txId = randomUUID();
      const txCode = `TX-${randomUUID().slice(0, 6).toUpperCase()}`;
      const agreedAmount = parsed.agreedAmountInr ?? Number(requestRow.quoted_amount_inr);
      const initialStage = "partner_confirmed";

      await pg.exec("BEGIN");
      try {
        await pg.query(
          `UPDATE public.booking_requests SET status = 'converted' WHERE id = $1`,
          [requestRow.id]
        );
        await pg.query(
          `INSERT INTO public.bookings (
             id, booking_code, request_id, lead_id, vertical, customer_id, partner_id,
             agreed_amount_inr, workflow_stage, seller_invoice_no, agreement_ref, confirmed_by, confirmed_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now())`,
          [
            bookingId,
            bookingCode,
            requestRow.id,
            requestRow.lead_id,
            requestRow.vertical,
            requestRow.customer_id,
            requestRow.partner_id,
            agreedAmount,
            initialStage,
            parsed.sellerInvoiceNo ?? null,
            parsed.agreementRef ?? null,
            user.id,
          ]
        );
        await pg.query(
          `INSERT INTO public.booking_events (booking_id, actor_id, event_type, stage_from, stage_to, summary)
           VALUES ($1, $2, 'booking_confirmed', 'submitted', $3, $4)`,
          [bookingId, user.id, initialStage, `Booking confirmed by seller (${bookingCode})`]
        );
        await pg.query(
          `INSERT INTO public.transactions (id, transaction_code, booking_id, vertical, gross_value_inr, status)
           VALUES ($1,$2,$3,$4,$5,'in_progress')`,
          [txId, txCode, bookingId, requestRow.vertical, agreedAmount]
        );
        await pg.query(
          `UPDATE public.leads SET status = 'BOOKING_CONFIRMED', last_activity_at = now() WHERE id = $1`,
          [requestRow.lead_id]
        );
        await pg.query(
          `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
           VALUES ($1, $2, 'booking_confirmed', $3, true)`,
          [requestRow.lead_id, user.id, `Booking ${bookingCode} confirmed by partner`]
        );
        await pg.exec("COMMIT");
      } catch (err) {
        await pg.exec("ROLLBACK");
        throw err;
      }

      await generateCommissionForTransaction({
        txId,
        bookingId,
        partnerId: requestRow.partner_id,
        vertical: requestRow.vertical,
        grossValueInr: agreedAmount,
        milestoneReached: false,
      });

      if (requestRow.customer_id) {
        await createNotification({
          userId: requestRow.customer_id,
          title: `Booking Confirmed: ${bookingCode}`,
          body: `Your ${requestRow.vertical.toUpperCase()} booking has been confirmed.`,
          category: "booking",
          linkUrl: "/dashboard/customer",
        });
      }

      if (requestRow.customer_email) {
        await sendBookingConfirmationEmail({
          to: requestRow.customer_email,
          customerName: requestRow.customer_name || "Customer",
          requestCode: requestRow.request_code,
          bookingCode,
          vertical: requestRow.vertical,
          amountInr: agreedAmount,
          partnerName: requestRow.partner_name || "Verified Partner",
          statusLabel: "Confirmed",
          entityId: bookingId,
        });
      }

      await writeAuditLog({
        actorId: user.id,
        action: "booking_confirmed",
        entityType: "booking",
        entityId: bookingId,
        details: { bookingCode, agreedAmount },
      });

      return jsonOk({ bookingId, bookingCode, transactionId: txId });
    }

    const booking = await queryOne<{
      id: string;
      booking_code: string;
      workflow_stage: string;
      agreed_amount_inr: string;
    }>(`SELECT * FROM public.bookings WHERE request_id = $1`, [requestRow.id]);

    if (!booking) {
      throw new HttpError(400, "Booking must be confirmed by partner before progressing workflow.");
    }

    const tx = await queryOne<{ id: string; status: string; gross_value_inr: string }>(
      `SELECT * FROM public.transactions WHERE booking_id = $1`,
      [booking.id]
    );
    if (!tx) throw new HttpError(404, "Transaction record missing.");

    if (parsed.action === "advance_stage") {
      const nextStage = parsed.workflowStage || "in_progress";
      await pg.exec("BEGIN");
      try {
        await pg.query(
          `UPDATE public.bookings
           SET workflow_stage = $1,
               seller_invoice_no = COALESCE($2, seller_invoice_no),
               agreement_ref = COALESCE($3, agreement_ref),
               registration_ref = COALESCE($4, registration_ref)
           WHERE id = $5`,
          [
            nextStage,
            parsed.sellerInvoiceNo ?? null,
            parsed.agreementRef ?? null,
            parsed.registrationRef ?? null,
            booking.id,
          ]
        );
        await pg.query(
          `INSERT INTO public.booking_events (booking_id, actor_id, event_type, stage_from, stage_to, summary)
           VALUES ($1, $2, 'stage_updated', $3, $4, $5)`,
          [
            booking.id,
            user.id,
            booking.workflow_stage,
            nextStage,
            parsed.notes ?? `Workflow moved to ${nextStage}`,
          ]
        );
        await pg.exec("COMMIT");
      } catch (err) {
        await pg.exec("ROLLBACK");
        throw err;
      }
      return jsonOk({ bookingId: booking.id, workflowStage: nextStage });
    }

    if (parsed.action === "record_mock_payment") {
      if (process.env.NEXT_PUBLIC_ENABLE_REAL_PAYMENTS === "true") {
        throw new HttpError(
          400,
          "Live gateway flow required when NEXT_PUBLIC_ENABLE_REAL_PAYMENTS is enabled."
        );
      }
      const amt = parsed.paymentAmountInr ?? Number(booking.agreed_amount_inr);
      const ref = parsed.referenceNo || `MOCK-PAY-${randomUUID().slice(0, 6).toUpperCase()}`;
      const payMode = parsed.paymentMode ?? "demo_mock_payment";
      const paymentId = randomUUID();

      await pg.query(
        `INSERT INTO public.payment_records (id, transaction_id, booking_id, amount_inr, payment_mode, reference_no, is_mock, recorded_by, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          paymentId,
          tx.id,
          booking.id,
          amt,
          payMode,
          ref,
          payMode === "demo_mock_payment",
          user.id,
          parsed.notes ?? "Authorized offline/demo payment declaration (no funds held by SwarnaBhumi).",
        ]
      );
      await pg.query(
        `INSERT INTO public.booking_events (booking_id, actor_id, event_type, stage_from, stage_to, summary)
         VALUES ($1,$2,'payment_recorded',$3,$3,$4)`,
        [
          booking.id,
          user.id,
          booking.workflow_stage,
          `Payment info logged (${payMode}: ₹${amt.toLocaleString("en-IN")}, Ref: ${ref})`,
        ]
      );
      await writeAuditLog({
        actorId: user.id,
        action: "payment_record_logged",
        entityType: "payment_record",
        entityId: paymentId,
        details: { bookingId: booking.id, amountInr: amt, paymentMode: payMode, referenceNo: ref },
      });
      return jsonOk({ paymentId, referenceNo: ref });
    }

    if (parsed.action === "complete_transaction") {
      const nextStage =
        requestRow.vertical === "swarna" ? "sale_completed" : "transaction_completed";
      await pg.exec("BEGIN");
      try {
        await pg.query(
          `UPDATE public.bookings
           SET workflow_stage = $1,
               seller_invoice_no = COALESCE($2, seller_invoice_no),
               registration_ref = COALESCE($3, registration_ref)
           WHERE id = $4`,
          [
            nextStage,
            parsed.sellerInvoiceNo ?? null,
            parsed.registrationRef ?? null,
            booking.id,
          ]
        );
        await pg.query(
          `UPDATE public.transactions
           SET status = 'completed', completed_at = now(), verified_by = $1
           WHERE id = $2`,
          [user.id, tx.id]
        );
        await pg.query(
          `UPDATE public.leads SET status = 'TRANSACTION_COMPLETED', last_activity_at = now() WHERE id = $1`,
          [requestRow.lead_id]
        );
        await pg.query(
          `INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary, customer_visible)
           VALUES ($1, $2, 'transaction_completed', 'Transaction completed successfully', true)`,
          [requestRow.lead_id, user.id]
        );
        await pg.query(
          `INSERT INTO public.booking_events (booking_id, actor_id, event_type, stage_from, stage_to, summary)
           VALUES ($1,$2,'transaction_completed',$3,$4,'Transaction marked completed')`,
          [booking.id, user.id, booking.workflow_stage, nextStage]
        );
        await pg.exec("COMMIT");
      } catch (err) {
        await pg.exec("ROLLBACK");
        throw err;
      }

      const commissionId = await generateCommissionForTransaction({
        txId: tx.id,
        bookingId: booking.id,
        partnerId: requestRow.partner_id,
        vertical: requestRow.vertical,
        grossValueInr: Number(tx.gross_value_inr),
        milestoneReached: true,
      });

      if (requestRow.customer_email) {
        await sendBookingConfirmationEmail({
          to: requestRow.customer_email,
          customerName: requestRow.customer_name || "Customer",
          requestCode: requestRow.request_code,
          bookingCode: booking.booking_code,
          vertical: requestRow.vertical,
          amountInr: Number(tx.gross_value_inr),
          partnerName: requestRow.partner_name || "Verified Partner",
          statusLabel: "Completed",
          entityId: booking.id,
        });
      }

      await writeAuditLog({
        actorId: user.id,
        action: "transaction_completed",
        entityType: "transaction",
        entityId: tx.id,
        details: { bookingId: booking.id, commissionId },
      });

      return jsonOk({ status: "completed", commissionId });
    }

    throw new HttpError(400, "Unsupported booking workflow action.");
  } catch (err) {
    return handleApiError(err);
  }
}
