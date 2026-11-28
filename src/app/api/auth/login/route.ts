import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { authenticateWithPassword } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/services/audit";
import { loginSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`login:${ip}`, 20, 60_000);
    const body = await req.json();
    const parsed = loginSchema.parse(body);

    const user = await authenticateWithPassword(parsed.email, parsed.password);
    await writeAuditLog({
      actorId: user.id,
      action: "user_logged_in",
      entityType: "profile",
      entityId: user.id,
      ipAddress: ip,
    });

    return jsonOk({ user });
  } catch (err) {
    return handleApiError(err);
  }
}
