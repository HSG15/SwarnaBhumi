import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireRole } from "@/lib/auth/session";
import { getLocalPg } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { goldRateUpdateSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRole(["admin"]);
    const body = await req.json();
    const parsed = goldRateUpdateSchema.parse(body);

    const pg = await getLocalPg();
    await pg.exec("BEGIN");
    try {
      for (const r of parsed.rates) {
        await pg.query(
          `UPDATE public.gold_rate_history SET is_current = false WHERE purity = $1 AND is_current = true`,
          [r.purity]
        );
        await pg.query(
          `INSERT INTO public.gold_rate_history (purity, rate_per_gram_inr, source_name, source_note, is_current, updated_by)
           VALUES ($1, $2, $3, $4, true, $5)`,
          [r.purity, r.ratePerGramInr, parsed.sourceName, parsed.sourceNote ?? null, admin.id]
        );
      }
      await pg.exec("COMMIT");
    } catch (err) {
      await pg.exec("ROLLBACK");
      throw err;
    }

    await writeAuditLog({
      actorId: admin.id,
      action: "gold_rates_updated",
      entityType: "gold_rate_history",
      entityId: "current",
      details: { rates: parsed.rates, sourceName: parsed.sourceName },
    });

    return jsonOk({ updated: true, rates: parsed.rates });
  } catch (err) {
    return handleApiError(err);
  }
}
