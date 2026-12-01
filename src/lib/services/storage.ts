import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { HttpError } from "@/lib/api/http";
import { getBackendMode } from "@/lib/db/local-pg";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const ALLOWED_MIME_TYPES = new Map<string, string[]>([
  ["application/pdf", [".pdf"]],
  ["image/jpeg", [".jpg", ".jpeg"]],
  ["image/png", [".png"]],
  ["image/webp", [".webp"]],
]);

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 4) return false;
  if (mimeType === "application/pdf") {
    return buf.subarray(0, 4).toString("ascii") === "%PDF";
  }
  if (mimeType === "image/png") {
    return (
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    );
  }
  if (mimeType === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function validateUploadFile(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}) {
  const ext = path.extname(params.fileName).toLowerCase();
  const allowedExts = ALLOWED_MIME_TYPES.get(params.mimeType);
  if (!allowedExts || !allowedExts.includes(ext)) {
    throw new HttpError(
      400,
      "Unsupported file type. Only PDF, JPG, PNG, and WEBP files are allowed."
    );
  }
  if (params.buffer.byteLength <= 0 || params.buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new HttpError(400, "File size must be between 1 byte and 5 MB.");
  }
  if (!matchesMagicBytes(params.buffer, params.mimeType)) {
    throw new HttpError(
      400,
      "File content signature does not match declared MIME type."
    );
  }
}

export function getLocalUploadsRoot(): string {
  const defaultDir = process.env.VERCEL ? "/tmp/swarnabhumi-uploads" : ".data/uploads";
  const configured = process.env.SWARNABHUMI_UPLOADS_DIR || defaultDir;
  return path.isAbsolute(configured)
    ? configured
    : path.join(process.cwd(), configured);
}

export async function saveValidatedUpload(params: {
  bucket: "partner-documents" | "property-documents" | "listing-media";
  ownerId: string;
  vertical?: "swarna" | "bhumi";
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ storagePath: string; publicUrl: string; safeFileName: string; sizeBytes: number }> {
  validateUploadFile({
    fileName: params.fileName,
    mimeType: params.mimeType,
    buffer: params.buffer,
  });

  const ext = path.extname(params.fileName).toLowerCase();
  const safeBase = path
    .basename(params.fileName, ext)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 60);
  const safeFileName = `${safeBase || "file"}${ext}`;
  const prefix = params.vertical ? `${params.vertical}/${params.ownerId}` : params.ownerId;
  const relativePath = `${prefix}/${randomUUID()}_${safeFileName}`;
  const objectKey = `${params.bucket}/${relativePath}`;

  if (getBackendMode() === "supabase") {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.storage
      .from(params.bucket)
      .upload(relativePath, params.buffer, {
        contentType: params.mimeType,
        upsert: false,
      });
    if (error) {
      throw new HttpError(500, `Storage upload failed: ${error.message}`);
    }
    let publicUrl = `/api/storage/${objectKey}`;
    if (params.bucket === "listing-media") {
      const { data } = admin.storage.from(params.bucket).getPublicUrl(relativePath);
      if (data?.publicUrl) {
        publicUrl = data.publicUrl;
      }
    }
    return {
      storagePath: publicUrl,
      publicUrl,
      safeFileName,
      sizeBytes: params.buffer.byteLength,
    };
  }

  const root = getLocalUploadsRoot();
  const absPath = path.resolve(root, objectKey);
  if (!absPath.startsWith(path.resolve(root))) {
    throw new HttpError(400, "Invalid upload path.");
  }
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, params.buffer);

  const localUrl = `/api/storage/${objectKey}`;
  return {
    storagePath: localUrl,
    publicUrl: localUrl,
    safeFileName,
    sizeBytes: params.buffer.byteLength,
  };
}
