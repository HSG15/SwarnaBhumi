import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getLocalPg, queryOne } from "@/lib/db/local-pg";

const docSchema = z.object({
  documentType: z.string().trim().min(2).max(60),
  documentNumber: z.string().trim().max(80).optional().nullable(),
  filePath: z.string().trim().min(2).max(300),
  fileName: z.string().trim().min(2).max(160),
  mimeType: z.string().trim().min(3).max(80).default("application/pdf"),
  fileSizeBytes: z.number().int().positive().max(10_000_000).default(1024),
  expiryDate: z.string().optional().nullable(),
  propertyId: z.string().uuid().optional().nullable(),
  verificationLimitations: z.string().trim().max(400).optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const partner = await queryOne<{ id: string }>(
      `SELECT id FROM public.partner_profiles WHERE owner_user_id = $1`,
      [user.id]
    );
    if (!partner) {
      throw new HttpError(403, "Only registered partners can submit compliance documents.");
    }

    const body = await req.json();
    const parsed = docSchema.parse(body);
    const docId = randomUUID();
    const pg = await getLocalPg();

    if (parsed.propertyId) {
      const prop = await queryOne<{ id: string }>(
        `SELECT id FROM public.properties WHERE id = $1 AND partner_id = $2`,
        [parsed.propertyId, partner.id]
      );
      if (!prop) throw new HttpError(403, "Property not found or not owned by your partner account.");

      await pg.query(
        `INSERT INTO public.property_documents (id, property_id, document_type, file_path, file_name, review_status, expiry_date, verification_limitations)
         VALUES ($1,$2,$3,$4,$5,'pending',$6,$7)`,
        [
          docId,
          parsed.propertyId,
          parsed.documentType,
          parsed.filePath,
          parsed.fileName,
          parsed.expiryDate ?? null,
          parsed.verificationLimitations ?? "Submitted by seller; pending SwarnaBhumi document review.",
        ]
      );
      await pg.query(
        `UPDATE public.properties SET document_review_status = 'documents_received' WHERE id = $1 AND document_review_status = 'not_submitted'`,
        [parsed.propertyId]
      );
      return jsonOk({ id: docId, scope: "property" }, 201);
    }

    await pg.query(
      `INSERT INTO public.partner_documents (id, partner_id, document_type, document_number, file_path, file_name, mime_type, file_size_bytes, expiry_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        docId,
        partner.id,
        parsed.documentType,
        parsed.documentNumber ?? null,
        parsed.filePath,
        parsed.fileName,
        parsed.mimeType,
        parsed.fileSizeBytes,
        parsed.expiryDate ?? null,
      ]
    );
    await pg.query(
      `UPDATE public.partner_profiles SET verification_badge = 'documents_received' WHERE id = $1 AND verification_badge = 'unverified'`,
      [partner.id]
    );

    return jsonOk({ id: docId, scope: "partner" }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
