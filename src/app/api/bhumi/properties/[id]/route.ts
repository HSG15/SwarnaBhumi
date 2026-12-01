import { NextRequest } from "next/server";
import { handleApiError, jsonError, jsonOk } from "@/lib/api/http";
import { getPublishedBhumiPropertyDetail } from "@/lib/repositories/catalog";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const detail = await getPublishedBhumiPropertyDetail(id);
    if (!detail) {
      return jsonError(404, "Property listing not found.");
    }
    return jsonOk({
      property: {
        ...detail.property,
        amenities: detail.amenities,
      },
      documentSummaries: detail.docs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
