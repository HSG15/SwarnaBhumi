import { NextRequest } from "next/server";
import { handleApiError, jsonError, jsonOk } from "@/lib/api/http";
import { getPublishedSwarnaProductDetail } from "@/lib/repositories/catalog";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const detail = await getPublishedSwarnaProductDetail(id);
    if (!detail) {
      return jsonError(404, "Jewellery product not found.");
    }
    return jsonOk({
      ...detail,
      bisVerificationInfo: {
        note: "Customers can independently verify BIS 6-digit alphanumeric HUID codes via the official BIS Care app or bis.gov.in before purchase. Final GST invoice is issued directly by the partner jeweller.",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
