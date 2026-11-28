import { describe, expect, it } from "vitest";
import { validateUploadFile } from "@/lib/services/storage";
import { evaluatePropertyPublishCompliance } from "@/lib/services/compliance";
import { getLocalPg } from "@/lib/db/local-pg";
import { DEV_SEED_IDS, seedDatabase } from "@/lib/db/seed";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as ratesGet } from "@/app/api/swarna/rates/route";
import { GET as productsGet } from "@/app/api/swarna/products/route";
import { GET as propertiesGet } from "@/app/api/bhumi/properties/route";
import { NextRequest } from "next/server";

describe("Security, Upload Validation & Public API Endpoints", () => {
  it("rejects spoofed MIME upload where executable bytes masquerade as PDF", () => {
    const fakePdf = Buffer.from("MZ\x90\x00ThisIsAnExe", "utf8");
    expect(() =>
      validateUploadFile({
        fileName: "deed.pdf",
        mimeType: "application/pdf",
        buffer: fakePdf,
      })
    ).toThrow(/signature/i);
  });

  it("accepts genuine PDF header bytes and valid PNG signature", () => {
    const validPdf = Buffer.from("%PDF-1.7\n1 0 obj", "utf8");
    expect(() =>
      validateUploadFile({
        fileName: "ror-patta.pdf",
        mimeType: "application/pdf",
        buffer: validPdf,
      })
    ).not.toThrow();

    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(() =>
      validateUploadFile({
        fileName: "photo.png",
        mimeType: "image/png",
        buffer: validPng,
      })
    ).not.toThrow();
  });

  it("serves healthy status, live gold rates, Swarna products, and Bhumi properties", async () => {
    process.env.SWARNABHUMI_PGDATA_DIR = "memory://";
    const pg = await getLocalPg("memory://");
    await seedDatabase(pg);

    const healthRes = await healthGet();
    const healthJson = await healthRes.json();
    expect(healthRes.status).toBe(200);
    expect(healthJson.data.realPaymentsEnabled).toBe(false);
    expect(healthJson.data.publishedProducts).toBeGreaterThanOrEqual(5);
    expect(healthJson.data.publishedProperties).toBeGreaterThanOrEqual(4);

    const ratesRes = await ratesGet();
    const ratesJson = await ratesGet().then((r) => r.json());
    expect(ratesRes.status).toBe(200);
    expect(ratesJson.data.currentRates.length).toBe(3);

    const prodReq = new NextRequest("http://localhost:3000/api/swarna/products?purity=22K");
    const prodJson = await productsGet(prodReq).then((r) => r.json());
    expect(prodJson.ok).toBe(true);
    expect(prodJson.data.products.length).toBeGreaterThanOrEqual(3);
    expect(prodJson.data.products[0].priceBreakdown.estimatedTotalInr).toBeGreaterThan(0);

    // Non-operational expansion city (Sambalpur) returns 0 listings rather than fake data
    const sambalpurReq = new NextRequest(
      `http://localhost:3000/api/bhumi/properties?cityId=30000000-0000-4000-8000-000000000005`
    );
    const sambalpurJson = await propertiesGet(sambalpurReq).then((r) => r.json());
    expect(sambalpurJson.data.properties.length).toBe(0);
  });

  it("blocks publishing RERA-regulated properties when partner is unapproved or RERA expired", () => {
    const expired = evaluatePropertyPublishCompliance(
      {
        propertyType: "villa",
        reraApplicable: true,
        reraNumber: "ORERA/2020/001",
        reraValidUntil: "2024-01-01",
        reraExemptionNote: null,
        documentReviewStatus: "documents_received",
        partnerApprovalStatus: "approved",
      },
      new Date("2026-11-28")
    );
    expect(expired.allowedToPublish).toBe(false);
    expect(expired.reasons.some((r) => r.includes("expired"))).toBe(true);

    const unapprovedPartner = evaluatePropertyPublishCompliance({
      propertyType: "residential_plot",
      reraApplicable: false,
      reraNumber: null,
      reraValidUntil: null,
      reraExemptionNote: null,
      documentReviewStatus: "documents_received",
      partnerApprovalStatus: "pending_review",
    });
    expect(unapprovedPartner.allowedToPublish).toBe(false);
    expect(DEV_SEED_IDS.ADMIN_USER).toBeTruthy();
  });
});
