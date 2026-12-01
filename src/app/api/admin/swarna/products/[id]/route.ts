import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import { updateSwarnaAdminProduct } from "@/lib/repositories/vertical-admins";
import { swarnaAdminProductPatchSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireVerticalAdmin("swarna");
    const { id } = await context.params;
    const body = await req.json();
    const parsed = swarnaAdminProductPatchSchema.parse(body);
    const product = await updateSwarnaAdminProduct(actor, id, parsed);
    return jsonOk({ product });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireVerticalAdmin("swarna");
    const { id } = await context.params;
    const product = await updateSwarnaAdminProduct(actor, id, {
      listingStatus: "archived",
      isActive: false,
    });
    return jsonOk({ archived: true, product });
  } catch (err) {
    return handleApiError(err);
  }
}
