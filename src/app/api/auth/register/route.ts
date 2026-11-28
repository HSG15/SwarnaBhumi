import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { registerCustomerAccount } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/services/audit";
import { registerSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`register:${ip}`, 10, 60_000);
    const body = await req.json();
    const parsed = registerSchema.parse(body);

    const user = await registerCustomerAccount(parsed);
    await writeAuditLog({
      actorId: user.id,
      action: "customer_registered",
      entityType: "profile",
      entityId: user.id,
      ipAddress: ip,
    });

    return jsonOk({ user }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
