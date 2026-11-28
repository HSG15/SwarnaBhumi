"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Building2, Coins, Scale, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatInr } from "@/lib/services/gold-calculator";

function CompareContent() {
  const sp = useSearchParams();
  const initialTab = sp.get("tab") === "bhumi" ? "bhumi" : "swarna";
  const [tab, setTab] = useState<"swarna" | "bhumi">(initialTab);
  const [allProducts, setAllProducts] = useState<Array<Record<string, unknown>>>([]);
  const [allProperties, setAllProperties] = useState<Array<Record<string, unknown>>>([]);
  const [swarnaIds, setSwarnaIds] = useState<string[]>([]);
  const [bhumiIds, setBhumiIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      setSwarnaIds(JSON.parse(localStorage.getItem("sb_compare_swarna") || "[]"));
      setBhumiIds(JSON.parse(localStorage.getItem("sb_compare_bhumi") || "[]"));
    } catch {}

    Promise.all([
      fetch("/api/swarna/products").then((r) => r.json()),
      fetch("/api/bhumi/properties").then((r) => r.json()),
    ]).then(([swRes, bhRes]) => {
      if (swRes.ok) {
        const list = swRes.data.products ?? [];
        setAllProducts(list);
        setSwarnaIds((prev) =>
          prev.length > 0 ? prev : list.slice(0, 2).map((p: { id: string }) => p.id)
        );
      }
      if (bhRes.ok) {
        const list = bhRes.data.properties ?? [];
        setAllProperties(list);
        setBhumiIds((prev) =>
          prev.length > 0 ? prev : list.slice(0, 2).map((p: { id: string }) => p.id)
        );
      }
    });
  }, []);

  const comparedSwarna = allProducts.filter((p) => swarnaIds.includes(String(p.id)));
  const comparedBhumi = allProperties.filter((p) => bhumiIds.includes(String(p.id)));

  function removeSwarna(id: string) {
    const next = swarnaIds.filter((x) => x !== id);
    setSwarnaIds(next);
    localStorage.setItem("sb_compare_swarna", JSON.stringify(next));
  }

  function removeBhumi(id: string) {
    const next = bhumiIds.filter((x) => x !== id);
    setBhumiIds(next);
    localStorage.setItem("sb_compare_bhumi", JSON.stringify(next));
  }

  return (
    <div className="bg-ivory-50/40 min-h-[calc(100vh-5rem)]">
      <section className="border-b border-ivory-300 bg-ivory-100">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="h-[1px] w-6 bg-swarna-500" />
              <span className="eyebrow-label">Decision Clarity</span>
            </div>
            <h1 className="font-editorial text-4xl font-semibold text-bhumi-900 flex items-center gap-2.5">
              <Scale className="h-7 w-7 text-swarna-700" />
              Side-by-Side Comparison Workspace
            </h1>
            <p className="text-sm text-muted-foreground">
              Compare Swarna making charges &amp; purity or Bhumi price/sq.ft, road access &amp;
              document status.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant={tab === "swarna" ? "swarna" : "outline"}
              onClick={() => setTab("swarna")}
            >
              <Coins className="h-4 w-4" />
              Swarna ({comparedSwarna.length})
            </Button>
            <Button
              variant={tab === "bhumi" ? "default" : "outline"}
              onClick={() => setTab("bhumi")}
            >
              <Building2 className="h-4 w-4" />
              Bhumi ({comparedBhumi.length})
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {tab === "swarna" ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Swarna Jewellery &amp; Jeweller Comparison</CardTitle>
              <CardDescription>
                Select products from the{" "}
                <Link href="/swarna" className="underline text-bhumi-700">
                  Swarna catalogue
                </Link>{" "}
                to compare making charges, wastage, and estimated totals.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {comparedSwarna.length === 0 ? (
                <p className="text-sm text-muted-foreground py-10 text-center">
                  No jewellery items selected.{" "}
                  <Link href="/swarna" className="underline text-bhumi-700">
                    Browse Swarna
                  </Link>
                </p>
              ) : (
                <table className="w-full text-sm border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-ivory-300 bg-ivory-100">
                      <th className="p-3.5 text-left text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        Attribute
                      </th>
                      {comparedSwarna.map((item) => (
                        <th key={String(item.id)} className="p-3.5 text-left font-serif text-lg font-semibold text-bhumi-900">
                          <div className="flex items-start justify-between gap-2">
                            <Link href={`/swarna/${item.slug}`} className="hover:underline">
                              {String(item.name)}
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeSwarna(String(item.id))}
                              aria-label="Remove item"
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory-300/70">
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Showroom &amp; City</td>
                      {comparedSwarna.map((i) => (
                        <td key={String(i.id)} className="p-3.5">
                          {String(i.shop_name)} ({String(i.city_name)})
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Purity &amp; Net Weight</td>
                      {comparedSwarna.map((i) => (
                        <td key={String(i.id)} className="p-3.5">
                          <Badge variant="default">{String(i.purity)}</Badge>{" "}
                          {Number(i.net_gold_weight_g).toFixed(2)} g
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Making Charges</td>
                      {comparedSwarna.map((i) => {
                        const pb = i.priceBreakdown as { makingChargesInr: number };
                        return (
                          <td key={String(i.id)} className="p-3.5 font-medium">
                            {formatInr(pb.makingChargesInr)} ({String(i.making_charge_value)}{" "}
                            {String(i.making_charge_type)})
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Wastage &amp; GST</td>
                      {comparedSwarna.map((i) => {
                        const pb = i.priceBreakdown as { wastageValueInr: number; gstInr: number };
                        return (
                          <td key={String(i.id)} className="p-3.5">
                            Wastage {formatInr(pb.wastageValueInr)} + GST {formatInr(pb.gstInr)}
                          </td>
                        );
                      })}
                    </tr>
                    <tr className="bg-swarna-50/60">
                      <td className="p-3.5 font-medium text-bhumi-900">Indicative Estimated Total</td>
                      {comparedSwarna.map((i) => {
                        const pb = i.priceBreakdown as { estimatedTotalInr: number };
                        return (
                          <td key={String(i.id)} className="p-3.5 font-serif text-xl font-semibold text-bhumi-900">
                            {formatInr(pb.estimatedTotalInr)}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Action</td>
                      {comparedSwarna.map((i) => (
                        <td key={String(i.id)} className="p-3.5">
                          <Button size="sm" variant="swarna" asChild>
                            <Link href={`/swarna/${i.slug}`}>
                              Enquire / Visit
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Bhumi Property Comparison</CardTitle>
              <CardDescription>
                Select properties from the{" "}
                <Link href="/bhumi" className="underline text-bhumi-700">
                  Bhumi catalogue
                </Link>{" "}
                to compare dimensions, ₹/sq.ft, RERA, and document verification status.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {comparedBhumi.length === 0 ? (
                <p className="text-sm text-muted-foreground py-10 text-center">
                  No properties selected.{" "}
                  <Link href="/bhumi" className="underline text-bhumi-700">
                    Browse Bhumi
                  </Link>
                </p>
              ) : (
                <table className="w-full text-sm border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-ivory-300 bg-ivory-100">
                      <th className="p-3.5 text-left text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        Attribute
                      </th>
                      {comparedBhumi.map((p) => (
                        <th key={String(p.id)} className="p-3.5 text-left font-serif text-lg font-semibold text-bhumi-900">
                          <div className="flex items-start justify-between gap-2">
                            <Link href={`/bhumi/${p.slug}`} className="hover:underline">
                              {String(p.title)}
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeBhumi(String(p.id))}
                              aria-label="Remove property"
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory-300/70">
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Location</td>
                      {comparedBhumi.map((p) => (
                        <td key={String(p.id)} className="p-3.5">
                          {String(p.city_name)}, {String(p.district_name)}
                        </td>
                      ))}
                    </tr>
                    <tr className="bg-bhumi-50/60">
                      <td className="p-3.5 font-medium text-bhumi-900">Total Asking Price</td>
                      {comparedBhumi.map((p) => (
                        <td key={String(p.id)} className="p-3.5 font-serif text-xl font-semibold text-bhumi-900">
                          {formatInr(Number(p.total_price_inr))}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Area &amp; Price/sq.ft</td>
                      {comparedBhumi.map((p) => (
                        <td key={String(p.id)} className="p-3.5">
                          {Number(p.area_sqft).toLocaleString("en-IN")} sq.ft (
                          {formatInr(Number(p.price_per_sqft_inr))}/sq.ft)
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Dimensions &amp; Road</td>
                      {comparedBhumi.map((p) => (
                        <td key={String(p.id)} className="p-3.5">
                          {String(p.dimensions || "—")} &middot; {String(p.road_access || "—")}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Seller &amp; Doc Review</td>
                      {comparedBhumi.map((p) => (
                        <td key={String(p.id)} className="p-3.5 space-y-1">
                          <div className="font-medium">{String(p.partner_business_name)}</div>
                          <Badge variant="outline">
                            Docs: {String(p.document_review_status).replaceAll("_", " ")}
                          </Badge>
                          {Boolean(p.rera_number) && (
                            <div className="text-xs text-bhumi-700">
                              RERA: {String(p.rera_number)}
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-3.5 text-muted-foreground">Action</td>
                      {comparedBhumi.map((p) => (
                        <td key={String(p.id)} className="p-3.5">
                          <Button size="sm" variant="default" asChild>
                            <Link href={`/bhumi/${p.slug}`}>
                              Inspect &amp; Site Visit
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<div className="p-10 text-center">Loading comparison workspace...</div>}>
      <CompareContent />
    </Suspense>
  );
}
