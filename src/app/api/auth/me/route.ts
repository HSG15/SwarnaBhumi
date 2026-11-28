import { handleApiError, jsonOk } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/session";

export async function GET() {
  try {
    const user = await getSessionUser();
    return jsonOk({ user });
  } catch (err) {
    return handleApiError(err);
  }
}
