import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { executeSql, queryOne } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { evaluatePropertyPublishCompliance } from "@/lib/services/compliance";

const listingReviewSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  documentReviewStatus: z
    .enum([
      "not_submitted",
      "documents_received",
      "under_review",
      "reviewed_with_notes",
      "legally_verified",
    ])
    .optional(),
  notes: z.string().trim().min(3).max(1000),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const admin = await requireRole(["admin"]);
    const { type, id } = await context.params;
    const body = await req.json();
    const parsed = listingReviewSchema.parse(body);

    if (type === "gold_shop") {
      const shop = await queryOne<{ id: string; partner_approval: string }>(
        `SELECT gs.id, pp.approval_status AS partner_approval
         FROM public.gold_shops gs
         JOIN public.partner_profiles pp ON pp.id = gs.partner_id
         WHERE gs.id = $1`,
        [id]
      );
      if (!shop) throw new HttpError(404, "Gold shop not found.");
      if (parsed.decision === "approved" && shop.partner_approval !== "approved") {
        throw new HttpError(400, "Parent partner account must be approved first.");
      }

      await executeSql(
        `UPDATE public.gold_shops
         SET is_published = $1,
             verification_status = CASE WHEN $1 THEN 'verified_seller' ELSE 'documents_received' END
         WHERE id = $2`,
        [parsed.decision === "approved", id]
      );
      await writeAuditLog({
        actorId: admin.id,
        action: `gold_shop_${parsed.decision}`,
        entityType: "gold_shop",
        entityId: id,
        details: { notes: parsed.notes },
      });
      return jsonOk({ published: parsed.decision === "approved" });
    }

    if (type === "jewellery_product") {
      await executeSql(
        `UPDATE public.jewellery_products
         SET verification_status = $1,
             is_published = $2
         WHERE id = $3`,
        [parsed.decision, parsed.decision === "approved", id]
      );
      await writeAuditLog({
        actorId: admin.id,
        action: `jewellery_product_${parsed.decision}`,
        entityType: "jewellery_product",
        entityId: id,
        details: { notes: parsed.notes },
      });
      return jsonOk({ status: parsed.decision });
    }

    if (type === "property") {
      const prop = await queryOne<{
        id: string;
        property_type: string;
        rera_applicable: boolean;
        rera_number: string | null;
        rera_valid_until: string | null;
        rera_exemption_note: string | null;
        document_review_status: string;
        partner_approval_status: string;
      }>(
        `SELECT p.*, pp.approval_status AS partner_approval_status
         FROM public.properties p
         JOIN public.partner_profiles pp ON pp.id = p.partner_id
         WHERE p.id = $1`,
        [id]
      );
      if (!prop) throw new HttpError(404, "Property not found.");

      const nextDocStatus = parsed.documentReviewStatus ?? prop.document_review_status;

      if (parsed.decision === "approved") {
        const compliance = evaluatePropertyPublishCompliance({
          propertyType: prop.property_type,
          reraApplicable: prop.rera_applicable,
          reraNumber: prop.rera_number,
          reraValidUntil: prop.rera_valid_until,
          reraExemptionNote: prop.rera_exemption_note,
          documentReviewStatus: nextDocStatus,
          partnerApprovalStatus: prop.partner_approval_status,
        });
        if (!compliance.allowedToPublish) {
          throw new HttpError(
            400,
            `Compliance Gate Blocked Publication: ${compliance.reasons.join(" ")}`,
            { reasons: compliance.reasons }
          );
        }
      }

      await executeSql(
        `UPDATE public.properties
         SET listing_status = $1,
             document_review_status = $2
         WHERE id = $3`,
        [parsed.decision === "approved" ? "published" : "rejected", nextDocStatus, id]
      );
      await writeAuditLog({
        actorId: admin.id,
        action: `property_${parsed.decision}`,
        entityType: "property",
        entityId: id,
        details: { notes: parsed.notes, documentReviewStatus: nextDocStatus },
      });
      return jsonOk({
        listingStatus: parsed.decision === "approved" ? "published" : "rejected",
        documentReviewStatus: nextDocStatus,
      });
    }

    throw new HttpError(400, "Unsupported listing type.");
  } catch (err) {
    return handleApiError(err);
  }
}
