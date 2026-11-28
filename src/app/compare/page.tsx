"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Building2, Coins, Scale, Trash2 } from "lucide-react";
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
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Scale className="h-7 w-7 text-swarna-600" />
            Side-by-Side Comparison Workspace
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare Swarna making charges &amp; purity or Bhumi price/sq.ft, road access &amp;
            document status.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={tab === "swarna" ? "default" : "outline"}
            onClick={() => setTab("swarna")}
          >
            <Coins className="h-4 w-4" />
            Swarna ({comparedSwarna.length})
          </Button>
          <Button
            variant={tab === "bhumi" ? "bhumi" : "outline"}
            onClick={() => setTab("bhumi")}
          >
            <Building2 className="h-4 w-4" />
            Bhumi ({comparedBhumi.length})
          </Button>
        </div>
      </div>

      {tab === "swarna" ? (
        <Card>
          <CardHeader>
            <CardTitle>Swarna Jewellery &amp; Jeweller Comparison</CardTitle>
            <CardDescription>
              Select products from the{" "}
              <Link href="/swarna" className="underline">
                Swarna catalogue
              </Link>{" "}
              to compare making charges, wastage, and estimated totals.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {comparedSwarna.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No jewellery items selected.{" "}
                <Link href="/swarna" className="underline">
                  Browse Swarna
                </Link>
              </p>
            ) : (
              <table className="w-full text-sm border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b bg-muted/40">
                    <th className="p-3 text-left font-semibold">Attribute</th>
                    {comparedSwarna.map((item) => (
                      <th key={String(item.id)} className="p-3 text-left font-semibold">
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
                <tbody className="divide-y">
                  <tr>
                    <td className="p-3 text-muted-foreground">Showroom &amp; City</td>
                    {comparedSwarna.map((i) => (
                      <td key={String(i.id)} className="p-3">
                        {String(i.shop_name)} ({String(i.city_name)})
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 text-muted-foreground">Purity &amp; Net Weight</td>
                    {comparedSwarna.map((i) => (
                      <td key={String(i.id)} className="p-3">
                        <Badge variant="default">{String(i.purity)}</Badge>{" "}
                        {Number(i.net_gold_weight_g).toFixed(2)} g
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 text-muted-foreground">Making Charges</td>
                    {comparedSwarna.map((i) => {
                      const pb = i.priceBreakdown as { makingChargesInr: number };
                      return (
                        <td key={String(i.id)} className="p-3 font-medium">
                          {formatInr(pb.makingChargesInr)} ({String(i.making_charge_value)}{" "}
                          {String(i.making_charge_type)})
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="p-3 text-muted-foreground">Wastage &amp; GST</td>
                    {comparedSwarna.map((i) => {
                      const pb = i.priceBreakdown as { wastageValueInr: number; gstInr: number };
                      return (
                        <td key={String(i.id)} className="p-3">
                          Wastage {formatInr(pb.wastageValueInr)} + GST {formatInr(pb.gstInr)}
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="bg-swarna-50/50 font-bold">
                    <td className="p-3">Indicative Estimated Total</td>
                    {comparedSwarna.map((i) => {
                      const pb = i.priceBreakdown as { estimatedTotalInr: number };
                      return (
                        <td key={String(i.id)} className="p-3 text-swarna-900">
                          {formatInr(pb.estimatedTotalInr)}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="p-3 text-muted-foreground">Action</td>
                    {comparedSwarna.map((i) => (
                      <td key={String(i.id)} className="p-3">
                        <Button size="sm" asChild>
                          <Link href={`/swarna/${i.slug}`}>Enquire / Visit</Link>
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
            <CardTitle>Bhumi Property Comparison</CardTitle>
            <CardDescription>
              Select properties from the{" "}
              <Link href="/bhumi" className="underline">
                Bhumi catalogue
              </Link>{" "}
              to compare dimensions, ₹/sq.ft, RERA, and document verification status.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {comparedBhumi.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No properties selected.{" "}
                <Link href="/bhumi" className="underline">
                  Browse Bhumi
                </Link>
              </p>
            ) : (
              <table className="w-full text-sm border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b bg-muted/40">
                    <th className="p-3 text-left font-semibold">Attribute</th>
                    {comparedBhumi.map((p) => (
                      <th key={String(p.id)} className="p-3 text-left font-semibold">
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
                <tbody className="divide-y">
                  <tr>
                    <td className="p-3 text-muted-foreground">Location</td>
                    {comparedBhumi.map((p) => (
                      <td key={String(p.id)} className="p-3">
                        {String(p.city_name)}, {String(p.district_name)}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-bhumi-50/50 font-bold">
                    <td className="p-3">Total Asking Price</td>
                    {comparedBhumi.map((p) => (
                      <td key={String(p.id)} className="p-3 text-bhumi-900">
                        {formatInr(Number(p.total_price_inr))}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 text-muted-foreground">Area &amp; Price/sq.ft</td>
                    {comparedBhumi.map((p) => (
                      <td key={String(p.id)} className="p-3">
                        {Number(p.area_sqft).toLocaleString("en-IN")} sq.ft (
                        {formatInr(Number(p.price_per_sqft_inr))}/sq.ft)
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 text-muted-foreground">Dimensions &amp; Road</td>
                    {comparedBhumi.map((p) => (
                      <td key={String(p.id)} className="p-3">
                        {String(p.dimensions || "—")} &middot; {String(p.road_access || "—")}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 text-muted-foreground">Seller &amp; Doc Review</td>
                    {comparedBhumi.map((p) => (
                      <td key={String(p.id)} className="p-3 space-y-1">
                        <div>{String(p.partner_business_name)}</div>
                        <Badge variant="outline">
                          Docs: {String(p.document_review_status).replaceAll("_", " ")}
                        </Badge>
                        {Boolean(p.rera_number) && (
                          <div className="text-xs text-emerald-700">RERA: {String(p.rera_number)}</div>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 text-muted-foreground">Action</td>
                    {comparedBhumi.map((p) => (
                      <td key={String(p.id)} className="p-3">
                        <Button size="sm" variant="bhumi" asChild>
                          <Link href={`/bhumi/${p.slug}`}>Inspect &amp; Site Visit</Link>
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
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<div className="p-10 text-center">Loading comparison workspace...</div>}>
      <CompareContent />
    </Suspense>
  );
}
