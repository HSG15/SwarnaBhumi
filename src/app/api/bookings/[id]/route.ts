import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { getLocalPg, queryOne } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";
import { generateCommissionForTransaction } from "@/lib/services/booking-service";
import type { BusinessVertical } from "@/lib/types/domain";
import { updateBookingWorkflowSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["gold_partner", "property_partner", "admin", "sales_rep"]);
    const { id } = await context.params; // may be booking_request.id or booking.id
    const body = await req.json();
    const parsed = updateBookingWorkflowSchema.parse(body);

    const requestRow = await queryOne<{
      id: string;
      request_code: string;
      lead_id: string;
      vertical: BusinessVertical;
      customer_id: string | null;
      partner_id: string;
      quoted_amount_inr: string;
      status: string;
    }>(
      `SELECT br.* FROM public.booking_requests br
       LEFT JOIN public.bookings b ON b.request_id = br.id
       WHERE br.id = $1 OR b.id = $1`,
      [id]
    );
    if (!requestRow) throw new HttpError(404, "Booking request not found.");

    const isAdmin = user.roles.includes("admin");
    if (!isAdmin) {
      if (user.roles.includes("sales_rep")) {
        if (parsed.action !== "advance_stage") {
          throw new HttpError(
            403,
            "Sales reps may update progress notes/stages; partner confirmation and completion require partner or admin."
          );
        }
      } else {
        const ownsPartner = await queryOne<{ id: string }>(
          `SELECT id FROM public.partner_profiles WHERE id = $1 AND owner_user_id = $2`,
          [requestRow.partner_id, user.id]
        );
        if (!ownsPartner) {
          throw new HttpError(403, "Not authorized for this partner's booking.");
        }
      }
    }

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
      const initialStage =
        requestRow.vertical === "swarna" ? "partner_confirmed" : "partner_confirmed";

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

      // Generate expected commission record (not payable until milestone completed)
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
