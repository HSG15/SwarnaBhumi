import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { sendSupabaseEmailOtp } from "@/lib/auth/session";
import { sendOtpSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`otp-send:${ip}`, 15, 60_000);
    const body = await req.json();
    const parsed = sendOtpSchema.parse(body);

    const result = await sendSupabaseEmailOtp(parsed);
    return jsonOk({
      sent: true,
      email: result.email,
      otpType: result.otpType,
      cooldownSeconds: result.cooldownSeconds,
      message: "An 8-digit verification code has been sent via Supabase Auth & Brevo SMTP.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
