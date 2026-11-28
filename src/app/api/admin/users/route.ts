import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { executeSql, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";

const patchUserSchema = z.object({
  userId: z.string().uuid(),
  role: z
    .enum(["customer", "gold_partner", "property_partner", "sales_rep", "area_manager", "admin"])
    .optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireRole(["admin"]);
    const users = await queryRows(
      `SELECT p.id, p.email, p.full_name, p.phone, p.is_active, p.created_at,
              COALESCE((SELECT json_agg(ur.role) FROM public.user_roles ur WHERE ur.user_id = p.id AND ur.is_active = true), '[]'::json) AS roles
       FROM public.profiles p
       ORDER BY p.created_at DESC`
    );
    return jsonOk({ users });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireRole(["admin"]);
    const body = await req.json();
    const parsed = patchUserSchema.parse(body);

    if (parsed.isActive !== undefined) {
      await executeSql(`UPDATE public.profiles SET is_active = $1 WHERE id = $2`, [
        parsed.isActive,
        parsed.userId,
      ]);
    }
    if (parsed.role) {
      await executeSql(
        `INSERT INTO public.user_roles (user_id, role, assigned_by, is_active)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (user_id, role) DO UPDATE SET is_active = true`,
        [parsed.userId, parsed.role, admin.id]
      );
    }

    await writeAuditLog({
      actorId: admin.id,
      action: "admin_user_updated",
      entityType: "profile",
      entityId: parsed.userId,
      details: parsed,
    });
    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
