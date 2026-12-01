import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { resendSupabaseEmailOtp } from "@/lib/auth/session";
import { resendOtpSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`otp-resend:${ip}`, 10, 60_000);
    const body = await req.json();
    const parsed = resendOtpSchema.parse(body);

    const result = await resendSupabaseEmailOtp(parsed);
    return jsonOk({
      resent: true,
      email: result.email,
      cooldownSeconds: result.cooldownSeconds,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
