import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { executeSql, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";

export async function GET() {
  try {
    await requireRole(["admin"]);
    const logs = await queryRows(
      `SELECT al.*, p.full_name AS actor_name, p.email AS actor_email
       FROM public.audit_logs al
       LEFT JOIN public.profiles p ON p.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT 100`
    );
    const settings = await queryRows(`SELECT * FROM public.platform_settings ORDER BY key`);
    return jsonOk({ logs, settings });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireRole(["admin"]);
    const body = await req.json();
    const parsed = z
      .object({
        key: z.string().trim().min(2).max(80),
        value: z.unknown(),
      })
      .parse(body);

    // Protect critical financial safety invariant
    if (parsed.key === "real_payments_enabled" && parsed.value === true) {
      return jsonOk(
        {
          blocked: true,
          message:
            "Real payment gateway collection cannot be enabled without external merchant and regulatory compliance approval.",
        },
        403
      );
    }

    await executeSql(
      `INSERT INTO public.platform_settings (key, value, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, now())
       ON CONFLICT (key) DO UPDATE SET value = $2::jsonb, updated_by = $3, updated_at = now()`,
      [parsed.key, JSON.stringify(parsed.value), admin.id]
    );
    await writeAuditLog({
      actorId: admin.id,
      action: "platform_setting_updated",
      entityType: "platform_settings",
      entityId: parsed.key,
      details: { value: parsed.value },
    });
    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
