import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { executeSql, getBackendMode, queryRows } from "@/lib/db/local-pg";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const user = await requireAuth();
    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const { data: notifications } = await sb
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30);
      return jsonOk({ notifications: notifications ?? [] });
    }

    const notifications = await queryRows(
      `SELECT * FROM public.notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [user.id]
    );
    return jsonOk({ notifications });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = z
      .object({ id: z.string().uuid().optional(), markAll: z.boolean().optional() })
      .parse(body);

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      if (parsed.markAll) {
        await sb.from("notifications").update({ is_read: true }).eq("user_id", user.id);
      } else if (parsed.id) {
        await sb
          .from("notifications")
          .update({ is_read: true })
          .eq("id", parsed.id)
          .eq("user_id", user.id);
      }
      return jsonOk({ updated: true });
    }

    if (parsed.markAll) {
      await executeSql(`UPDATE public.notifications SET is_read = true WHERE user_id = $1`, [
        user.id,
      ]);
    } else if (parsed.id) {
      await executeSql(
        `UPDATE public.notifications SET is_read = true WHERE id = $1 AND user_id = $2`,
        [parsed.id, user.id]
      );
    }
    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
