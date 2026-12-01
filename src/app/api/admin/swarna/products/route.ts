import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import { createSwarnaAdminProduct } from "@/lib/repositories/vertical-admins";
import { swarnaAdminProductSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireVerticalAdmin("swarna");
    const body = await req.json();
    const parsed = swarnaAdminProductSchema.parse(body);
    const product = await createSwarnaAdminProduct(actor, parsed);
    return jsonOk({ product }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
