import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { listPublishedSwarnaProducts } from "@/lib/repositories/catalog";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const result = await listPublishedSwarnaProducts({
      cityId: sp.get("cityId"),
      category: sp.get("category"),
      purity: sp.get("purity"),
      q: sp.get("q"),
      minWeight: Number(sp.get("minWeight") || 0),
      maxWeight: Number(sp.get("maxWeight") || 0),
      maxBudget: Number(sp.get("maxBudget") || 0),
      shopId: sp.get("shopId"),
    });
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
