import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { requestSupabasePasswordReset } from "@/lib/auth/session";
import { forgotPasswordSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`forgot-password:${ip}`, 10, 60_000);
    const body = await req.json();
    const parsed = forgotPasswordSchema.parse(body);

    const result = await requestSupabasePasswordReset(parsed.email);
    return jsonOk({
      sent: true,
      cooldownSeconds: result.cooldownSeconds,
      message:
        "If an account exists for that email address, password reset instructions and an 8-digit recovery code have been sent.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
