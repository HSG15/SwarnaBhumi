import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import { createBhumiAdminProperty } from "@/lib/repositories/vertical-admins";
import { bhumiAdminPropertySchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireVerticalAdmin("bhumi");
    const body = await req.json();
    const parsed = bhumiAdminPropertySchema.parse(body);
    const property = await createBhumiAdminProperty(actor, parsed);
    return jsonOk({ property }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
