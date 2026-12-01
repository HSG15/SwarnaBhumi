import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { listPublishedBhumiProperties } from "@/lib/repositories/catalog";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const properties = await listPublishedBhumiProperties({
      districtId: sp.get("districtId"),
      cityId: sp.get("cityId"),
      localityId: sp.get("localityId"),
      propertyType: sp.get("propertyType"),
      minPrice: Number(sp.get("minPrice") || 0),
      maxPrice: Number(sp.get("maxPrice") || 0),
      minArea: Number(sp.get("minArea") || 0),
      sellerType: sp.get("sellerType"),
      q: sp.get("q"),
    });
    return jsonOk({ properties });
  } catch (err) {
    return handleApiError(err);
  }
}
