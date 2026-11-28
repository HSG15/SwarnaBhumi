import Link from "next/link";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Building2,
  Coins,
  MapPin,
  Scale,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getLocalPg, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";
import { calculateGoldPriceBreakdown, formatInr } from "@/lib/services/gold-calculator";
import type { MakingChargeType, Purity } from "@/lib/types/domain";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const pg = await getLocalPg();
  await seedDatabase(pg);

  const rates = await queryRows<{
    purity: Purity;
    rate_per_gram_inr: string;
    source_name: string;
    effective_date: string;
  }>(
    `SELECT purity, rate_per_gram_inr, source_name, effective_date
     FROM public.gold_rate_history
     WHERE is_current = true
     ORDER BY CASE purity WHEN '24K' THEN 1 WHEN '22K' THEN 2 ELSE 3 END`
  );
  const rate22k = Number(rates.find((r) => r.purity === "22K")?.rate_per_gram_inr ?? 7190);
  const rateMap = new Map<Purity, number>(
    rates.map((r) => [r.purity, Number(r.rate_per_gram_inr)])
  );

  const featuredProducts = await queryRows<{
    id: string;
    slug: string;
    name: string;
    purity: Purity;
    net_gold_weight_g: string;
    making_charge_type: MakingChargeType;
    making_charge_value: string;
    wastage_pct: string;
    stone_charges_inr: string;
    gst_pct: string;
    image_urls: string[];
    shop_name: string;
    city_name: string;
  }>(
    `SELECT jp.id, jp.slug, jp.name, jp.purity, jp.net_gold_weight_g, jp.making_charge_type,
            jp.making_charge_value, jp.wastage_pct, jp.stone_charges_inr, jp.gst_pct, jp.image_urls,
            gs.name AS shop_name, c.name AS city_name
     FROM public.jewellery_products jp
     JOIN public.gold_shops gs ON gs.id = jp.shop_id
     JOIN public.partner_profiles pp ON pp.id = gs.partner_id
     JOIN public.cities c ON c.id = gs.city_id
     WHERE jp.is_published = true AND jp.verification_status = 'approved' AND pp.approval_status = 'approved'
     ORDER BY jp.is_featured DESC, jp.created_at DESC
     LIMIT 3`
  );

  const featuredProperties = await queryRows<{
    id: string;
    slug: string;
    title: string;
    property_type: string;
    total_price_inr: string;
    area_sqft: string;
    price_per_sqft_inr: string;
    document_review_status: string;
    rera_number: string | null;
    image_urls: string[];
    city_name: string;
    district_name: string;
  }>(
    `SELECT p.id, p.slug, p.title, p.property_type, p.total_price_inr, p.area_sqft,
            p.price_per_sqft_inr, p.document_review_status, p.rera_number, p.image_urls,
            c.name AS city_name, d.name AS district_name
     FROM public.properties p
     JOIN public.partner_profiles pp ON pp.id = p.partner_id
     JOIN public.cities c ON c.id = p.city_id
     JOIN public.districts d ON d.id = p.district_id
     WHERE p.listing_status = 'published' AND pp.approval_status = 'approved'
     ORDER BY p.is_featured DESC, p.created_at DESC
     LIMIT 3`
  );

  const cities = await queryRows<{
    id: string;
    name: string;
    district_name: string;
    is_pilot: boolean;
    is_operational: boolean;
  }>(
    `SELECT c.id, c.name, d.name AS district_name, c.is_pilot, c.is_operational
     FROM public.cities c
     JOIN public.districts d ON d.id = c.district_id
     ORDER BY c.is_pilot DESC, c.is_operational DESC, c.name`
  );

  const lastUpdated = rates[0]?.effective_date
    ? new Date(rates[0].effective_date).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Admin Managed";

  return (
    <div className="space-y-16 pb-10">
      {/* Hero Section */}
      <section className="border-b bg-gradient-to-b from-swarna-50/70 via-background to-bhumi-50/40">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex flex-wrap items-center gap-2">
                <Badge variant="default">Odisha Pilot Active: Talcher &amp; Angul</Badge>
                <Badge variant="bhumi">Expanding: Bhubaneswar &amp; Cuttack</Badge>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground leading-tight">
                Trusted Brokerage for{" "}
                <span className="text-swarna-700">Gold Jewellery</span> &amp;{" "}
                <span className="text-bhumi-700">Odisha Real Estate</span>
              </h1>
              <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
                SwarnaBhumi connects families across Odisha with verified jewellers, property
                owners, and RERA-registered builders—combining transparent price comparisons with
                guided visits, negotiations, and transaction tracking.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Button size="lg" asChild>
                  <Link href="/swarna">
                    <Coins className="h-5 w-5" />
                    Explore Swarna (Gold)
                  </Link>
                </Button>
                <Button size="lg" variant="bhumi" asChild>
                  <Link href="/bhumi">
                    <Building2 className="h-5 w-5" />
                    Explore Bhumi (Realty)
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/compare">
                    <Scale className="h-4 w-4" />
                    Compare Side-by-Side
                  </Link>
                </Button>
              </div>
            </div>

            {/* Live Gold Rate Card */}
            <div className="lg:col-span-5">
              <Card className="border-swarna-200 bg-card shadow-md">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-swarna-900">
                      <TrendingUp className="h-5 w-5 text-swarna-600" />
                      Today&apos;s Gold Reference Rates
                    </CardTitle>
                    <Badge variant="outline">Odisha Desk</Badge>
                  </div>
                  <CardDescription>
                    Source: {rates[0]?.source_name ?? "SwarnaBhumi Admin Desk"} &middot; Updated{" "}
                    {lastUpdated}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-3 gap-2.5">
                    {rates.map((r) => (
                      <div
                        key={r.purity}
                        className="rounded-lg border border-swarna-200 bg-swarna-50/70 p-3 text-center"
                      >
                        <div className="text-xs font-semibold text-swarna-700">{r.purity}</div>
                        <div className="mt-1 text-lg font-bold text-foreground">
                          {formatInr(Number(r.rate_per_gram_inr))}
                        </div>
                        <div className="text-[11px] text-muted-foreground">per gram</div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Indicative benchmark rates for estimate comparisons. Final GST invoice is issued
                    by the partner jeweller at showroom billing.
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" asChild className="w-full">
                      <Link href="/swarna#calculator">Open Gold Rate Calculator</Link>
                    </Button>
                    <Button size="sm" asChild className="w-full">
                      <Link href="/swarna">Browse {formatInr(rate22k)}/g Jewellery</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Dual Vertical Overview */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="border-swarna-200 bg-gradient-to-br from-swarna-50/60 to-card">
            <CardHeader>
              <Badge variant="default" className="w-fit">
                Swarna Vertical
              </Badge>
              <CardTitle className="text-2xl mt-2">Gold &amp; BIS-Aware Jewellery</CardTitle>
              <CardDescription>
                Compare making charges, wastage, purity, and savings schemes across verified
                showrooms in Talcher, Angul &amp; Bhubaneswar.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 text-swarna-600 shrink-0" />
                  Transparent breakdown: Gold Value + Making + Wastage + 3% GST
                </li>
                <li className="flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 text-swarna-600 shrink-0" />
                  BIS license &amp; HUID verification guidance on every showroom
                </li>
                <li className="flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 text-swarna-600 shrink-0" />
                  Book showroom appointments &amp; product reservations with rep support
                </li>
              </ul>
              <Button asChild>
                <Link href="/swarna">
                  Browse Swarna Catalogue <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="border-bhumi-200 bg-gradient-to-br from-bhumi-50/60 to-card">
            <CardHeader>
              <Badge variant="bhumi" className="w-fit">
                Bhumi Vertical
              </Badge>
              <CardTitle className="text-2xl mt-2">Odisha Land &amp; Real Estate</CardTitle>
              <CardDescription>
                Discover residential &amp; commercial plots, houses, and ORERA-registered apartments
                with guided site visits and assisted negotiation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-bhumi-600 shrink-0" />
                  Separate seller verification &amp; property document review tracking
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-bhumi-600 shrink-0" />
                  Compare ₹/sq.ft, road access, utilities, dimensions &amp; RERA status
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-bhumi-600 shrink-0" />
                  Interactive OpenStreetMap views &amp; guided site visit scheduling
                </li>
              </ul>
              <Button variant="bhumi" asChild>
                <Link href="/bhumi">
                  Browse Bhumi Properties <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Featured Swarna */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Featured Jewellery Listings</h2>
            <p className="text-sm text-muted-foreground">
              Indicative estimates computed from today&apos;s live reference gold rates.
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/swarna">View All Jewellery</Link>
          </Button>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {featuredProducts.map((item) => {
            const breakdown = calculateGoldPriceBreakdown({
              purity: item.purity,
              ratePerGramInr: rateMap.get(item.purity) ?? rate22k,
              netGoldWeightG: Number(item.net_gold_weight_g),
              makingChargeType: item.making_charge_type,
              makingChargeValue: Number(item.making_charge_value),
              wastagePct: Number(item.wastage_pct),
              stoneChargesInr: Number(item.stone_charges_inr),
              gstPct: Number(item.gst_pct),
            });
            return (
              <Card key={item.id} className="overflow-hidden flex flex-col">
                <div className="aspect-[16/10] bg-swarna-50 border-b overflow-hidden">
                  <img
                    src={item.image_urls?.[0] || "/images/swarna-necklace.svg"}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="default">{item.purity}</Badge>
                    <span className="text-xs text-muted-foreground">{item.city_name}</span>
                  </div>
                  <CardTitle className="text-base line-clamp-1 mt-1">{item.name}</CardTitle>
                  <CardDescription className="line-clamp-1">{item.shop_name}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-3">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-xs text-muted-foreground block">Estimated Total</span>
                      <span className="text-lg font-bold text-foreground">
                        {formatInr(breakdown.estimatedTotalInr)}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {Number(item.net_gold_weight_g).toFixed(2)}g net gold
                    </span>
                  </div>
                  <Button asChild size="sm" className="w-full">
                    <Link href={`/swarna/${item.slug}`}>Inspect &amp; Enquire</Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Featured Bhumi */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Featured Odisha Properties</h2>
            <p className="text-sm text-muted-foreground">
              Verified seller partners with transparent RERA &amp; document review indicators.
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/bhumi">View All Properties</Link>
          </Button>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {featuredProperties.map((prop) => (
            <Card key={prop.id} className="overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-bhumi-50 border-b overflow-hidden">
                <img
                  src={prop.image_urls?.[0] || "/images/bhumi-plot.svg"}
                  alt={prop.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="bhumi">{prop.property_type.replace("_", " ")}</Badge>
                  <Badge variant="outline" className="text-[11px]">
                    Docs: {prop.document_review_status.replaceAll("_", " ")}
                  </Badge>
                </div>
                <CardTitle className="text-base line-clamp-2 mt-1">{prop.title}</CardTitle>
                <CardDescription className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {prop.city_name}, {prop.district_name}
                </CardDescription>
              </CardHeader>
              <CardContent className="mt-auto space-y-3">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-xs text-muted-foreground block">Asking Price</span>
                    <span className="text-lg font-bold text-foreground">
                      {formatInr(Number(prop.total_price_inr))}
                    </span>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <div>{Number(prop.area_sqft).toLocaleString("en-IN")} sq.ft</div>
                    <div>{formatInr(Number(prop.price_per_sqft_inr))}/sq.ft</div>
                  </div>
                </div>
                <Button asChild variant="bhumi" size="sm" className="w-full">
                  <Link href={`/bhumi/${prop.slug}`}>View Details &amp; Map</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Odisha Operational Footprint & Journey */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-bhumi-600" />
              Odisha Operational Coverage
            </CardTitle>
            <CardDescription>
              Configurable statewide hierarchy (India &rarr; Odisha &rarr; District &rarr; City
              &rarr; Locality).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {cities.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border p-3 text-sm"
                >
                  <div>
                    <div className="font-semibold">{c.name}</div>
                    <div className="text-xs text-muted-foreground">{c.district_name} District</div>
                  </div>
                  <Badge
                    variant={
                      c.is_pilot ? "success" : c.is_operational ? "bhumi" : "outline"
                    }
                  >
                    {c.is_pilot
                      ? "Pilot Active"
                      : c.is_operational
                      ? "Operational"
                      : "Upcoming"}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-5 w-5 text-swarna-600" />
              How SwarnaBhumi Brokerage Works
            </CardTitle>
            <CardDescription>
              Guided end-to-end transaction support without blind checkouts.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            {[
              "1. Discover Verified Listings",
              "2. Compare Rates & Specs",
              "3. Inspect Verification Docs",
              "4. Connect with Local Rep",
              "5. Showroom or Site Visit",
              "6. Assisted Negotiation",
              "7. Booking Request & Terms",
              "8. Seller Invoice & Completion",
            ].map((step) => (
              <div key={step} className="rounded-lg border bg-muted/40 p-3 font-medium">
                {step}
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
