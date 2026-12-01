import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import { getBhumiAdminOverview } from "@/lib/repositories/vertical-admins";

export async function GET() {
  try {
    await requireVerticalAdmin("bhumi");
    const data = await getBhumiAdminOverview();
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}
