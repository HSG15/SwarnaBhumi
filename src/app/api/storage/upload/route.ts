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
    const rawVertical = (formData.get("vertical") as string) || "";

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

    const isAdmin = user.roles.includes("admin");
    const isSwarnaAdmin = user.roles.includes("swarna_admin") || isAdmin;
    const isBhumiAdmin = user.roles.includes("bhumi_admin") || isAdmin;
    const isGoldPartner = user.roles.includes("gold_partner");
    const isPropertyPartner = user.roles.includes("property_partner");

    let resolvedVertical: "swarna" | "bhumi" | undefined;
    if (bucket === "listing-media") {
      if (rawVertical === "swarna") {
        if (!isSwarnaAdmin && !isGoldPartner) {
          throw new HttpError(403, "Only Swarna-Admin or Gold Partners may upload Swarna media.");
        }
        resolvedVertical = "swarna";
      } else if (rawVertical === "bhumi") {
        if (!isBhumiAdmin && !isPropertyPartner) {
          throw new HttpError(403, "Only Bhumi-Admin or Property Partners may upload Bhumi media.");
        }
        resolvedVertical = "bhumi";
      } else {
        if (!isSwarnaAdmin && !isBhumiAdmin && !isGoldPartner && !isPropertyPartner) {
          throw new HttpError(403, "Customers cannot upload marketplace listing media.");
        }
        resolvedVertical =
          isSwarnaAdmin || isGoldPartner ? "swarna" : "bhumi";
      }
    } else if (bucket === "property-documents") {
      if (!isBhumiAdmin && !isPropertyPartner) {
        throw new HttpError(403, "Not authorized to upload property documents.");
      }
    } else if (bucket === "partner-documents") {
      if (!isAdmin && !isSwarnaAdmin && !isBhumiAdmin && !isGoldPartner && !isPropertyPartner && !user.roles.includes("customer")) {
        throw new HttpError(403, "Not authorized to upload partner documents.");
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const saved = await saveValidatedUpload({
      bucket,
      ownerId: user.id,
      vertical: resolvedVertical,
      fileName: file.name,
      mimeType: file.type,
      buffer,
    });

    return jsonOk(saved, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
