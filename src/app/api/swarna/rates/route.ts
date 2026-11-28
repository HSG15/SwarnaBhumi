import { handleApiError, jsonOk } from "@/lib/api/http";
import { getLocalPg, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";

export async function GET() {
  try {
    const pg = await getLocalPg();
    await seedDatabase(pg);

    const currentRates = await queryRows(
      `SELECT id, purity, rate_per_gram_inr, source_name, source_note, effective_date, created_at
       FROM public.gold_rate_history
       WHERE is_current = true
       ORDER BY CASE purity WHEN '24K' THEN 1 WHEN '22K' THEN 2 ELSE 3 END`
    );

    const history = await queryRows(
      `SELECT id, purity, rate_per_gram_inr, source_name, effective_date, created_at
       FROM public.gold_rate_history
       ORDER BY created_at DESC
       LIMIT 30`
    );

    return jsonOk({
      currentRates,
      history,
      disclaimer:
        "Indicative reference rates managed by SwarnaBhumi admin desk. Final product billing follows the partner jeweller's showroom invoice.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
