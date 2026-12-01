import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { verifySupabaseEmailOtp } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/services/audit";
import { sendWelcomeEmail } from "@/lib/services/email";
import { verifyOtpSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`otp-verify:${ip}`, 20, 60_000);
    const body = await req.json();
    const parsed = verifyOtpSchema.parse(body);

    const { user, newlyActivated } = await verifySupabaseEmailOtp(parsed);

    await writeAuditLog({
      actorId: user.id,
      action: parsed.type === "signup" ? "customer_otp_verified" : "user_otp_logged_in",
      entityType: "profile",
      entityId: user.id,
      ipAddress: ip,
    });

    if (newlyActivated || parsed.type === "signup") {
      await sendWelcomeEmail({
        to: user.email,
        fullName: user.fullName,
        userId: user.id,
      });
    }

    return jsonOk({ user, verified: true });
  } catch (err) {
    return handleApiError(err);
  }
}
