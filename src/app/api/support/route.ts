import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getBackendMode, getLocalPg, queryRows } from "@/lib/db/local-pg";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const createTicketSchema = z.object({
  subject: z.string().trim().min(4).max(160),
  category: z.string().trim().min(2).max(60).default("general"),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  leadId: z.string().uuid().optional().nullable(),
  bookingId: z.string().uuid().optional().nullable(),
  message: z.string().trim().min(5).max(2000),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const isAdmin = user.roles.includes("admin");

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      let q = sb
        .from("support_tickets")
        .select("*, profiles(full_name, email)")
        .order("updated_at", { ascending: false });
      if (!isAdmin) q = q.eq("user_id", user.id);
      const { data } = await q;
      const tickets = (data ?? []).map((st: Record<string, unknown>) => ({
        ...st,
        customer_name: ((st.profiles as Record<string, unknown>) ?? {}).full_name ?? "",
        customer_email: ((st.profiles as Record<string, unknown>) ?? {}).email ?? "",
      }));
      return jsonOk({ tickets });
    }

    const tickets = isAdmin
      ? await queryRows(
          `SELECT st.*, p.full_name AS customer_name, p.email AS customer_email
           FROM public.support_tickets st
           JOIN public.profiles p ON p.id = st.user_id
           ORDER BY st.updated_at DESC`
        )
      : await queryRows(
          `SELECT st.*, p.full_name AS customer_name
           FROM public.support_tickets st
           JOIN public.profiles p ON p.id = st.user_id
           WHERE st.user_id = $1
           ORDER BY st.updated_at DESC`,
          [user.id]
        );

    return jsonOk({ tickets });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = createTicketSchema.parse(body);

    const ticketId = randomUUID();
    const ticketCode = `TKT-${randomUUID().slice(0, 6).toUpperCase()}`;

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const { error } = await sb.from("support_tickets").insert({
        id: ticketId,
        ticket_code: ticketCode,
        user_id: user.id,
        lead_id: parsed.leadId ?? null,
        booking_id: parsed.bookingId ?? null,
        subject: parsed.subject,
        category: parsed.category,
        priority: parsed.priority,
      });
      if (error) throw error;
      await sb.from("ticket_messages").insert({
        ticket_id: ticketId,
        sender_id: user.id,
        message_text: parsed.message,
        is_staff_reply: false,
      });
      return jsonOk({ id: ticketId, ticketCode }, 201);
    }

    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      await pg.query(
        `INSERT INTO public.support_tickets (id, ticket_code, user_id, lead_id, booking_id, subject, category, priority)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          ticketId,
          ticketCode,
          user.id,
          parsed.leadId ?? null,
          parsed.bookingId ?? null,
          parsed.subject,
          parsed.category,
          parsed.priority,
        ]
      );
      await pg.query(
        `INSERT INTO public.ticket_messages (ticket_id, sender_id, message_text, is_staff_reply)
         VALUES ($1, $2, $3, false)`,
        [ticketId, user.id, parsed.message]
      );
      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    return jsonOk({ id: ticketId, ticketCode }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
