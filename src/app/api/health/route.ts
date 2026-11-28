import { handleApiError, jsonOk } from "@/lib/api/http";
import { getBackendMode, getLocalPg, queryOne } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";

export async function GET() {
  try {
    const mode = getBackendMode();
    if (mode === "local-pg") {
      const pg = await getLocalPg();
      await seedDatabase(pg);
      const counts = await queryOne<{ cities: string; products: string; properties: string }>(
        `SELECT
          (SELECT COUNT(*)::text FROM public.cities WHERE is_operational = true) AS cities,
          (SELECT COUNT(*)::text FROM public.jewellery_products WHERE is_published = true) AS products,
          (SELECT COUNT(*)::text FROM public.properties WHERE listing_status = 'published') AS properties`
      );
      return jsonOk({
        status: "healthy",
        backendMode: mode,
        realPaymentsEnabled: process.env.NEXT_PUBLIC_ENABLE_REAL_PAYMENTS === "true",
        operationalCities: Number(counts?.cities ?? 0),
        publishedProducts: Number(counts?.products ?? 0),
        publishedProperties: Number(counts?.properties ?? 0),
      });
    }
    return jsonOk({
      status: "healthy",
      backendMode: mode,
      realPaymentsEnabled: process.env.NEXT_PUBLIC_ENABLE_REAL_PAYMENTS === "true",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
