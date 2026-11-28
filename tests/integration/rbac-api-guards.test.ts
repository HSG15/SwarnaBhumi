import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Mock next/headers cookies() so route handlers can be exercised directly in Vitest
const mockCookieMap = new Map<string, string>();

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
import { GET as adminOverviewGet } from "@/app/api/admin/overview/route";
import { POST as goldRatePost } from "@/app/api/admin/gold-rates/route";
import { PATCH as auditSettingsPatch } from "@/app/api/admin/audit-logs/route";
import { GET as leadsGet } from "@/app/api/leads/route";
import { GET as leadDetailGet } from "@/app/api/leads/[id]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth/crypto";

describe("Server-Side API RBAC & Cross-Tenant Authorization", () => {
  it("rejects unauthenticated access to protected admin and CRM routes with 401", async () => {
    process.env.SWARNABHUMI_PGDATA_DIR = "memory://";
    mockCookieMap.clear();

    const adminRes = await adminOverviewGet();
    expect(adminRes.status).toBe(401);

    const leadsRes = await leadsGet(new NextRequest("http://localhost:3000/api/leads"));
    expect(leadsRes.status).toBe(401);
  });

  it("blocks customer from admin gold-rate updates and sales-rep cross-lead access", async () => {
    process.env.SWARNABHUMI_PGDATA_DIR = "memory://";
    mockCookieMap.clear();

    // Login as Customer 1
    const loginReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "customer@swarnabhumi.dev",
        password: "SwarnaBhumi@Dev2026",
      }),
    });
    const loginRes = await loginPost(loginReq);
    expect(loginRes.status).toBe(200);
    expect(mockCookieMap.has(SESSION_COOKIE_NAME)).toBe(true);

    // Customer cannot call admin overview or update gold rates -> 403
    const adminRes = await adminOverviewGet();
    expect(adminRes.status).toBe(403);

    const rateRes = await goldRatePost(
      new NextRequest("http://localhost:3000/api/admin/gold-rates", {
        method: "POST",
        body: JSON.stringify({
          sourceName: "Attempt",
          rates: [{ purity: "22K", ratePerGramInr: 5000 }],
        }),
      })
    );
    expect(rateRes.status).toBe(403);

    // Customer lead detail strips confidential internal notes
    const detailRes = await leadDetailGet(
      new NextRequest("http://localhost:3000/api/leads/e1000000-0000-4000-8000-000000000001"),
      { params: Promise.resolve({ id: "e1000000-0000-4000-8000-000000000001" }) }
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.data.notes).toEqual([]);
    expect(detailJson.data.assignments).toEqual([]);

    // Customer 2 cannot read Customer 1's lead -> 403
    await logoutPost();
    await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "customer2@swarnabhumi.dev",
          password: "SwarnaBhumi@Dev2026",
        }),
      })
    );
    const crossCustomerRes = await leadDetailGet(
      new NextRequest("http://localhost:3000/api/leads/e1000000-0000-4000-8000-000000000001"),
      { params: Promise.resolve({ id: "e1000000-0000-4000-8000-000000000001" }) }
    );
    expect(crossCustomerRes.status).toBe(403);
  });

  it("allows admin to access overview and blocks enabling real payments in MVP", async () => {
    process.env.SWARNABHUMI_PGDATA_DIR = "memory://";
    mockCookieMap.clear();

    await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "admin@swarnabhumi.dev",
          password: "SwarnaBhumi@Dev2026",
        }),
      })
    );

    const adminRes = await adminOverviewGet();
    expect(adminRes.status).toBe(200);

    const blockPaymentRes = await auditSettingsPatch(
      new NextRequest("http://localhost:3000/api/admin/audit-logs", {
        method: "PATCH",
        body: JSON.stringify({
          key: "real_payments_enabled",
          value: true,
        }),
      })
    );
    expect(blockPaymentRes.status).toBe(403);
  });
});
