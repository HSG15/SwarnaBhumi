import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import { updateBhumiAdminProperty } from "@/lib/repositories/vertical-admins";
import { bhumiAdminPropertyPatchSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireVerticalAdmin("bhumi");
    const { id } = await context.params;
    const body = await req.json();
    const parsed = bhumiAdminPropertyPatchSchema.parse(body);
    const property = await updateBhumiAdminProperty(actor, id, parsed);
    return jsonOk({ property });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireVerticalAdmin("bhumi");
    const { id } = await context.params;
    const property = await updateBhumiAdminProperty(actor, id, {
      listingStatus: "archived",
      availabilityStatus: "inactive",
      isActive: false,
    });
    return jsonOk({ archived: true, property });
  } catch (err) {
    return handleApiError(err);
  }
}
