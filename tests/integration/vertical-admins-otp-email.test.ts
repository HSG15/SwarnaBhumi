import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { getLocalPg, queryRows, runWithRlsUser } from "@/lib/db/local-pg";
import { DEV_SEED_IDS, seedDatabase } from "@/lib/db/seed";
import { setEmailTransporterForTests } from "@/lib/services/email";

// Mock next/headers cookies() cleanly for API route handler integration tests
const mockCookieMap = new Map<string, string>();
import { vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieMap.get(name);
      return value ? { name, value } : undefined;
    },
    getAll: () =>
      Array.from(mockCookieMap.entries()).map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => {
      mockCookieMap.set(name, value);
    },
    delete: (name: string) => {
      mockCookieMap.delete(name);
    },
  }),
}));

import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { GET as swarnaOverviewGet } from "@/app/api/admin/swarna/overview/route";
import { POST as swarnaProductPost } from "@/app/api/admin/swarna/products/route";
import {
  DELETE as swarnaProductDelete,
  PATCH as swarnaProductPatch,
} from "@/app/api/admin/swarna/products/[id]/route";
import { GET as bhumiOverviewGet } from "@/app/api/admin/bhumi/overview/route";
import { POST as bhumiPropertyPost } from "@/app/api/admin/bhumi/properties/route";
import {
  DELETE as bhumiPropertyDelete,
  PATCH as bhumiPropertyPatch,
} from "@/app/api/admin/bhumi/properties/[id]/route";
import { POST as goldRatePost } from "@/app/api/admin/gold-rates/route";
import { POST as geoPost } from "@/app/api/admin/geography/route";
import { GET as publicSwarnaGet } from "@/app/api/swarna/products/route";
import { GET as publicBhumiGet } from "@/app/api/bhumi/properties/route";
import { POST as leadsPost } from "@/app/api/leads/route";

describe("Vertical Admin Isolation, Catalog Publishing Lifecycle & Brevo Email Logging", () => {
  it("enforces PostgreSQL RLS isolation between Swarna-Admin, Bhumi-Admin, and Customers", async () => {
    const pg = await getLocalPg("memory://");
    await seedDatabase(pg);

    // Swarna-Admin can see swarna leads, zero bhumi leads, and CANNOT write properties or cities
    const swarnaRls = await runWithRlsUser(pg, DEV_SEED_IDS.SWARNA_ADMIN_USER, async (tx) => {
      const leads = await tx.query<{ vertical: string }>(`SELECT vertical FROM public.leads`);
      return leads.rows;
    });
    expect(swarnaRls.length).toBeGreaterThanOrEqual(1);
    expect(swarnaRls.every((l) => l.vertical === "swarna")).toBe(true);

    await expect(
      runWithRlsUser(pg, DEV_SEED_IDS.SWARNA_ADMIN_USER, async (tx) => {
        await tx.query(
          `INSERT INTO public.properties (
             partner_id, title, slug, property_type, description,
             state_id, district_id, city_id, address_line, total_price_inr, area_sqft, price_per_sqft_inr
           ) VALUES ($1,'Unauth Prop','unauth-prop','residential_plot','Attempted breach description',
             $2,$3,$4,'Test Road',1000000,1000,1000)`,
          [
            DEV_SEED_IDS.PARTNER_BHUMI_1,
            DEV_SEED_IDS.ODISHA_STATE,
            DEV_SEED_IDS.ANGUL_DISTRICT,
            DEV_SEED_IDS.TALCHER_CITY,
          ]
        );
      })
    ).rejects.toThrow();

    // Bhumi-Admin can see bhumi leads, zero swarna leads, and CANNOT mutate gold_rate_history
    const bhumiRls = await runWithRlsUser(pg, DEV_SEED_IDS.BHUMI_ADMIN_USER, async (tx) => {
      const leads = await tx.query<{ vertical: string }>(`SELECT vertical FROM public.leads`);
      return leads.rows;
    });
    expect(bhumiRls.length).toBeGreaterThanOrEqual(1);
    expect(bhumiRls.every((l) => l.vertical === "bhumi")).toBe(true);

    await expect(
      runWithRlsUser(pg, DEV_SEED_IDS.BHUMI_ADMIN_USER, async (tx) => {
        await tx.query(
          `INSERT INTO public.gold_rate_history (purity, rate_per_gram_inr, source_name)
           VALUES ('22K', 999, 'Cross-vertical bypass attempt')`
        );
      })
    ).rejects.toThrow();
  });

  it("blocks public registration privilege escalation and enforces cross-vertical API isolation + Draft/Publish/Archive lifecycle", async () => {
    process.env.SWARNABHUMI_PGDATA_DIR = "memory://";
    mockCookieMap.clear();

    // 1. Registration requires Terms of Use & Privacy Policy acceptance and blocks privilege escalation
    const rejectedReg = await registerPost(
      new NextRequest("http://localhost:3000/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Privilege Test User",
          email: "priv.test@example.com",
          password: "StrongPassword123!",
          acceptedTerms: false,
        }),
      })
    );
    expect(rejectedReg.status).toBe(400);

    const regRes = await registerPost(
      new NextRequest("http://localhost:3000/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Privilege Test User",
          email: "priv.test@example.com",
          password: "StrongPassword123!",
          acceptedTerms: true,
          role: "swarna_admin", // malicious body param ignored
        }),
      })
    );
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    expect(regJson.data.user.roles).toEqual(["customer"]);

    // Customer cannot access Swarna-Admin or Bhumi-Admin overview
    expect((await swarnaOverviewGet()).status).toBe(403);
    expect((await bhumiOverviewGet()).status).toBe(403);
    await logoutPost();

    // 2. Sign in as Swarna-Admin: draft -> public hidden -> publish -> public visible -> archive -> public hidden
    const swLogin = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "swarna.admin@swarnabhumi.dev",
          password: "SwarnaBhumi@Dev2026",
        }),
      })
    );
    expect(swLogin.status).toBe(200);
    expect((await swarnaOverviewGet()).status).toBe(200);

    // Cross-vertical calls MUST fail with 403
    expect((await bhumiOverviewGet()).status).toBe(403);
    expect(
      (
        await geoPost(
          new NextRequest("http://localhost:3000/api/admin/geography", {
            method: "POST",
            body: JSON.stringify({
              kind: "locality",
              cityId: DEV_SEED_IDS.TALCHER_CITY,
              name: "Cross Attempt",
            }),
          })
        )
      ).status
    ).toBe(403);

    // Create draft Swarna product
    const draftProdRes = await swarnaProductPost(
      new NextRequest("http://localhost:3000/api/admin/swarna/products", {
        method: "POST",
        body: JSON.stringify({
          categoryId: "50000000-0000-4000-8000-000000000001",
          name: "Swarna Admin Exclusive Haram",
          purity: "22K",
          grossWeightG: 32,
          netGoldWeightG: 30,
          makingChargeType: "percentage",
          makingChargeValue: 8.5,
          listingStatus: "draft",
          stockStatus: "in_stock",
        }),
      })
    );
    expect(draftProdRes.status).toBe(201);
    const draftProdJson = await draftProdRes.json();
    const createdProdId = draftProdJson.data.product.id as string;

    // Draft is NOT visible in customer Swarna catalogue
    const beforePubJson = await publicSwarnaGet(
      new NextRequest("http://localhost:3000/api/swarna/products?q=Exclusive+Haram")
    ).then((r) => r.json());
    expect(beforePubJson.data.products.length).toBe(0);

    // Publish it
    const pubProdRes = await swarnaProductPatch(
      new NextRequest(`http://localhost:3000/api/admin/swarna/products/${createdProdId}`, {
        method: "PATCH",
        body: JSON.stringify({ listingStatus: "published" }),
      }),
      { params: Promise.resolve({ id: createdProdId }) }
    );
    expect(pubProdRes.status).toBe(200);

    // Immediately visible in customer Swarna catalogue
    const afterPubJson = await publicSwarnaGet(
      new NextRequest("http://localhost:3000/api/swarna/products?q=Exclusive+Haram")
    ).then((r) => r.json());
    expect(afterPubJson.data.products.length).toBe(1);
    expect(afterPubJson.data.products[0].id).toBe(createdProdId);

    // Archive it -> disappears again
    const archRes = await swarnaProductDelete(
      new NextRequest(`http://localhost:3000/api/admin/swarna/products/${createdProdId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: createdProdId }) }
    );
    expect(archRes.status).toBe(200);
    const afterArchJson = await publicSwarnaGet(
      new NextRequest("http://localhost:3000/api/swarna/products?q=Exclusive+Haram")
    ).then((r) => r.json());
    expect(afterArchJson.data.products.length).toBe(0);

    await logoutPost();

    // 3. Sign in as Bhumi-Admin
    const bhLogin = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "bhumi.admin@swarnabhumi.dev",
          password: "SwarnaBhumi@Dev2026",
        }),
      })
    );
    expect(bhLogin.status).toBe(200);
    expect((await bhumiOverviewGet()).status).toBe(200);

    // Cross-vertical calls MUST fail with 403
    expect((await swarnaOverviewGet()).status).toBe(403);
    expect(
      (
        await goldRatePost(
          new NextRequest("http://localhost:3000/api/admin/gold-rates", {
            method: "POST",
            body: JSON.stringify({
              sourceName: "Cross attempt",
              rates: [{ purity: "22K", ratePerGramInr: 7000 }],
            }),
          })
        )
      ).status
    ).toBe(403);

    // Create draft Bhumi property
    const draftPropRes = await bhumiPropertyPost(
      new NextRequest("http://localhost:3000/api/admin/bhumi/properties", {
        method: "POST",
        body: JSON.stringify({
          title: "Bhumi Admin Exclusive Villa Plot",
          propertyType: "residential_plot",
          description: "Clear Gharabari residential plot in Angul with 30ft wide access road.",
          stateId: DEV_SEED_IDS.ODISHA_STATE,
          districtId: DEV_SEED_IDS.ANGUL_DISTRICT,
          cityId: DEV_SEED_IDS.ANGUL_CITY,
          addressLine: "Amalapada Extension, Angul",
          totalPriceInr: 3200000,
          areaSqft: 2400,
          reraApplicable: false,
          reraExemptionNote: "Single resale residential plot below ORERA threshold.",
          listingStatus: "draft",
        }),
      })
    );
    expect(draftPropRes.status).toBe(201);
    const createdPropId = (await draftPropRes.json()).data.property.id as string;

    const bhumiBeforeJson = await publicBhumiGet(
      new NextRequest("http://localhost:3000/api/bhumi/properties?q=Exclusive+Villa+Plot")
    ).then((r) => r.json());
    expect(bhumiBeforeJson.data.properties.length).toBe(0);

    // Publish it
    await bhumiPropertyPatch(
      new NextRequest(`http://localhost:3000/api/admin/bhumi/properties/${createdPropId}`, {
        method: "PATCH",
        body: JSON.stringify({ listingStatus: "published" }),
      }),
      { params: Promise.resolve({ id: createdPropId }) }
    );

    const bhumiAfterJson = await publicBhumiGet(
      new NextRequest("http://localhost:3000/api/bhumi/properties?q=Exclusive+Villa+Plot")
    ).then((r) => r.json());
    expect(bhumiAfterJson.data.properties.length).toBe(1);

    // Archive it -> hidden again
    await bhumiPropertyDelete(
      new NextRequest(`http://localhost:3000/api/admin/bhumi/properties/${createdPropId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: createdPropId }) }
    );
    const bhumiAfterArchJson = await publicBhumiGet(
      new NextRequest("http://localhost:3000/api/bhumi/properties?q=Exclusive+Villa+Plot")
    ).then((r) => r.json());
    expect(bhumiAfterArchJson.data.properties.length).toBe(0);
  });

  it("logs Brevo email delivery attempts and never loses an enquiry if SMTP delivery fails", async () => {
    process.env.SWARNABHUMI_PGDATA_DIR = "memory://";
    mockCookieMap.clear();
    await getLocalPg("memory://").then((pg) => seedDatabase(pg));

    const sentMailCalls: Array<{ to: string; subject: string }> = [];
    setEmailTransporterForTests({
      sendMail: async (mail: { to: string; subject: string }) => {
        sentMailCalls.push({ to: String(mail.to), subject: String(mail.subject) });
        return { messageId: "mock-brevo-msg-001" };
      },
    } as never);

    try {
      const swEnquiryRes = await leadsPost(
        new NextRequest("http://localhost:3000/api/leads", {
          method: "POST",
          body: JSON.stringify({
            vertical: "swarna",
            customerName: "Ananya Patra",
            customerEmail: "ananya.emailtest@example.com",
            customerPhone: "+91-9437991122",
            jewelleryProductId: "b1000000-0000-4000-8000-000000000001",
            customerRequirements: "Interested in 22K bridal piece",
          }),
        })
      );
      expect(swEnquiryRes.status).toBe(201);
      // Should email customer AND swarna.admin@swarnabhumi.dev (NOT bhumi.admin)
      expect(sentMailCalls.some((m) => m.to === "ananya.emailtest@example.com")).toBe(true);
      expect(sentMailCalls.some((m) => m.to === "swarna.admin@swarnabhumi.dev")).toBe(true);
      expect(sentMailCalls.some((m) => m.to === "bhumi.admin@swarnabhumi.dev")).toBe(false);

      // Now simulate failing SMTP transport
      setEmailTransporterForTests({
        sendMail: async () => {
          throw new Error("Simulated Brevo SMTP 421 Temporary Failure");
        },
      } as never);

      const bhEnquiryRes = await leadsPost(
        new NextRequest("http://localhost:3000/api/leads", {
          method: "POST",
          body: JSON.stringify({
            vertical: "bhumi",
            customerName: "Bikash Panda",
            customerEmail: "bikash.failtest@example.com",
            customerPhone: "+91-9437882211",
            propertyId: "c1000000-0000-4000-8000-000000000001",
            customerRequirements: "Site visit enquiry even during SMTP outage",
          }),
        })
      );
      // Enquiry MUST STILL SUCCEED despite SMTP outage!
      expect(bhEnquiryRes.status).toBe(201);
      const logs = await queryRows<{ status: string; error_message: string; recipient_email: string }>(
        `SELECT status, error_message, recipient_email FROM public.email_logs
         WHERE recipient_email = 'bikash.failtest@example.com'`
      );
      expect(logs.length).toBeGreaterThanOrEqual(1);
      expect(logs[0]?.status).toBe("failed");
      expect(logs[0]?.error_message).toContain("Simulated Brevo SMTP 421");
    } finally {
      setEmailTransporterForTests(null);
    }
  });
});
