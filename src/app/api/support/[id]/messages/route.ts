import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { executeSql, getBackendMode, queryOne, queryRows } from "@/lib/db/local-pg";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const replySchema = z.object({
  message: z.string().trim().min(1).max(2000),
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const isAdmin = user.roles.includes("admin");

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const { data: ticket } = await sb
        .from("support_tickets")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (!ticket) throw new HttpError(404, "Support ticket not found.");
      if (ticket.user_id !== user.id && !isAdmin) throw new HttpError(403, "Forbidden.");

      const { data: messages } = await sb
        .from("ticket_messages")
        .select("*, profiles(full_name)")
        .eq("ticket_id", id)
        .order("created_at", { ascending: true });

      return jsonOk({
        ticket,
        messages: (messages ?? []).map((m: Record<string, unknown>) => ({
          ...m,
          sender_name: ((m.profiles as Record<string, unknown>) ?? {}).full_name ?? "",
        })),
      });
    }

    const ticket = await queryOne<{ id: string; user_id: string }>(
      `SELECT * FROM public.support_tickets WHERE id = $1`,
      [id]
    );
    if (!ticket) throw new HttpError(404, "Support ticket not found.");
    if (ticket.user_id !== user.id && !isAdmin) {
      throw new HttpError(403, "Forbidden.");
    }
    const messages = await queryRows(
      `SELECT tm.*, p.full_name AS sender_name
       FROM public.ticket_messages tm
       JOIN public.profiles p ON p.id = tm.sender_id
       WHERE tm.ticket_id = $1
       ORDER BY tm.created_at ASC`,
      [id]
    );
    return jsonOk({ ticket, messages });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = replySchema.parse(body);
    const isAdmin = user.roles.includes("admin");

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const { data: ticket } = await sb
        .from("support_tickets")
        .select("id, user_id")
        .eq("id", id)
        .maybeSingle();
      if (!ticket) throw new HttpError(404, "Support ticket not found.");
      if (ticket.user_id !== user.id && !isAdmin) throw new HttpError(403, "Forbidden.");

      await sb.from("ticket_messages").insert({
        ticket_id: id,
        sender_id: user.id,
        message_text: parsed.message,
        is_staff_reply: isAdmin,
      });
      if (parsed.status && isAdmin) {
        await sb.from("support_tickets").update({ status: parsed.status }).eq("id", id);
      }
      return jsonOk({ sent: true }, 201);
    }

    const ticket = await queryOne<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM public.support_tickets WHERE id = $1`,
      [id]
    );
    if (!ticket) throw new HttpError(404, "Support ticket not found.");
    if (ticket.user_id !== user.id && !isAdmin) {
      throw new HttpError(403, "Forbidden.");
    }

    await executeSql(
      `INSERT INTO public.ticket_messages (ticket_id, sender_id, message_text, is_staff_reply)
       VALUES ($1, $2, $3, $4)`,
      [id, user.id, parsed.message, isAdmin]
    );

    if (parsed.status && isAdmin) {
      await executeSql(`UPDATE public.support_tickets SET status = $1 WHERE id = $2`, [
        parsed.status,
        id,
      ]);
    }

    return jsonOk({ sent: true }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
