import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { handleApiError, HttpError } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { getLocalUploadsRoot } from "@/lib/services/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const user = await requireAuth();
    const { path: segments } = await context.params;
    if (!segments || segments.length < 3) {
      throw new HttpError(400, "Invalid file path.");
    }

    const [bucket, ownerId] = segments;
    const isAdmin = user.roles.includes("admin");
    if (bucket !== "listing-media" && !isAdmin && ownerId !== user.id) {
      throw new HttpError(403, "Not authorized to read this private document.");
    }

    const root = path.resolve(getLocalUploadsRoot());
    const targetPath = path.resolve(root, ...segments);
    if (!targetPath.startsWith(root) || !fs.existsSync(targetPath)) {
      throw new HttpError(404, "File not found.");
    }

    const data = fs.readFileSync(targetPath);
    const ext = path.extname(targetPath).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : "image/jpeg";

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
