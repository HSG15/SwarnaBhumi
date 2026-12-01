import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import {
  createSwarnaAdminScheme,
  toggleSwarnaSchemeStatus,
} from "@/lib/repositories/vertical-admins";
import { swarnaSchemeSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireVerticalAdmin("swarna");
    const body = await req.json();
    const parsed = swarnaSchemeSchema.parse(body);
    const scheme = await createSwarnaAdminScheme(actor, parsed);
    return jsonOk({ scheme }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireVerticalAdmin("swarna");
    const body = await req.json();
    const parsed = z.object({ id: z.string().uuid(), isActive: z.boolean() }).parse(body);
    const scheme = await toggleSwarnaSchemeStatus(actor, parsed.id, parsed.isActive);
    return jsonOk({ scheme });
  } catch (err) {
    return handleApiError(err);
  }
}
