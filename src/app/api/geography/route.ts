import { handleApiError, jsonOk } from "@/lib/api/http";
import { listGeographyHierarchy } from "@/lib/repositories/catalog";

export async function GET() {
  try {
    const data = await listGeographyHierarchy();
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}
