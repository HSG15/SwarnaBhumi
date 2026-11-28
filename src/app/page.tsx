import Link from "next/link";
import { ArrowUpRight, BadgeCheck, CheckCircle2, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { HeroEditorialArtwork } from "@/components/home/HeroEditorialArtwork";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const rate24k = Number(rates.find((r) => r.purity === "24K")?.rate_per_gram_inr ?? 7840);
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
    <div className="bg-card">
      {/* 1. Editorial Luxury Hero Section */}
      <section className="border-b border-ivory-300 bg-ivory-100">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-7">
              <div className="flex items-center gap-3">
                <span className="h-[1px] w-7 bg-swarna-500" />
                <span className="eyebrow-label">
                  Odisha&apos;s Trusted Brokerage &middot; Talcher &amp; Angul Pilot
                </span>
              </div>

              <h1 className="font-editorial text-5xl sm:text-6xl lg:text-[4.25rem] font-semibold leading-[1.03] text-bhumi-900">
                Good choices
                <br />
                begin with{" "}
                <span className="italic font-semibold text-swarna-600">clarity.</span>
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-muted-foreground max-w-xl">
                Compare verified jewellery and Odisha real estate in one trusted place. Understand
                making charges, inspect RERA and property records, and connect directly with
                guided visits.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button size="lg" variant="swarna" asChild>
                  <Link href="/swarna">
                    Explore Swarna
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/bhumi">
                    Explore Bhumi
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Link
                  href="/compare"
                  className="inline-flex items-center gap-1 px-2 py-2 text-xs font-medium uppercase tracking-[0.12em] text-bhumi-700 hover:text-swarna-700 transition-colors whitespace-nowrap"
                >
                  Compare
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-bhumi-600 shrink-0" />
                <span>
                  Verified partners across Talcher, Angul &amp; Bhubaneswar &middot; Transparent
                  brokerage facilitation
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroEditorialArtwork rate22k={rate22k} rate24k={rate24k} />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Dual Editorial Vertical Showcase ("What are you looking for?") */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-9">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="eyebrow-label">Explore SwarnaBhumi</span>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-bhumi-900">
              What are you looking for?
            </h2>
          </div>
          <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
            Choose your path. We&apos;ll help you compare verified options with complete clarity.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* 01 / SWARNA */}
          <Link
            href="/swarna"
            className="group relative flex flex-col justify-between rounded-md border border-swarna-200/80 bg-swarna-100/75 p-8 sm:p-10 transition-all duration-300 hover:border-swarna-500/70 hover:bg-swarna-100"
          >
            <div className="space-y-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-swarna-700">
                01 / Swarna
              </div>
              <Sparkles className="h-6 w-6 text-swarna-700 stroke-[1.5]" />
              <div className="space-y-2.5">
                <h3 className="font-editorial text-3xl font-semibold text-bhumi-900">
                  Gold, with a clearer view.
                </h3>
                <p className="text-sm leading-relaxed text-bhumi-900/75 max-w-md">
                  Compare making charges, wastage, purity breakdowns, BIS HUID awareness, and
                  monthly jewellery savings schemes across verified showrooms.
                </p>
              </div>
            </div>
            <div className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-bhumi-900 group-hover:text-swarna-700 transition-colors">
              Explore gold &amp; jewellery
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </Link>

          {/* 02 / BHUMI */}
          <Link
            href="/bhumi"
            className="group relative flex flex-col justify-between rounded-md border border-bhumi-200/80 bg-bhumi-100/75 p-8 sm:p-10 transition-all duration-300 hover:border-bhumi-600/50 hover:bg-bhumi-100"
          >
            <div className="space-y-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-bhumi-600">
                02 / Bhumi
              </div>
              <ShieldCheck className="h-6 w-6 text-bhumi-700 stroke-[1.5]" />
              <div className="space-y-2.5">
                <h3 className="font-editorial text-3xl font-semibold text-bhumi-900">
                  Find a place to call yours.
                </h3>
                <p className="text-sm leading-relaxed text-bhumi-900/75 max-w-md">
                  Discover plots, houses, and ORERA-tracked homes across Odisha with separate
                  seller verification, document review status, and guided site visits.
                </p>
              </div>
            </div>
            <div className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-bhumi-900 group-hover:text-bhumi-700 transition-colors">
              Explore land &amp; property
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </Link>
        </div>
      </section>

      {/* 3. Financial-Grade Gold Reference Panel */}
      <section className="border-y border-ivory-300 bg-ivory-100/80">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-2">
              <span className="eyebrow-label">Swarna Benchmark Desk</span>
              <h2 className="font-editorial text-3xl font-semibold text-bhumi-900">
                Today&apos;s Gold Reference Rates
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Source: {rates[0]?.source_name ?? "SwarnaBhumi Admin Desk"} &middot; Updated{" "}
                {lastUpdated}. Indicative benchmark for cost transparency; final GST invoice is
                issued by the partner jeweller.
              </p>
            </div>
            <div className="lg:col-span-5 grid grid-cols-3 gap-3">
              {rates.map((r) => (
                <div
                  key={r.purity}
                  className="rounded-md border border-ivory-300 bg-card px-4 py-3.5 text-center"
                >
                  <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-swarna-700">
                    {r.purity} Gold
                  </div>
                  <div className="mt-1 font-serif text-2xl font-semibold text-bhumi-900">
                    {formatInr(Number(r.rate_per_gram_inr))}
                  </div>
                  <div className="text-[11px] text-muted-foreground">per gram</div>
                </div>
              ))}
            </div>
            <div className="lg:col-span-2 flex flex-col gap-2">
              <Button variant="swarna" size="sm" asChild>
                <Link href="/swarna#calculator">Rate Calculator</Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/swarna">All Jewellery</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Curated Swarna Selection */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ivory-300 pb-5">
          <div>
            <span className="eyebrow-label">Curated Jewellery</span>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-bhumi-900 mt-1">
              Featured Swarna Pieces
            </h2>
          </div>
          <Link
            href="/swarna"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-bhumi-700 hover:text-swarna-700 transition-colors"
          >
            View complete Swarna catalogue
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-7 md:grid-cols-3">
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
              <Link
                key={item.id}
                href={`/swarna/${item.slug}`}
                className="group flex flex-col rounded-md border border-ivory-300 bg-card overflow-hidden luxury-card-hover"
              >
                <div className="aspect-[4/3] bg-swarna-50 border-b border-ivory-300 overflow-hidden">
                  <img
                    src={item.image_urls?.[0] || "/images/swarna-necklace.svg"}
                    alt={item.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Badge variant="default">{item.purity}</Badge>
                      <span className="text-xs text-muted-foreground">{item.city_name}</span>
                    </div>
                    <h3 className="font-serif text-xl font-semibold text-bhumi-900 group-hover:text-swarna-700 transition-colors">
                      {item.name}
                    </h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <BadgeCheck className="h-3.5 w-3.5 text-swarna-600 shrink-0" />
                      {item.shop_name}
                    </p>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-ivory-300/70 pt-3">
                    <div>
                      <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground block">
                        Est. Total
                      </span>
                      <span className="font-serif text-xl font-semibold text-bhumi-900">
                        {formatInr(breakdown.estimatedTotalInr)}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {Number(item.net_gold_weight_g).toFixed(2)} g net
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 5. Curated Bhumi Properties */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ivory-300 pb-5">
          <div>
            <span className="eyebrow-label text-bhumi-600">Curated Real Estate</span>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-bhumi-900 mt-1">
              Featured Odisha Properties
            </h2>
          </div>
          <Link
            href="/bhumi"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-bhumi-700 hover:text-bhumi-500 transition-colors"
          >
            View complete Bhumi catalogue
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-7 md:grid-cols-3">
          {featuredProperties.map((prop) => (
            <Link
              key={prop.id}
              href={`/bhumi/${prop.slug}`}
              className="group flex flex-col rounded-md border border-ivory-300 bg-card overflow-hidden luxury-card-hover"
            >
              <div className="aspect-[4/3] bg-bhumi-50 border-b border-ivory-300 overflow-hidden">
                <img
                  src={prop.image_urls?.[0] || "/images/bhumi-plot.svg"}
                  alt={prop.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="bhumi">{prop.property_type.replaceAll("_", " ")}</Badge>
                    <Badge variant="outline">
                      Docs: {prop.document_review_status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <h3 className="font-serif text-xl font-semibold text-bhumi-900 line-clamp-2 group-hover:text-bhumi-600 transition-colors">
                    {prop.title}
                  </h3>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-bhumi-600" />
                    {prop.city_name}, {prop.district_name}
                  </p>
                </div>
                <div className="flex items-baseline justify-between border-t border-ivory-300/70 pt-3">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground block">
                      Asking Price
                    </span>
                    <span className="font-serif text-xl font-semibold text-bhumi-900">
                      {formatInr(Number(prop.total_price_inr))}
                    </span>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <div>{Number(prop.area_sqft).toLocaleString("en-IN")} sq.ft</div>
                    <div>{formatInr(Number(prop.price_per_sqft_inr))}/sq.ft</div>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 6. Editorial Journey Strip & Odisha Regional Footprint */}
      <section className="border-t border-ivory-300 bg-ivory-100/75">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-10">
          <div className="grid gap-6 sm:grid-cols-4 border-b border-ivory-300 pb-10">
            {[
              { n: "01", title: "Compare your options", desc: "Side-by-side making charges & ₹/sq.ft" },
              { n: "02", title: "Understand the details", desc: "Separate seller & document reviews" },
              { n: "03", title: "Visit with guidance", desc: "Coordinated showroom & site visits" },
              { n: "04", title: "Connect with confidence", desc: "Audited booking & milestone tracking" },
            ].map((step) => (
              <div key={step.n} className="space-y-1">
                <div className="font-serif text-2xl font-semibold text-swarna-600">{step.n}</div>
                <div className="text-sm font-semibold text-bhumi-900">{step.title}</div>
                <p className="text-xs text-muted-foreground">{step.desc}</p>
              </div>
            ))}
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-editorial text-2xl font-semibold text-bhumi-900">
                Odisha Operational Coverage
              </h3>
              <span className="text-xs text-muted-foreground">
                Zero fabricated listings shown in upcoming expansion regions
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {cities.map((c) => (
                <div
                  key={c.id}
                  className="rounded-md border border-ivory-300 bg-card px-4 py-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-bhumi-900">{c.name}</div>
                    <div className="text-[11px] text-muted-foreground">{c.district_name}</div>
                  </div>
                  <Badge
                    variant={c.is_pilot ? "success" : c.is_operational ? "bhumi" : "outline"}
                    className="w-fit"
                  >
                    {c.is_pilot ? "Pilot Active" : c.is_operational ? "Operational" : "Upcoming"}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
