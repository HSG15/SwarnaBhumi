import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getLocalPg, queryOne } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";
import { partnerApplySchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = partnerApplySchema.parse(body);

    const existing = await queryOne<{ id: string }>(
      `SELECT id FROM public.partner_profiles WHERE owner_user_id = $1`,
      [user.id]
    );
    if (existing) {
      throw new HttpError(409, "You already have an active partner profile.");
    }

    const partnerId = randomUUID();
    const roleToGrant = parsed.vertical === "swarna" ? "gold_partner" : "property_partner";

    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      await pg.query(
        `INSERT INTO public.partner_profiles (
           id, owner_user_id, business_name, partner_type, vertical, state_id, district_id, city_id, locality_id,
           address, phone, email, gst_number, pan_number, bis_registration_no, rera_registration_no, rera_valid_until,
           approval_status, verification_badge, description
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'pending_review','unverified',$18)`,
        [
          partnerId,
          user.id,
          parsed.businessName,
          parsed.partnerType,
          parsed.vertical,
          parsed.stateId ?? null,
          parsed.districtId ?? null,
          parsed.cityId ?? null,
          parsed.localityId ?? null,
          parsed.address,
          parsed.phone,
          parsed.email ?? user.email,
          parsed.gstNumber ?? null,
          parsed.panNumber ?? null,
          parsed.bisRegistrationNo ?? null,
          parsed.reraRegistrationNo ?? null,
          parsed.reraValidUntil ?? null,
          parsed.description ?? null,
        ]
      );

      await pg.query(
        `INSERT INTO public.user_roles (user_id, role, assigned_by)
         VALUES ($1, $2, $1) ON CONFLICT (user_id, role) DO NOTHING`,
        [user.id, roleToGrant]
      );

      await pg.query(
        `INSERT INTO public.verification_requests (entity_type, entity_id, requested_by, status, notes)
         VALUES ('partner', $1, $2, 'pending', $3)`,
        [partnerId, user.id, `Partner onboarding submitted: ${parsed.businessName}`]
      );

      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    const admins = await pg.query<{ user_id: string }>(
      `SELECT user_id FROM public.user_roles WHERE role = 'admin' AND is_active = true`
    );
    for (const adm of admins.rows) {
      await createNotification({
        userId: adm.user_id,
        title: `New Partner Application: ${parsed.businessName}`,
        body: `${parsed.partnerType} (${parsed.vertical}) awaiting compliance review.`,
        category: "partner",
        linkUrl: "/dashboard/admin",
      });
    }

    await writeAuditLog({
      actorId: user.id,
      action: "partner_application_submitted",
      entityType: "partner_profile",
      entityId: partnerId,
      details: { businessName: parsed.businessName, vertical: parsed.vertical },
    });

    return jsonOk({ partnerId, approvalStatus: "pending_review" }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
