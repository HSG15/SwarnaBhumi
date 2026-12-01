import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { registerCustomerAccount } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/services/audit";
import { sendWelcomeEmail } from "@/lib/services/email";
import { registerSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`register:${ip}`, 10, 60_000);
    const body = await req.json();
    const parsed = registerSchema.parse(body);

    const result = await registerCustomerAccount(parsed);

    if (result.user) {
      await writeAuditLog({
        actorId: result.user.id,
        action: "customer_registered",
        entityType: "profile",
        entityId: result.user.id,
        ipAddress: ip,
      });
      if (result.newlyActivated) {
        await sendWelcomeEmail({
          to: result.user.email,
          fullName: result.user.fullName,
          userId: result.user.id,
        });
      }
    }

    return jsonOk(
      {
        user: result.user,
        requiresOtpVerification: result.requiresOtpVerification,
        email: result.email,
        cooldownSeconds: result.cooldownSeconds,
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
