import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import {
  createSwarnaAdminCategory,
  toggleSwarnaCategoryStatus,
} from "@/lib/repositories/vertical-admins";
import { swarnaCategorySchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireVerticalAdmin("swarna");
    const body = await req.json();
    const parsed = swarnaCategorySchema.parse(body);
    const category = await createSwarnaAdminCategory(actor, parsed);
    return jsonOk({ category }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireVerticalAdmin("swarna");
    const body = await req.json();
    const parsed = z.object({ id: z.string().uuid(), isActive: z.boolean() }).parse(body);
    const category = await toggleSwarnaCategoryStatus(actor, parsed.id, parsed.isActive);
    return jsonOk({ category });
  } catch (err) {
    return handleApiError(err);
  }
}
