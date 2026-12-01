import nodemailer, { type Transporter } from "nodemailer";
import { getBackendMode, executeSql, queryRows } from "@/lib/db/local-pg";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { BusinessVertical } from "@/lib/types/domain";

export type EmailDeliveryStatus = "sent" | "failed" | "skipped_unconfigured";

export interface EmailSendResult {
  delivered: boolean;
  status: EmailDeliveryStatus;
  messageId?: string | null;
  errorMessage?: string | null;
}

let testTransporterOverride: Transporter | null = null;

/**
 * Allows automated tests to inject an in-memory or failing nodemailer transporter
 * cleanly without weakening production SMTP configuration checks.
 */
export function setEmailTransporterForTests(transporter: Transporter | null) {
  testTransporterOverride = transporter;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getBrevoConfig() {
  const host = process.env.BREVO_SMTP_HOST || "smtp-relay.brevo.com";
  const port = Number(process.env.BREVO_SMTP_PORT || 587);
  const user = process.env.BREVO_SMTP_USER?.trim() || "";
  const pass = process.env.BREVO_SMTP_PASS?.trim() || "";
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim() || user;
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || "SwarnaBhumi Desk";
  const configured = Boolean(user && pass && senderEmail);

  return { host, port, user, pass, senderEmail, senderName, configured };
}

function renderBrandedEmailHtml(params: {
  eyebrow: string;
  heading: string;
  intro: string;
  rows?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}) {
  const rowsHtml =
    params.rows && params.rows.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;border:1px solid #E8E1D1;border-radius:4px;background:#FAF7F0;">
          ${params.rows
            .map(
              (r) => `<tr>
              <td style="padding:10px 14px;border-bottom:1px solid #E8E1D1;font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#5F6660;width:36%;">${escapeHtml(r.label)}</td>
              <td style="padding:10px 14px;border-bottom:1px solid #E8E1D1;font-size:14px;font-weight:600;color:#112A1F;">${escapeHtml(r.value)}</td>
            </tr>`
            )
            .join("")}
        </table>`
      : "";

  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<p style="margin:24px 0 8px;">
          <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:12px 24px;background:#163628;color:#FAF7F0;text-decoration:none;border-radius:4px;font-size:14px;font-weight:600;">${escapeHtml(params.ctaLabel)}</a>
        </p>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#FAF7F0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#112A1F;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E1D1;border-radius:6px;overflow:hidden;">
    <tr>
      <td style="padding:24px 32px;background-color:#163628;border-bottom:2px solid #C29338;">
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#F4E6C3;">${escapeHtml(params.eyebrow)}</div>
        <div style="font-family:Georgia,serif;font-size:24px;font-weight:600;color:#FAF7F0;margin-top:4px;">${escapeHtml(params.heading)}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 32px;">
        <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#2E3A34;">${escapeHtml(params.intro)}</p>
        ${rowsHtml}
        ${ctaHtml}
        <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#5F6660;">
          ${escapeHtml(
            params.footerNote ||
              "SwarnaBhumi serves as an Odisha gold and real estate discovery, comparison, and guided brokerage facilitator. Final GST invoices and legal title deeds are issued directly by verified sellers."
          )}
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 32px;background:#FAF7F0;border-top:1px solid #E8E1D1;font-size:11px;color:#5F6660;">
        SwarnaBhumi &middot; Gold &amp; Real Estate Clarity for Odisha
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function logEmailAttempt(params: {
  templateKey: string;
  recipientEmail: string;
  subject: string;
  vertical: "swarna" | "bhumi" | "auth" | "general";
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  status: EmailDeliveryStatus;
  messageId?: string | null;
  errorMessage?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    if (getBackendMode() === "supabase") {
      const admin = createSupabaseAdminClient();
      await admin.from("email_logs").insert({
        template_key: params.templateKey,
        recipient_email: params.recipientEmail,
        subject: params.subject,
        vertical: params.vertical,
        related_entity_type: params.relatedEntityType ?? null,
        related_entity_id: params.relatedEntityId ?? null,
        provider: "brevo_smtp",
        status: params.status,
        provider_message_id: params.messageId ?? null,
        error_message: params.errorMessage ?? null,
        metadata: params.metadata ?? {},
      });
      return;
    }

    await executeSql(
      `INSERT INTO public.email_logs (
         template_key, recipient_email, subject, vertical, related_entity_type, related_entity_id,
         provider, status, provider_message_id, error_message, metadata
       ) VALUES ($1,$2,$3,$4,$5,$6,'brevo_smtp',$7,$8,$9,$10::jsonb)`,
      [
        params.templateKey,
        params.recipientEmail,
        params.subject,
        params.vertical,
        params.relatedEntityType ?? null,
        params.relatedEntityId ?? null,
        params.status,
        params.messageId ?? null,
        params.errorMessage ?? null,
        JSON.stringify(params.metadata ?? {}),
      ]
    );
  } catch (logErr) {
    console.warn("[SwarnaBhumi EmailLog Warning]", logErr);
  }
}

export async function sendTransactionalEmail(params: {
  templateKey: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  vertical: "swarna" | "bhumi" | "auth" | "general";
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<EmailSendResult> {
  const cfg = getBrevoConfig();

  if (!testTransporterOverride && !cfg.configured) {
    const reason =
      "Brevo SMTP credentials (BREVO_SMTP_USER, BREVO_SMTP_PASS, BREVO_SENDER_EMAIL) are not configured.";
    await logEmailAttempt({
      templateKey: params.templateKey,
      recipientEmail: params.to,
      subject: params.subject,
      vertical: params.vertical,
      relatedEntityType: params.relatedEntityType,
      relatedEntityId: params.relatedEntityId,
      status: "skipped_unconfigured",
      errorMessage: reason,
      metadata: params.metadata,
    });
    return { delivered: false, status: "skipped_unconfigured", errorMessage: reason };
  }

  try {
    const transporter =
      testTransporterOverride ??
      nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.port === 465,
        auth: {
          user: cfg.user,
          pass: cfg.pass,
        },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      });

    const fromEmail = cfg.senderEmail || "noreply@swarnabhumi.local";
    const info = await transporter.sendMail({
      from: `"${cfg.senderName}" <${fromEmail}>`,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });

    await logEmailAttempt({
      templateKey: params.templateKey,
      recipientEmail: params.to,
      subject: params.subject,
      vertical: params.vertical,
      relatedEntityType: params.relatedEntityType,
      relatedEntityId: params.relatedEntityId,
      status: "sent",
      messageId: info.messageId ?? null,
      metadata: params.metadata,
    });

    return {
      delivered: true,
      status: "sent",
      messageId: info.messageId ?? null,
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown SMTP delivery failure";
    console.warn(`[SwarnaBhumi Email Delivery Failed:${params.templateKey}]`, errorMessage);
    await logEmailAttempt({
      templateKey: params.templateKey,
      recipientEmail: params.to,
      subject: params.subject,
      vertical: params.vertical,
      relatedEntityType: params.relatedEntityType,
      relatedEntityId: params.relatedEntityId,
      status: "failed",
      errorMessage,
      metadata: params.metadata,
    });
    return { delivered: false, status: "failed", errorMessage };
  }
}

export async function sendWelcomeEmail(params: {
  to: string;
  fullName: string;
  userId: string;
}): Promise<EmailSendResult> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const subject = "Welcome to SwarnaBhumi — Your Customer Account Is Ready";
  const html = renderBrandedEmailHtml({
    eyebrow: "SwarnaBhumi Membership",
    heading: `Welcome, ${params.fullName}`,
    intro:
      "Your email has been verified and your SwarnaBhumi account is active. You can now compare gold making charges, inspect Odisha real estate records, save favourites, and track enquiries.",
    rows: [
      { label: "Account Email", value: params.to },
      { label: "Workspace", value: "Customer Portal" },
    ],
    ctaLabel: "Open Customer Portal",
    ctaUrl: `${appUrl}/dashboard/customer`,
  });
  const text = `Welcome to SwarnaBhumi, ${params.fullName}. Your customer account (${params.to}) is verified. Visit ${appUrl}/dashboard/customer to explore Swarna & Bhumi.`;

  return sendTransactionalEmail({
    templateKey: "welcome",
    to: params.to,
    subject,
    html,
    text,
    vertical: "auth",
    relatedEntityType: "profile",
    relatedEntityId: params.userId,
  });
}

export async function sendCustomerEnquiryConfirmationEmail(params: {
  to: string;
  customerName: string;
  leadCode: string;
  vertical: BusinessVertical;
  itemName: string;
  locationName?: string | null;
  requirements?: string | null;
  leadId: string;
}): Promise<EmailSendResult> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const verticalLabel =
    params.vertical === "swarna" ? "Swarna (Gold & Jewellery)" : "Bhumi (Land & Real Estate)";
  const subject = `SwarnaBhumi Enquiry Confirmed (${params.leadCode})`;

  const rows = [
    { label: "Reference Code", value: params.leadCode },
    { label: "Vertical", value: verticalLabel },
    { label: "Listing", value: params.itemName },
  ];
  if (params.locationName) rows.push({ label: "Location", value: params.locationName });
  if (params.requirements) rows.push({ label: "Your Notes", value: params.requirements });

  const html = renderBrandedEmailHtml({
    eyebrow: `${verticalLabel} · Enquiry Logged`,
    heading: `Thank you, ${params.customerName}`,
    intro:
      "We have registered your enquiry and assigned our Odisha brokerage desk to coordinate next steps, verification questions, and visits.",
    rows,
    ctaLabel: "Track Enquiry Status",
    ctaUrl: `${appUrl}/dashboard/customer`,
  });
  const text = `Enquiry Confirmed (${params.leadCode}) for ${params.itemName} (${verticalLabel}). Track updates at ${appUrl}/dashboard/customer.`;

  return sendTransactionalEmail({
    templateKey: "customer_enquiry_confirmation",
    to: params.to,
    subject,
    html,
    text,
    vertical: params.vertical,
    relatedEntityType: "lead",
    relatedEntityId: params.leadId,
    metadata: { leadCode: params.leadCode },
  });
}

export async function sendShowroomAppointmentConfirmationEmail(params: {
  to: string;
  customerName: string;
  leadCode: string;
  shopName: string;
  productName?: string | null;
  scheduledAt: string;
  status: string;
  appointmentId: string;
}): Promise<EmailSendResult> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const dateDisplay = new Date(params.scheduledAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const subject = `Showroom Appointment ${params.status.toUpperCase()} (${params.leadCode})`;

  const rows = [
    { label: "Enquiry Code", value: params.leadCode },
    { label: "Showroom", value: params.shopName },
    { label: "Schedule", value: dateDisplay },
    { label: "Status", value: params.status },
  ];
  if (params.productName) rows.splice(2, 0, { label: "Jewellery Piece", value: params.productName });

  const html = renderBrandedEmailHtml({
    eyebrow: "Swarna Showroom Appointment",
    heading: "Showroom Visit Update",
    intro: `Dear ${params.customerName}, here are your Swarna showroom appointment details.`,
    rows,
    ctaLabel: "View Appointment Details",
    ctaUrl: `${appUrl}/dashboard/customer`,
  });
  const text = `Swarna Showroom Appointment (${params.leadCode}) at ${params.shopName} on ${dateDisplay} [${params.status}].`;

  return sendTransactionalEmail({
    templateKey: "showroom_appointment_confirmation",
    to: params.to,
    subject,
    html,
    text,
    vertical: "swarna",
    relatedEntityType: "showroom_appointment",
    relatedEntityId: params.appointmentId,
    metadata: { leadCode: params.leadCode, status: params.status },
  });
}

export async function sendSiteVisitConfirmationEmail(params: {
  to: string;
  customerName: string;
  leadCode: string;
  propertyTitle: string;
  meetingPoint?: string | null;
  scheduledAt: string;
  status: string;
  visitId: string;
}): Promise<EmailSendResult> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const dateDisplay = new Date(params.scheduledAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const subject = `Property Site Visit ${params.status.toUpperCase()} (${params.leadCode})`;

  const rows = [
    { label: "Enquiry Code", value: params.leadCode },
    { label: "Property", value: params.propertyTitle },
    { label: "Visit Schedule", value: dateDisplay },
    { label: "Status", value: params.status },
  ];
  if (params.meetingPoint) rows.push({ label: "Meeting Point", value: params.meetingPoint });

  const html = renderBrandedEmailHtml({
    eyebrow: "Bhumi Guided Site Visit",
    heading: "Property Site Visit Update",
    intro: `Dear ${params.customerName}, here are your guided Bhumi property site visit details.`,
    rows,
    ctaLabel: "View Visit Timeline",
    ctaUrl: `${appUrl}/dashboard/customer`,
  });
  const text = `Property Site Visit (${params.leadCode}) for ${params.propertyTitle} on ${dateDisplay} [${params.status}].`;

  return sendTransactionalEmail({
    templateKey: "site_visit_confirmation",
    to: params.to,
    subject,
    html,
    text,
    vertical: "bhumi",
    relatedEntityType: "site_visit",
    relatedEntityId: params.visitId,
    metadata: { leadCode: params.leadCode, status: params.status },
  });
}

export async function sendBookingConfirmationEmail(params: {
  to: string;
  customerName: string;
  requestCode: string;
  bookingCode?: string | null;
  vertical: BusinessVertical;
  amountInr: number;
  partnerName: string;
  statusLabel: string;
  entityId: string;
}): Promise<EmailSendResult> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const formattedAmt = `₹${Math.round(params.amountInr).toLocaleString("en-IN")}`;
  const code = params.bookingCode || params.requestCode;
  const subject = `SwarnaBhumi Booking ${params.statusLabel} (${code})`;

  const html = renderBrandedEmailHtml({
    eyebrow: `${params.vertical === "swarna" ? "Swarna" : "Bhumi"} · Booking Record`,
    heading: `Booking ${params.statusLabel}`,
    intro: `Dear ${params.customerName}, your brokerage booking record has been updated.`,
    rows: [
      { label: "Booking / Request Ref", value: code },
      { label: "Partner / Seller", value: params.partnerName },
      { label: "Quoted / Agreed Value", value: formattedAmt },
      { label: "Current Stage", value: params.statusLabel },
    ],
    ctaLabel: "Track Booking Progress",
    ctaUrl: `${appUrl}/dashboard/customer`,
  });
  const text = `SwarnaBhumi Booking ${params.statusLabel} (${code}) with ${params.partnerName} for ${formattedAmt}.`;

  return sendTransactionalEmail({
    templateKey: "booking_confirmation",
    to: params.to,
    subject,
    html,
    text,
    vertical: params.vertical,
    relatedEntityType: "booking",
    relatedEntityId: params.entityId,
    metadata: { code, statusLabel: params.statusLabel },
  });
}

async function resolveVerticalAdminEmails(vertical: BusinessVertical): Promise<string[]> {
  const emails = new Set<string>();
  const envEmail =
    vertical === "swarna"
      ? process.env.SWARNA_ADMIN_EMAIL?.trim()
      : process.env.BHUMI_ADMIN_EMAIL?.trim();
  if (envEmail) emails.add(envEmail.toLowerCase());

  const targetRole = vertical === "swarna" ? "swarna_admin" : "bhumi_admin";
  try {
    if (getBackendMode() === "supabase") {
      const admin = createSupabaseAdminClient();
      const { data: roleRows } = await admin
        .from("user_roles")
        .select("user_id")
        .eq("role", targetRole)
        .eq("is_active", true);
      const userIds = (roleRows ?? []).map((r) => r.user_id as string);
      if (userIds.length > 0) {
        const { data: profiles } = await admin
          .from("profiles")
          .select("email")
          .in("id", userIds)
          .eq("is_active", true);
        for (const p of profiles ?? []) {
          if (p.email) emails.add(String(p.email).toLowerCase());
        }
      }
    } else {
      const rows = await queryRows<{ email: string }>(
        `SELECT p.email
         FROM public.profiles p
         JOIN public.user_roles ur ON ur.user_id = p.id
         WHERE ur.role = $1 AND ur.is_active = true AND p.is_active = true`,
        [targetRole]
      );
      for (const r of rows) {
        if (r.email) emails.add(r.email.toLowerCase());
      }
    }
  } catch (err) {
    console.warn("[SwarnaBhumi ResolveAdminEmails Warning]", err);
  }

  return Array.from(emails);
}

export async function sendVerticalAdminNewEnquiryEmail(params: {
  vertical: BusinessVertical;
  leadCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  itemName: string;
  locationName?: string | null;
  requirements?: string | null;
  leadId: string;
}): Promise<EmailSendResult[]> {
  const recipients = await resolveVerticalAdminEmails(params.vertical);
  if (recipients.length === 0) return [];

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const dashPath =
    params.vertical === "swarna" ? "/dashboard/swarna-admin" : "/dashboard/bhumi-admin";
  const verticalTitle = params.vertical === "swarna" ? "Swarna" : "Bhumi";
  const subject = `[${verticalTitle}-Admin Alert] New Customer Enquiry ${params.leadCode}`;

  const rows = [
    { label: "Lead Code", value: params.leadCode },
    { label: "Customer", value: `${params.customerName} (${params.customerPhone})` },
    { label: "Customer Email", value: params.customerEmail },
    { label: "Listing", value: params.itemName },
  ];
  if (params.locationName) rows.push({ label: "Location", value: params.locationName });
  if (params.requirements) rows.push({ label: "Notes", value: params.requirements });

  const html = renderBrandedEmailHtml({
    eyebrow: `${verticalTitle}-Admin Desk Alert`,
    heading: `New ${verticalTitle} Enquiry Received`,
    intro: `A customer has submitted a new ${verticalTitle} enquiry. Review details inside your ${verticalTitle}-Admin Console.`,
    rows,
    ctaLabel: `Open ${verticalTitle}-Admin Console`,
    ctaUrl: `${appUrl}${dashPath}`,
  });
  const text = `New ${verticalTitle} Enquiry ${params.leadCode} from ${params.customerName} (${params.customerPhone}) for ${params.itemName}.`;

  const results: EmailSendResult[] = [];
  for (const recipient of recipients) {
    const res = await sendTransactionalEmail({
      templateKey: `admin_new_enquiry_${params.vertical}`,
      to: recipient,
      subject,
      html,
      text,
      vertical: params.vertical,
      relatedEntityType: "lead",
      relatedEntityId: params.leadId,
      metadata: { leadCode: params.leadCode },
    });
    results.push(res);
  }
  return results;
}
