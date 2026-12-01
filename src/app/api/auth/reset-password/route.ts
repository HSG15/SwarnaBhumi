import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { completeSupabasePasswordReset } from "@/lib/auth/session";
import { resetPasswordSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`reset-password:${ip}`, 10, 60_000);
    const body = await req.json();
    const parsed = resetPasswordSchema.parse(body);

    const result = await completeSupabasePasswordReset(parsed);
    return jsonOk({
      updated: result.updated,
      message: "Your password has been reset cleanly. You may now sign in.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
