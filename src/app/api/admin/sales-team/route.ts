import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { getLocalPg, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";

const createRepSchema = z.object({
  userId: z.string().uuid(),
  employeeCode: z.string().trim().min(3).max(40),
  supportedVertical: z.enum(["swarna", "bhumi", "both"]),
  maxActiveLeads: z.number().int().min(1).max(200).default(25),
  isAreaManager: z.boolean().default(false),
  districtId: z.string().uuid().optional().nullable(),
  cityId: z.string().uuid().optional().nullable(),
});

const patchRepSchema = z.object({
  repId: z.string().uuid(),
  availabilityStatus: z.enum(["available", "busy", "on_leave", "offline"]).optional(),
  supportedVertical: z.enum(["swarna", "bhumi", "both"]).optional(),
  maxActiveLeads: z.number().int().min(1).max(200).optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireRole(["admin", "area_manager"]);
    const reps = await queryRows(
      `SELECT sr.*, p.full_name, p.email, p.phone,
              COUNT(l.id) FILTER (WHERE l.status NOT IN ('TRANSACTION_COMPLETED','CANCELLED','NOT_INTERESTED'))::int AS active_leads,
              COALESCE((
                SELECT json_agg(json_build_object('district_id', st.district_id, 'city_id', st.city_id, 'city_name', c.name, 'district_name', d.name))
                FROM public.sales_territories st
                LEFT JOIN public.cities c ON c.id = st.city_id
                LEFT JOIN public.districts d ON d.id = st.district_id
                WHERE st.rep_id = sr.id
              ), '[]'::json) AS territories
       FROM public.sales_representatives sr
       JOIN public.profiles p ON p.id = sr.user_id
       LEFT JOIN public.leads l ON l.assigned_rep_id = sr.id
       GROUP BY sr.id, p.full_name, p.email, p.phone
       ORDER BY sr.employee_code`
    );
    return jsonOk({ reps });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRole(["admin"]);
    const body = await req.json();
    const parsed = createRepSchema.parse(body);

    const pg = await getLocalPg();
    const repId = randomUUID();
    await pg.exec("BEGIN");
    try {
      await pg.query(
        `INSERT INTO public.sales_representatives (id, user_id, employee_code, supported_vertical, max_active_leads, is_area_manager)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          repId,
          parsed.userId,
          parsed.employeeCode,
          parsed.supportedVertical,
          parsed.maxActiveLeads,
          parsed.isAreaManager,
        ]
      );
      await pg.query(
        `INSERT INTO public.user_roles (user_id, role, assigned_by)
         VALUES ($1, $2, $3) ON CONFLICT (user_id, role) DO NOTHING`,
        [parsed.userId, parsed.isAreaManager ? "area_manager" : "sales_rep", admin.id]
      );
      if (parsed.districtId || parsed.cityId) {
        await pg.query(
          `INSERT INTO public.sales_territories (rep_id, district_id, city_id, is_primary) VALUES ($1,$2,$3,true)`,
          [repId, parsed.districtId ?? null, parsed.cityId ?? null]
        );
      }
      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    await writeAuditLog({
      actorId: admin.id,
      action: "sales_rep_created",
      entityType: "sales_representative",
      entityId: repId,
    });
    return jsonOk({ repId }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireRole(["admin", "area_manager"]);
    const body = await req.json();
    const parsed = patchRepSchema.parse(body);
    if (!user.roles.includes("admin") && parsed.isActive !== undefined) {
      throw new HttpError(403, "Only admins can activate/deactivate representatives.");
    }

    const pg = await getLocalPg();
    await pg.query(
      `UPDATE public.sales_representatives
       SET availability_status = COALESCE($1, availability_status),
           supported_vertical = COALESCE($2, supported_vertical),
           max_active_leads = COALESCE($3, max_active_leads),
           is_active = COALESCE($4, is_active)
       WHERE id = $5`,
      [
        parsed.availabilityStatus ?? null,
        parsed.supportedVertical ?? null,
        parsed.maxActiveLeads ?? null,
        parsed.isActive ?? null,
        parsed.repId,
      ]
    );
    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
