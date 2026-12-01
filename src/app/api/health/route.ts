import { handleApiError, jsonOk } from "@/lib/api/http";
import { getBackendMode, getLocalPg, queryOne } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const mode = getBackendMode();
    if (mode === "supabase") {
      const supabase = await createSupabaseServerClient();
      const [citiesRes, productsRes, propertiesRes] = await Promise.all([
        supabase
          .from("cities")
          .select("id", { count: "exact", head: true })
          .eq("is_operational", true),
        supabase
          .from("jewellery_products")
          .select("id", { count: "exact", head: true })
          .eq("is_published", true)
          .eq("is_active", true)
          .eq("listing_status", "published"),
        supabase
          .from("properties")
          .select("id", { count: "exact", head: true })
          .eq("listing_status", "published")
          .eq("is_active", true),
      ]);
      return jsonOk({
        status: "healthy",
        backendMode: mode,
        realPaymentsEnabled: process.env.NEXT_PUBLIC_ENABLE_REAL_PAYMENTS === "true",
        operationalCities: citiesRes.count ?? 0,
        publishedProducts: productsRes.count ?? 0,
        publishedProperties: propertiesRes.count ?? 0,
      });
    }

    const pg = await getLocalPg();
    await seedDatabase(pg);
    const counts = await queryOne<{ cities: string; products: string; properties: string }>(
      `SELECT
        (SELECT COUNT(*)::text FROM public.cities WHERE is_operational = true) AS cities,
        (SELECT COUNT(*)::text FROM public.jewellery_products WHERE is_published = true AND is_active = true AND listing_status = 'published') AS products,
        (SELECT COUNT(*)::text FROM public.properties WHERE listing_status = 'published' AND is_active = true) AS properties`
    );
    return jsonOk({
      status: "healthy",
      backendMode: mode,
      realPaymentsEnabled: process.env.NEXT_PUBLIC_ENABLE_REAL_PAYMENTS === "true",
      operationalCities: Number(counts?.cities ?? 0),
      publishedProducts: Number(counts?.products ?? 0),
      publishedProperties: Number(counts?.properties ?? 0),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
