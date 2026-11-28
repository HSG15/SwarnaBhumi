import { NextRequest } from "next/server";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { saveValidatedUpload } from "@/lib/services/storage";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const formData = await req.formData();
    const file = formData.get("file");
    const bucket = (formData.get("bucket") as string) || "partner-documents";

    if (!(file instanceof File)) {
      throw new HttpError(400, "Missing file in upload payload.");
    }
    if (
      bucket !== "partner-documents" &&
      bucket !== "property-documents" &&
      bucket !== "listing-media"
    ) {
      throw new HttpError(400, "Invalid storage bucket.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const saved = await saveValidatedUpload({
      bucket,
      ownerId: user.id,
      fileName: file.name,
      mimeType: file.type,
      buffer,
    });

    return jsonOk(saved, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
