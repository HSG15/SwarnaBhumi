import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { executeSql, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";

const ruleSchema = z.object({
  ruleName: z.string().trim().min(3).max(160),
  vertical: z.enum(["swarna", "bhumi", "both"]).default("both"),
  districtId: z.string().uuid().optional().nullable(),
  cityId: z.string().uuid().optional().nullable(),
  mode: z.enum(["auto_balanced", "territory_first", "manual_queue"]),
  allowBusyFallback: z.boolean().default(false),
  priority: z.number().int().min(1).max(1000).default(100),
});

export async function GET() {
  try {
    await requireRole(["admin", "area_manager"]);
    const rules = await queryRows(
      `SELECT ar.*, d.name AS district_name, c.name AS city_name
       FROM public.assignment_rules ar
       LEFT JOIN public.districts d ON d.id = ar.district_id
       LEFT JOIN public.cities c ON c.id = ar.city_id
       ORDER BY ar.priority ASC`
    );
    return jsonOk({ rules });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRole(["admin"]);
    const body = await req.json();
    const parsed = ruleSchema.parse(body);

    await executeSql(
      `INSERT INTO public.assignment_rules (rule_name, vertical, district_id, city_id, mode, allow_busy_fallback, priority)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        parsed.ruleName,
        parsed.vertical,
        parsed.districtId ?? null,
        parsed.cityId ?? null,
        parsed.mode,
        parsed.allowBusyFallback,
        parsed.priority,
      ]
    );
    await writeAuditLog({
      actorId: admin.id,
      action: "assignment_rule_created",
      entityType: "assignment_rule",
      entityId: parsed.ruleName,
    });
    return jsonOk({ created: true }, 201);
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
        id: z.string().uuid(),
        mode: z.enum(["auto_balanced", "territory_first", "manual_queue"]).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(body);
    await executeSql(
      `UPDATE public.assignment_rules
       SET mode = COALESCE($1, mode),
           is_active = COALESCE($2, is_active)
       WHERE id = $3`,
      [parsed.mode ?? null, parsed.isActive ?? null, parsed.id]
    );
    await writeAuditLog({
      actorId: admin.id,
      action: "assignment_rule_updated",
      entityType: "assignment_rule",
      entityId: parsed.id,
      details: parsed,
    });
    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
