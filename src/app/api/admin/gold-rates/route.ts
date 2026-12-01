import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireVerticalAdmin } from "@/lib/auth/session";
import { getBackendMode, getLocalPg } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { goldRateUpdateSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const admin = await requireVerticalAdmin("swarna");
    const body = await req.json();
    const parsed = goldRateUpdateSchema.parse(body);

    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      for (const r of parsed.rates) {
        await supabase
          .from("gold_rate_history")
          .update({ is_current: false })
          .eq("purity", r.purity)
          .eq("is_current", true);
        const { error } = await supabase.from("gold_rate_history").insert({
          purity: r.purity,
          rate_per_gram_inr: r.ratePerGramInr,
          source_name: parsed.sourceName,
          source_note: parsed.sourceNote ?? null,
          is_current: true,
          updated_by: admin.id,
        });
        if (error) throw error;
      }
    } else {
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
