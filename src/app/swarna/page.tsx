"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [q, setQ] = useState("");
  const [cityId, setCityId] = useState("");
  const [category, setCategory] = useState("");
  const [purity, setPurity] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [maxWeight, setMaxWeight] = useState("");
  const [paramsReady, setParamsReady] = useState(false);

  const [calcPurity, setCalcPurity] = useState<Purity>("22K");
  const [calcWeight, setCalcWeight] = useState("10");
  const [calcMcType, setCalcMcType] = useState<MakingChargeType>("percentage");
  const [calcMcVal, setCalcMcVal] = useState("8.5");
  const [calcWastage, setCalcWastage] = useState("1.0");

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    setQ(sp.get("q") || "");
    setCityId(sp.get("cityId") || "");
    setCategory(sp.get("category") || "");
    setPurity(sp.get("purity") || "");
    setParamsReady(true);

    try {
      const existing = JSON.parse(localStorage.getItem("sb_compare_swarna") || "[]") as string[];
      setCompareIds(existing);
    } catch { }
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
    if (!paramsReady) return;
    setLoading(true);
    setLoadError(null);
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
        } else {
          setLoadError(res.error || "Unable to load Swarna catalogue.");
        }
      })
      .catch(() => setLoadError("Unable to reach Swarna catalogue API."))
      .finally(() => setLoading(false));
  }, [paramsReady, q, cityId, category, purity, maxBudget, maxWeight, reloadNonce]);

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
    <div className="bg-card">
      {/* Editorial Swarna Header */}
      <section className="border-b border-ivory-300 bg-swarna-50/75">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="space-y-3 max-w-2xl">
              <div className="flex items-center gap-2.5">
                <span className="h-[1px] w-6 bg-swarna-500" />
                <span className="eyebrow-label">01 / Swarna &middot; Gold &amp; Jewellery</span>
              </div>
              <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-bhumi-900 leading-[1.08]">
                Gold, with a <span className="italic text-swarna-600">clearer</span> view.
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Compare making charges, wastage, 18K/22K/24K purity, and monthly savings plans
                across BIS-aware Odisha showrooms. Indicative estimates remain distinct from final
                jeweller invoices.
              </p>
            </div>

            <div id="rates" className="grid grid-cols-3 gap-3 shrink-0 scroll-mt-24">
              {rates.map((r) => (
                <div
                  key={r.purity}
                  className="rounded-md border border-swarna-200 bg-card px-4 py-3.5 text-center"
                >
                  <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-swarna-700">
                    {r.purity} Rate
                  </div>
                  <div className="font-serif text-xl sm:text-2xl font-semibold text-bhumi-900 mt-0.5">
                    {formatInr(Number(r.rate_per_gram_inr))}
                  </div>
                  <div className="text-[11px] text-muted-foreground">per gram</div>
                </div>
              ))}
            </div>
          </div>
          {rates[0] && (
            <p className="mt-5 border-t border-swarna-200/70 pt-3 text-[11px] text-muted-foreground">
              Benchmark source: <strong className="text-foreground">{rates[0].source_name}</strong>{" "}
              &middot; Updated {new Date(rates[0].effective_date).toLocaleString("en-IN")}
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        {/* Refine Filters */}
        <Card className="border-ivory-300 bg-ivory-50/70">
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
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-swarna-200 bg-swarna-50 px-3.5 py-2.5 text-sm">
                <span>
                  <strong>{compareIds.length}</strong> piece(s) queued for side-by-side comparison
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
                  <Button size="sm" variant="swarna" asChild>
                    <Link href="/compare?tab=swarna">
                      <Scale className="h-3.5 w-3.5" />
                      Compare Now
                    </Link>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Jewellery Catalogue */}
        {loading ? (
          <div className="grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="h-96 animate-pulse bg-ivory-200/50" />
            ))}
          </div>
        ) : loadError ? (
          <Card className="p-10 text-center space-y-3 border-red-200 bg-red-50/40">
            <h3 className="font-serif text-2xl font-semibold text-bhumi-900">
              Unable to Load Swarna Listings
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">{loadError}</p>
            <Button type="button" variant="outline" onClick={() => setReloadNonce((n) => n + 1)}>
              Retry
            </Button>
          </Card>
        ) : products.length === 0 ? (
          <Card className="p-12 text-center space-y-2.5 bg-ivory-50">
            <Coins className="mx-auto h-8 w-8 text-swarna-600" />
            <h3 className="font-serif text-2xl font-semibold">No Verified Listings Match</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              SwarnaBhumi displays only approved jewellers in operational regions. Clear filters or
              explore Talcher and Angul showrooms.
            </p>
          </Card>
        ) : (
          <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">
            {products.map((item) => {
              const compared = compareIds.includes(item.id);
              const saved = savedIds.has(item.id);
              return (
                <Card key={item.id} className="overflow-hidden flex flex-col luxury-card-hover">
                  <div className="aspect-[4/3] bg-swarna-50 border-b border-ivory-300 relative overflow-hidden">
                    <img
                      src={item.image_urls?.[0] || "/images/swarna-necklace.svg"}
                      alt={item.name}
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                    />
                    <button
                      type="button"
                      onClick={() => toggleFavourite(item.id)}
                      aria-label="Toggle Favourite"
                      className="absolute top-3 right-3 rounded-full border border-ivory-300 bg-card/95 p-2 transition-colors hover:bg-card"
                    >
                      <Heart
                        className={`h-4 w-4 ${saved ? "fill-red-500 text-red-500" : "text-bhumi-900"}`}
                      />
                    </button>
                  </div>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="default">{item.purity}</Badge>
                      <Badge variant="outline">{item.category_name}</Badge>
                    </div>
                    <CardTitle className="mt-2">{item.name}</CardTitle>
                    <CardDescription className="flex items-center gap-1 text-xs">
                      <BadgeCheck className="h-3.5 w-3.5 text-swarna-600 shrink-0" />
                      {item.shop_name} &middot; {item.city_name}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-4 text-sm">
                    <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Net Gold Weight</span>
                        <span className="font-medium text-bhumi-900">
                          {item.net_gold_weight_g.toFixed(2)} g
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Making Charges</span>
                        <span className="font-medium text-bhumi-900">
                          {formatInr(item.priceBreakdown.makingChargesInr)} (
                          {item.making_charge_type === "percentage"
                            ? `${item.making_charge_value}%`
                            : item.making_charge_type === "per_gram"
                              ? `₹${item.making_charge_value}/g`
                              : "Flat"}
                          )
                        </span>
                      </div>
                      <div className="flex justify-between items-baseline border-t border-ivory-300 pt-2">
                        <span className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                          Est. Total
                        </span>
                        <span className="font-serif text-xl font-semibold text-bhumi-900">
                          {formatInr(item.priceBreakdown.estimatedTotalInr)}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button asChild size="sm" variant="swarna" className="flex-1">
                        <Link href={`/swarna/${item.slug}`}>
                          Details &amp; Visit
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={compared ? "default" : "outline"}
                        onClick={() => toggleCompare(item.id)}
                      >
                        <Scale className="h-3.5 w-3.5" />
                        {compared ? "Added" : "Compare"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Calculator, Verified Jewellers & Gold Schemes */}
        <div className="grid gap-7 lg:grid-cols-12 pt-4" id="calculator">
          <Card className="lg:col-span-5 border-swarna-200 bg-ivory-50/70">
            <CardHeader>
              <span className="eyebrow-label">Cost Transparency</span>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Calculator className="h-5 w-5 text-swarna-700" />
                Gold Rate &amp; Making Calculator
              </CardTitle>
              <CardDescription>
                Simulate making charges and wastage before your showroom appointment.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Purity</Label>
                  <Select
                    value={calcPurity}
                    onChange={(e) => setCalcPurity(e.target.value as Purity)}
                    className="mt-1.5"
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
                    className="mt-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label>Making Type</Label>
                  <Select
                    value={calcMcType}
                    onChange={(e) => setCalcMcType(e.target.value as MakingChargeType)}
                    className="mt-1.5"
                  >
                    <option value="percentage">% of Gold</option>
                    <option value="per_gram">₹ / gram</option>
                    <option value="flat">Flat ₹</option>
                  </Select>
                </div>
                <div>
                  <Label>Making Val</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={calcMcVal}
                    onChange={(e) => setCalcMcVal(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label>Wastage %</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={calcWastage}
                    onChange={(e) => setCalcWastage(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
              </div>
              <div className="rounded-[4px] border border-swarna-200 bg-card p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Gold Value ({formatInr(calcResult.ratePerGramInr)}/g)
                  </span>
                  <span className="font-medium">{formatInr(calcResult.goldValueInr)}</span>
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
                <div className="flex justify-between items-baseline border-t border-ivory-300 pt-2.5 font-semibold text-bhumi-900">
                  <span>Estimated Total</span>
                  <span className="font-serif text-2xl">{formatInr(calcResult.estimatedTotalInr)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="lg:col-span-7 space-y-6">
            <Card id="shops" className="scroll-mt-24">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <Store className="h-5 w-5 text-swarna-700" />
                  Verified Partner Jewellers
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {shops.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-ivory-300 p-4 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-bhumi-900 flex items-center gap-2">
                        {s.name}
                        <Badge variant="success">
                          {s.verification_badge.replaceAll("_", " ")}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {s.city_name} &middot; BIS License: {s.bis_license_no || "Submitted"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-serif text-lg font-semibold text-swarna-700">
                        From {Number(s.base_making_charge_pct).toFixed(2)}% MC
                      </div>
                      <div className="text-[11px] text-muted-foreground">Base making charge</div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card id="schemes" className="scroll-mt-24">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <Sparkles className="h-5 w-5 text-swarna-700" />
                  Monthly Gold Savings Schemes
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3.5 sm:grid-cols-2">
                {schemes.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-[4px] border border-swarna-200 bg-swarna-50/45 p-4 space-y-1.5 text-sm"
                  >
                    <div className="font-serif text-lg font-semibold text-bhumi-900">
                      {sc.title}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {sc.shop_name} ({sc.city_name})
                    </div>
                    <div className="text-xs pt-1">
                      <strong>{sc.duration_months} months</strong> &middot; Min{" "}
                      {formatInr(Number(sc.min_monthly_inr))}/mo
                    </div>
                    <p className="text-xs text-bhumi-700 font-medium">{sc.bonus_benefit}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
