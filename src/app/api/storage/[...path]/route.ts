import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { handleApiError, HttpError } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getBackendMode } from "@/lib/db/local-pg";
import { getLocalUploadsRoot } from "@/lib/services/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    if (!segments || segments.length < 2) {
      throw new HttpError(400, "Invalid file path.");
    }

    const [bucket, ...rest] = segments;
    if (
      bucket !== "listing-media" &&
      bucket !== "partner-documents" &&
      bucket !== "property-documents"
    ) {
      throw new HttpError(400, "Invalid storage bucket.");
    }

    if (bucket !== "listing-media") {
      const user = await requireAuth();
      const ownerId = rest[0];
      const isSuperAdmin = user.roles.includes("admin");
      const isBhumiDocAdmin =
        bucket === "property-documents" && user.roles.includes("bhumi_admin");
      const isPartnerAdmin =
        bucket === "partner-documents" &&
        (user.roles.includes("swarna_admin") || user.roles.includes("bhumi_admin"));
      if (!isSuperAdmin && !isBhumiDocAdmin && !isPartnerAdmin && ownerId !== user.id) {
        throw new HttpError(403, "Not authorized to read this private document.");
      }
    }

    const relativeKey = rest.join("/");
    const ext = path.extname(relativeKey).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : "image/jpeg";

    if (getBackendMode() === "supabase") {
      const admin = createSupabaseAdminClient();
      const { data, error } = await admin.storage.from(bucket).download(relativeKey);
      if (error || !data) {
        throw new HttpError(404, "File not found in storage.");
      }
      const buffer = Buffer.from(await data.arrayBuffer());
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": bucket === "listing-media" ? "public, max-age=3600" : "private, max-age=300",
        },
      });
    }

    const root = path.resolve(getLocalUploadsRoot());
    const targetPath = path.resolve(root, ...segments);
    if (!targetPath.startsWith(root) || !fs.existsSync(targetPath)) {
      throw new HttpError(404, "File not found.");
    }

    const data = fs.readFileSync(targetPath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": bucket === "listing-media" ? "public, max-age=3600" : "private, max-age=300",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
