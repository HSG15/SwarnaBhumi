import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import { executeSql, getBackendMode, queryOne } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { evaluatePropertyPublishCompliance } from "@/lib/services/compliance";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
    const { type, id } = await context.params;
    const body = await req.json();
    const parsed = listingReviewSchema.parse(body);

    if (type === "gold_shop") {
      const admin = await requireVerticalAdmin("swarna");
      if (getBackendMode() === "supabase") {
        const supabase = await createSupabaseServerClient();
        const { data: shop } = await supabase
          .from("gold_shops")
          .select("id, partner_profiles(approval_status)")
          .eq("id", id)
          .maybeSingle();
        if (!shop) throw new HttpError(404, "Gold shop not found.");
        const ppStatus = String(
          ((shop.partner_profiles as unknown as Record<string, unknown>) ?? {}).approval_status ?? ""
        );
        if (parsed.decision === "approved" && ppStatus !== "approved") {
          throw new HttpError(400, "Parent partner account must be approved first.");
        }
        await supabase
          .from("gold_shops")
          .update({
            is_published: parsed.decision === "approved",
            verification_status:
              parsed.decision === "approved" ? "verified_seller" : "documents_received",
          })
          .eq("id", id);
      } else {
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
      }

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
      const admin = await requireVerticalAdmin("swarna");
      const nextListingStatus = parsed.decision === "approved" ? "published" : "draft";
      if (getBackendMode() === "supabase") {
        const supabase = await createSupabaseServerClient();
        await supabase
          .from("jewellery_products")
          .update({
            verification_status: parsed.decision,
            is_published: parsed.decision === "approved",
            listing_status: nextListingStatus,
            is_active: true,
          })
          .eq("id", id);
      } else {
        await executeSql(
          `UPDATE public.jewellery_products
           SET verification_status = $1,
               is_published = $2,
               listing_status = $3,
               is_active = true
           WHERE id = $4`,
          [parsed.decision, parsed.decision === "approved", nextListingStatus, id]
        );
      }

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
      const admin = await requireVerticalAdmin("bhumi");
      let prop: {
        id: string;
        property_type: string;
        rera_applicable: boolean;
        rera_number: string | null;
        rera_valid_until: string | null;
        rera_exemption_note: string | null;
        document_review_status: string;
        partner_approval_status: string;
      } | null = null;

      if (getBackendMode() === "supabase") {
        const supabase = await createSupabaseServerClient();
        const { data } = await supabase
          .from("properties")
          .select("*, partner_profiles(approval_status)")
          .eq("id", id)
          .maybeSingle();
        if (data) {
          prop = {
            id: String(data.id),
            property_type: String(data.property_type),
            rera_applicable: Boolean(data.rera_applicable),
            rera_number: data.rera_number as string | null,
            rera_valid_until: data.rera_valid_until as string | null,
            rera_exemption_note: data.rera_exemption_note as string | null,
            document_review_status: String(data.document_review_status),
            partner_approval_status: String(
              ((data.partner_profiles as Record<string, unknown>) ?? {}).approval_status ?? ""
            ),
          };
        }
      } else {
        prop = await queryOne(
          `SELECT p.*, pp.approval_status AS partner_approval_status
           FROM public.properties p
           JOIN public.partner_profiles pp ON pp.id = p.partner_id
           WHERE p.id = $1`,
          [id]
        );
      }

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

      const nextListingStatus = parsed.decision === "approved" ? "published" : "rejected";
      if (getBackendMode() === "supabase") {
        const supabase = await createSupabaseServerClient();
        await supabase
          .from("properties")
          .update({
            listing_status: nextListingStatus,
            document_review_status: nextDocStatus,
            is_active: parsed.decision === "approved",
          })
          .eq("id", id);
      } else {
        await executeSql(
          `UPDATE public.properties
           SET listing_status = $1,
               document_review_status = $2,
               is_active = $3
           WHERE id = $4`,
          [nextListingStatus, nextDocStatus, parsed.decision === "approved", id]
        );
      }

      await writeAuditLog({
        actorId: admin.id,
        action: `property_${parsed.decision}`,
        entityType: "property",
        entityId: id,
        details: { notes: parsed.notes, documentReviewStatus: nextDocStatus },
      });
      return jsonOk({
        listingStatus: nextListingStatus,
        documentReviewStatus: nextDocStatus,
      });
    }

    throw new HttpError(400, "Unsupported listing type.");
  } catch (err) {
    return handleApiError(err);
  }
}
