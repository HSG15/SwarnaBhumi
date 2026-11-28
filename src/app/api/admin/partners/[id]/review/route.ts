import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { getLocalPg, queryOne } from "@/lib/db/local-pg";
import { createNotification, writeAuditLog } from "@/lib/services/audit";

const reviewSchema = z.object({
  decision: z.enum(["approved", "rejected", "suspended"]),
  verificationBadge: z
    .enum(["unverified", "documents_received", "documents_reviewed", "verified_business"])
    .optional(),
  notes: z.string().trim().min(3).max(1000),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireRole(["admin"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = reviewSchema.parse(body);

    const partner = await queryOne<{
      id: string;
      owner_user_id: string;
      business_name: string;
      partner_type: string;
      rera_registration_no: string | null;
      bis_registration_no: string | null;
    }>(`SELECT * FROM public.partner_profiles WHERE id = $1`, [id]);

    if (!partner) throw new HttpError(404, "Partner profile not found.");

    if (parsed.decision === "approved") {
      if (partner.partner_type === "real_estate_agent" && !partner.rera_registration_no) {
        throw new HttpError(
          400,
          "Compliance Gate: Real estate agents must supply a valid RERA registration number before approval."
        );
      }
    }

    const badge =
      parsed.verificationBadge ??
      (parsed.decision === "approved" ? "verified_business" : "documents_reviewed");

    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      await pg.query(
        `UPDATE public.partner_profiles
         SET approval_status = $1,
             verification_badge = $2,
             approved_by = CASE WHEN $1 = 'approved' THEN $3 ELSE approved_by END,
             approved_at = CASE WHEN $1 = 'approved' THEN now() ELSE approved_at END,
             rejection_reason = CASE WHEN $1 = 'rejected' THEN $4 ELSE NULL END
         WHERE id = $5`,
        [parsed.decision, badge, admin.id, parsed.notes, id]
      );

      await pg.query(
        `UPDATE public.partner_documents
         SET review_status = CASE WHEN $1 = 'approved' THEN 'approved' ELSE 'rejected' END,
             reviewer_id = $2, reviewed_at = now(), review_notes = $3
         WHERE partner_id = $4 AND review_status = 'pending'`,
        [parsed.decision, admin.id, parsed.notes, id]
      );

      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    await createNotification({
      userId: partner.owner_user_id,
      title: `Partner Application ${parsed.decision.toUpperCase()}`,
      body: `${partner.business_name}: ${parsed.notes}`,
      category: "partner",
      linkUrl: "/dashboard/partner",
    });

    await writeAuditLog({
      actorId: admin.id,
      action: `partner_${parsed.decision}`,
      entityType: "partner_profile",
      entityId: id,
      details: { notes: parsed.notes, verificationBadge: badge },
    });

    return jsonOk({ partnerId: id, approvalStatus: parsed.decision, verificationBadge: badge });
  } catch (err) {
    return handleApiError(err);
  }
}
