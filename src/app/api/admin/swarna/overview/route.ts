import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import { getSwarnaAdminOverview } from "@/lib/repositories/vertical-admins";

export async function GET() {
  try {
    await requireVerticalAdmin("swarna");
    const data = await getSwarnaAdminOverview();
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}
