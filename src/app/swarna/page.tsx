"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Calculator,
  Coins,
  Heart,
  Scale,
  Search,
  Sparkles,
  Store,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { calculateGoldPriceBreakdown, formatInr } from "@/lib/services/gold-calculator";
import type { MakingChargeType, Purity } from "@/lib/types/domain";

interface SwarnaProductItem {
  id: string;
  slug: string;
  name: string;
  category_name: string;
  category_slug: string;
  purity: Purity;
  gross_weight_g: number;
  net_gold_weight_g: number;
  making_charge_type: MakingChargeType;
  making_charge_value: number;
  wastage_pct: number;
  huid_code: string | null;
  stock_status: string;
  image_urls: string[];
  shop_id: string;
  shop_name: string;
  bis_license_no: string | null;
  city_id: string;
  city_name: string;
  partner_verification_badge: string;
  priceBreakdown: ReturnType<typeof calculateGoldPriceBreakdown>;
}

export default function SwarnaPage() {
  const [rates, setRates] = useState<
    Array<{ purity: Purity; rate_per_gram_inr: string; source_name: string; effective_date: string }>
  >([]);
  const [products, setProducts] = useState<SwarnaProductItem[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string }>>(
    []
  );
  const [shops, setShops] = useState<
    Array<{
      id: string;
      name: string;
      city_name: string;
      bis_license_no: string | null;
      base_making_charge_pct: string;
      verification_badge: string;
    }>
  >([]);
  const [schemes, setSchemes] = useState<
    Array<{
      id: string;
      title: string;
      shop_name: string;
      city_name: string;
      duration_months: number;
      min_monthly_inr: string;
      bonus_benefit: string;
      terms_summary: string;
    }>
  >([]);
  const [cities, setCities] = useState<Array<{ id: string; name: string; is_operational: boolean }>>(
    []
  );
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [q, setQ] = useState("");
  const [cityId, setCityId] = useState("");
  const [category, setCategory] = useState("");
  const [purity, setPurity] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [maxWeight, setMaxWeight] = useState("");

  // Interactive Calculator State
  const [calcPurity, setCalcPurity] = useState<Purity>("22K");
  const [calcWeight, setCalcWeight] = useState("10");
  const [calcMcType, setCalcMcType] = useState<MakingChargeType>("percentage");
  const [calcMcVal, setCalcMcVal] = useState("8.5");
  const [calcWastage, setCalcWastage] = useState("1.0");

  useEffect(() => {
    try {
      const existing = JSON.parse(localStorage.getItem("sb_compare_swarna") || "[]") as string[];
      setCompareIds(existing);
    } catch {}
    Promise.all([
      fetch("/api/swarna/rates").then((r) => r.json()),
      fetch("/api/swarna/schemes").then((r) => r.json()),
      fetch("/api/geography").then((r) => r.json()),
      fetch("/api/favourites")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([ratesRes, schemesRes, geoRes, favRes]) => {
      if (ratesRes?.ok) setRates(ratesRes.data.currentRates ?? []);
      if (schemesRes?.ok) setSchemes(schemesRes.data.schemes ?? []);
      if (geoRes?.ok) setCities(geoRes.data.cities ?? []);
      if (favRes?.ok) {
        const ids = (favRes.data.products ?? []).map((p: { item_id: string }) => p.item_id);
        setSavedIds(new Set(ids));
      }
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (cityId) params.set("cityId", cityId);
    if (category) params.set("category", category);
    if (purity) params.set("purity", purity);
    if (maxBudget) params.set("maxBudget", maxBudget);
    if (maxWeight) params.set("maxWeight", maxWeight);

    fetch(`/api/swarna/products?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) {
          setProducts(res.data.products ?? []);
          setCategories(res.data.categories ?? []);
          setShops(res.data.shops ?? []);
        }
      })
      .finally(() => setLoading(false));
  }, [q, cityId, category, purity, maxBudget, maxWeight]);

  const calcResult = useMemo(() => {
    const activeRate = Number(
      rates.find((r) => r.purity === calcPurity)?.rate_per_gram_inr ?? 7190
    );
    return calculateGoldPriceBreakdown({
      purity: calcPurity,
      ratePerGramInr: activeRate,
      netGoldWeightG: Number(calcWeight) || 0,
      makingChargeType: calcMcType,
      makingChargeValue: Number(calcMcVal) || 0,
      wastagePct: Number(calcWastage) || 0,
      stoneChargesInr: 0,
      gstPct: 3,
    });
  }, [rates, calcPurity, calcWeight, calcMcType, calcMcVal, calcWastage]);

  function toggleCompare(id: string) {
    const next = compareIds.includes(id)
      ? compareIds.filter((x) => x !== id)
      : [...compareIds.slice(-3), id];
    setCompareIds(next);
    localStorage.setItem("sb_compare_swarna", JSON.stringify(next));
  }

  async function toggleFavourite(id: string) {
    const res = await fetch("/api/favourites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemType: "jewellery_product", itemId: id }),
    });
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    const data = await res.json();
    if (data.ok) {
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (data.data.saved) next.add(id);
        else next.delete(id);
        return next;
      });
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      {/* Banner & Rates */}
      <div className="rounded-2xl border border-swarna-200 bg-gradient-to-r from-swarna-50 via-card to-swarna-50/40 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <Badge variant="default">Swarna &middot; Gold &amp; Jewellery Vertical</Badge>
            <h1 className="text-3xl font-bold tracking-tight">
              Compare Certified Jewellers &amp; Transparent Gold Estimates
            </h1>
            <p className="text-sm text-muted-foreground">
              Browse 18K, 22K, and 24K jewellery across verified showrooms. Estimates clearly break
              down gold rate, making charges, wastage, and GST—distinct from final showroom invoices.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            {rates.map((r) => (
              <div
                key={r.purity}
                className="rounded-xl border border-swarna-200 bg-card px-4 py-3 text-center shadow-sm"
              >
                <div className="text-xs font-semibold text-swarna-700">{r.purity} Rate</div>
                <div className="text-base sm:text-lg font-bold">
                  {formatInr(Number(r.rate_per_gram_inr))}
                </div>
                <div className="text-[11px] text-muted-foreground">/ gram</div>
              </div>
            ))}
          </div>
        </div>
        {rates[0] && (
          <p className="mt-3 text-xs text-muted-foreground">
            Rate source: <strong>{rates[0].source_name}</strong> &middot; Last updated{" "}
            {new Date(rates[0].effective_date).toLocaleString("en-IN")}
          </p>
        )}
      </div>

      {/* Filters + Compare Bar */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2 relative">
              <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search necklace, kangan, coin, shop..."
                className="pl-9"
              />
            </div>
            <Select value={cityId} onChange={(e) => setCityId(e.target.value)}>
              <option value="">All Odisha Cities</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.is_operational ? "" : "(Upcoming)"}
                </option>
              ))}
            </Select>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </Select>
            <Select value={purity} onChange={(e) => setPurity(e.target.value)}>
              <option value="">Any Purity</option>
              <option value="24K">24K (999)</option>
              <option value="22K">22K (916)</option>
              <option value="18K">18K (750)</option>
            </Select>
            <div className="flex gap-2">
              <Input
                type="number"
                value={maxBudget}
                onChange={(e) => setMaxBudget(e.target.value)}
                placeholder="Max ₹"
                aria-label="Max Budget"
              />
              <Input
                type="number"
                value={maxWeight}
                onChange={(e) => setMaxWeight(e.target.value)}
                placeholder="Max g"
                aria-label="Max Weight"
              />
            </div>
          </div>

          {compareIds.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-swarna-200 bg-swarna-50 px-3 py-2 text-sm">
              <span>
                <strong>{compareIds.length}</strong> jewellery item(s) selected for comparison
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setCompareIds([]);
                    localStorage.setItem("sb_compare_swarna", "[]");
                  }}
                >
                  Clear
                </Button>
                <Button size="sm" asChild>
                  <Link href="/compare?tab=swarna">
                    <Scale className="h-4 w-4" />
                    Compare Now
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Jewellery Product Grid */}
      {loading ? (
        <div className="grid gap-5 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="h-80 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Coins className="mx-auto h-8 w-8 text-swarna-600" />
          <h3 className="text-lg font-semibold">No Verified Jewellery Listings Match</h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            SwarnaBhumi only shows approved showrooms where partners are actively onboarded. Try
            clearing filters or switching to Talcher / Angul.
          </p>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {products.map((item) => {
            const compared = compareIds.includes(item.id);
            const saved = savedIds.has(item.id);
            return (
              <Card key={item.id} className="overflow-hidden flex flex-col">
                <div className="aspect-[16/10] bg-swarna-50 border-b relative overflow-hidden">
                  <img
                    src={item.image_urls?.[0] || "/images/swarna-necklace.svg"}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => toggleFavourite(item.id)}
                    aria-label="Toggle Favourite"
                    className="absolute top-2.5 right-2.5 rounded-full bg-card/90 p-2 shadow-sm hover:bg-card"
                  >
                    <Heart
                      className={`h-4 w-4 ${saved ? "fill-red-500 text-red-500" : "text-foreground"}`}
                    />
                  </button>
                </div>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="default">{item.purity}</Badge>
                    <Badge variant="outline">{item.category_name}</Badge>
                  </div>
                  <CardTitle className="text-base mt-1">{item.name}</CardTitle>
                  <CardDescription className="flex items-center gap-1">
                    <BadgeCheck className="h-3.5 w-3.5 text-swarna-600 shrink-0" />
                    {item.shop_name} &middot; {item.city_name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-3 text-sm">
                  <div className="rounded-lg bg-muted/50 p-2.5 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Net Gold Weight</span>
                      <span className="font-medium">{item.net_gold_weight_g.toFixed(2)} g</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Making Charges</span>
                      <span className="font-medium">
                        {formatInr(item.priceBreakdown.makingChargesInr)} (
                        {item.making_charge_type === "percentage"
                          ? `${item.making_charge_value}%`
                          : item.making_charge_type === "per_gram"
                          ? `₹${item.making_charge_value}/g`
                          : "Flat"}
                        )
                      </span>
                    </div>
                    <div className="flex justify-between border-t pt-1 font-semibold text-sm">
                      <span>Est. Total (incl. GST)</span>
                      <span>{formatInr(item.priceBreakdown.estimatedTotalInr)}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button asChild size="sm" className="flex-1">
                      <Link href={`/swarna/${item.slug}`}>Details &amp; Visit</Link>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={compared ? "bhumi" : "outline"}
                      onClick={() => toggleCompare(item.id)}
                    >
                      <Scale className="h-4 w-4" />
                      {compared ? "Added" : "Compare"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Gold Calculator + Verified Jewellers + Gold Schemes */}
      <div className="grid gap-6 lg:grid-cols-12" id="calculator">
        <Card className="lg:col-span-5 border-swarna-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-swarna-600" />
              Interactive Gold Rate &amp; Making Calculator
            </CardTitle>
            <CardDescription>
              Verify approximate jewellery cost before visiting any showroom.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Purity</Label>
                <Select
                  value={calcPurity}
                  onChange={(e) => setCalcPurity(e.target.value as Purity)}
                  className="mt-1"
                >
                  <option value="24K">24K (999)</option>
                  <option value="22K">22K (916)</option>
                  <option value="18K">18K (750)</option>
                </Select>
              </div>
              <div>
                <Label>Net Weight (grams)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={calcWeight}
                  onChange={(e) => setCalcWeight(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label className="text-xs">Making Type</Label>
                <Select
                  value={calcMcType}
                  onChange={(e) => setCalcMcType(e.target.value as MakingChargeType)}
                  className="mt-1"
                >
                  <option value="percentage">% of Gold</option>
                  <option value="per_gram">₹ / gram</option>
                  <option value="flat">Flat ₹</option>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Making Val</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={calcMcVal}
                  onChange={(e) => setCalcMcVal(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Wastage %</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={calcWastage}
                  onChange={(e) => setCalcWastage(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
            <div className="rounded-lg border bg-swarna-50/70 p-3 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span>Gold Value ({formatInr(calcResult.ratePerGramInr)}/g)</span>
                <span>{formatInr(calcResult.goldValueInr)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Wastage ({calcResult.wastagePct}%)</span>
                <span>{formatInr(calcResult.wastageValueInr)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Making Charges</span>
                <span>{formatInr(calcResult.makingChargesInr)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>GST (3%)</span>
                <span>{formatInr(calcResult.gstInr)}</span>
              </div>
              <div className="flex justify-between border-t pt-1.5 font-bold text-base text-swarna-900">
                <span>Estimated Total</span>
                <span>{formatInr(calcResult.estimatedTotalInr)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-7 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Store className="h-5 w-5 text-swarna-600" />
                Verified Partner Jewellers &amp; Making Charge Benchmarks
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {shops.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                >
                  <div>
                    <div className="font-semibold flex items-center gap-1.5">
                      {s.name}
                      <Badge variant="success" className="text-[10px]">
                        {s.verification_badge.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {s.city_name} &middot; BIS License: {s.bis_license_no || "Submitted"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-swarna-700">
                      From {Number(s.base_making_charge_pct).toFixed(2)}% MC
                    </div>
                    <div className="text-[11px] text-muted-foreground">Base making charge</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-swarna-600" />
                Compare Gold Savings Schemes
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {schemes.map((sc) => (
                <div key={sc.id} className="rounded-lg border p-3 space-y-1.5 text-sm">
                  <div className="font-semibold">{sc.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {sc.shop_name} ({sc.city_name})
                  </div>
                  <div className="text-xs">
                    <strong>{sc.duration_months} months</strong> &middot; Min{" "}
                    {formatInr(Number(sc.min_monthly_inr))}/mo
                  </div>
                  <p className="text-xs text-emerald-700 font-medium">{sc.bonus_benefit}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
