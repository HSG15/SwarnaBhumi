import { handleApiError, jsonOk } from "@/lib/api/http";
import { listCurrentGoldRates } from "@/lib/repositories/catalog";

export async function GET() {
  try {
    const { currentRates, history } = await listCurrentGoldRates();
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
