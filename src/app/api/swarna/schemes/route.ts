import { handleApiError, jsonOk } from "@/lib/api/http";
import { listActiveGoldSchemes } from "@/lib/repositories/catalog";

export async function GET() {
  try {
    const schemes = await listActiveGoldSchemes();
    return jsonOk({ schemes });
  } catch (err) {
    return handleApiError(err);
  }
}
