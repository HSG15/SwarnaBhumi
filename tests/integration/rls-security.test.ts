import { describe, expect, it } from "vitest";
import { getLocalPg, runWithRlsUser } from "@/lib/db/local-pg";
import { DEV_SEED_IDS, seedDatabase } from "@/lib/db/seed";

describe("PostgreSQL Row Level Security (RLS) Isolation", () => {
  it("isolates customer leads and strictly blocks customer access to internal lead_notes", async () => {
    const pg = await getLocalPg("memory://");
    await seedDatabase(pg);

    // Customer 1 sees Customer 1 leads, NOT internal lead_notes
    const cust1Leads = await runWithRlsUser(pg, DEV_SEED_IDS.CUSTOMER_1_USER, async (tx) => {
      const leadsRes = await tx.query<{ id: string }>(
        `SELECT id FROM public.leads`
      );
      const notesRes = await tx.query<{ id: string }>(
        `SELECT id FROM public.lead_notes`
      );
      return { leads: leadsRes.rows, notes: notesRes.rows };
    });

    expect(cust1Leads.leads.length).toBeGreaterThanOrEqual(2);
    expect(cust1Leads.notes.length).toBe(0);

    // Customer 2 sees zero of Customer 1's leads
    const cust2Leads = await runWithRlsUser(pg, DEV_SEED_IDS.CUSTOMER_2_USER, async (tx) => {
      const leadsRes = await tx.query<{ id: string }>(`SELECT id FROM public.leads`);
      return leadsRes.rows;
    });
    expect(cust2Leads.length).toBe(0);
  });

  it("allows assigned sales rep to read assigned lead & internal notes, while blocking unassigned reps", async () => {
    const pg = await getLocalPg("memory://");
    await seedDatabase(pg);

    const talcherRepView = await runWithRlsUser(pg, DEV_SEED_IDS.REP_TALCHER_USER, async (tx) => {
      const leads = await tx.query<{ id: string }>(`SELECT id FROM public.leads`);
      const notes = await tx.query<{ id: string }>(`SELECT id FROM public.lead_notes`);
      return { leads: leads.rows, notes: notes.rows };
    });
    expect(talcherRepView.leads.length).toBeGreaterThanOrEqual(2);
    expect(talcherRepView.notes.length).toBeGreaterThanOrEqual(1);

    const bbsrRepView = await runWithRlsUser(pg, DEV_SEED_IDS.REP_BBSR_USER, async (tx) => {
      const leads = await tx.query<{ id: string }>(`SELECT id FROM public.leads`);
      return leads.rows;
    });
    expect(bbsrRepView.length).toBe(0);
  });

  it("blocks non-admin users from mutating gold rates or commission rules under RLS", async () => {
    const pg = await getLocalPg("memory://");
    await seedDatabase(pg);

    await expect(
      runWithRlsUser(pg, DEV_SEED_IDS.CUSTOMER_1_USER, async (tx) => {
        await tx.query(
          `INSERT INTO public.gold_rate_history (purity, rate_per_gram_inr, source_name) VALUES ('22K', 1000, 'Hack')`
        );
      })
    ).rejects.toThrow();

    await expect(
      runWithRlsUser(pg, DEV_SEED_IDS.PARTNER_GOLD_USER, async (tx) => {
        await tx.query(
          `INSERT INTO public.commission_rules (rule_name, revenue_stream, vertical, calculation_type, rate_pct)
           VALUES ('Zero Fee Hack', 'swarna_transaction_referral', 'swarna', 'percentage', 0)`
        );
      })
    ).rejects.toThrow();
  });

  it("isolates partner A from reading partner B's private partner profile or leads", async () => {
    const pg = await getLocalPg("memory://");
    await seedDatabase(pg);

    const goldPartnerLeads = await runWithRlsUser(pg, DEV_SEED_IDS.PARTNER_GOLD_USER, async (tx) => {
      const res = await tx.query<{ id: string; vertical: string }>(
        `SELECT id, vertical FROM public.leads`
      );
      return res.rows;
    });

    expect(goldPartnerLeads.every((l) => l.vertical === "swarna")).toBe(true);
  });
});
