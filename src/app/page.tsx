import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building,
  Building2,
  Calculator,
  Coins,
  Gem,
  Headphones,
  Home,
  Landmark,
  MapPin,
  Scale,
  Sparkles,
  Store,
  Trees,
  TrendingUp,
} from "lucide-react";
import { DirectorySearchBar } from "@/components/home/DirectorySearchBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  listCurrentGoldRates,
  listGeographyHierarchy,
  listPublishedBhumiProperties,
  listPublishedSwarnaProducts,
} from "@/lib/repositories/catalog";
import { formatInr } from "@/lib/services/gold-calculator";
import type { MakingChargeType, Purity } from "@/lib/types/domain";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface DiscoveryCardItem {
  title: string;
  description: string;
  cta: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const BHUMI_DISCOVERY_CARDS: DiscoveryCardItem[] = [
  {
    title: "Find properties",
    description: "Explore homes, apartments, villas and plots.",
    cta: "Browse properties",
    href: "/bhumi",
    icon: Home,
  },
  {
    title: "Compare projects",
    description: "Review prices, areas, amenities and timelines.",
    cta: "Compare projects",
    href: "/compare?tab=bhumi",
    icon: ArrowLeftRight,
  },
  {
    title: "Explore locations",
    description: "Narrow your search by city and locality.",
    cta: "Explore locations",
    href: "/bhumi#locations",
    icon: MapPin,
  },
  {
    title: "Connect with experts",
    description: "Request a callback from a participating builder or agent.",
    cta: "Make an enquiry",
    href: "/bhumi#expert-enquiry",
    icon: Headphones,
  },
];

const SWARNA_DISCOVERY_CARDS: DiscoveryCardItem[] = [
  {
    title: "Gold rate tracker",
    description: "Explore available rates by purity and market.",
    cta: "View rates",
    href: "/swarna#rates",
    icon: TrendingUp,
  },
  {
    title: "Store comparison",
    description: "Compare pricing and making-charge structures.",
    cta: "Compare stores",
    href: "/compare?tab=swarna",
    icon: Scale,
  },
  {
    title: "Gold savings schemes",
    description: "Review scheme terms, tenure and benefits.",
    cta: "Explore schemes",
    href: "/swarna#schemes",
    icon: Gem,
  },
  {
    title: "Jewellery cost estimator",
    description: "Estimate a bill from weight, rate and charges.",
    cta: "Calculate cost",
    href: "/swarna#calculator",
    icon: Calculator,
  },
];

const PROPERTY_QUICK_CATEGORIES = [
  { label: "Residential Plots", type: "residential_plot", icon: Landmark },
  { label: "Apartments", type: "apartment", icon: Building2 },
  { label: "Houses", type: "independent_house", icon: Home },
  { label: "Villas", type: "villa", icon: Building },
  { label: "Commercial", type: "commercial_plot", icon: Store },
  { label: "Agri Land", type: "agricultural_land", icon: Trees },
];

function DiscoveryGridSection({
  heading,
  subtitle,
  badgeLabel,
  viewAllHref,
  viewAllLabel,
  theme,
  cards,
}: {
  heading: string;
  subtitle: string;
  badgeLabel: string;
  viewAllHref: string;
  viewAllLabel: string;
  theme: "bhumi" | "swarna";
  cards: DiscoveryCardItem[];
}) {
  const isBhumi = theme === "bhumi";

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-bhumi-900">
              {heading}
            </h2>
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-medium",
                isBhumi
                  ? "bg-bhumi-100 text-bhumi-700"
                  : "bg-swarna-100 text-swarna-700"
              )}
            >
              {badgeLabel}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>

        <Link
          href={viewAllHref}
          className={cn(
            "inline-flex items-center gap-1 text-sm font-semibold transition-colors",
            isBhumi
              ? "text-bhumi-700 hover:text-bhumi-900"
              : "text-swarna-700 hover:text-swarna-900"
          )}
        >
          {viewAllLabel}
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              href={card.href}
              className={cn(
                "group flex flex-col justify-between rounded-xl border p-4 sm:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm",
                isBhumi
                  ? "border-bhumi-200/90 bg-[#F3F8F5] hover:border-bhumi-500/60 hover:bg-[#EAF3EE]"
                  : "border-swarna-200/90 bg-[#FBF6EA] hover:border-swarna-500/60 hover:bg-[#F6ECD4]"
              )}
            >
              <div>
                <div
                  className={cn(
                    "mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg transition-colors",
                    isBhumi
                      ? "bg-bhumi-100 text-bhumi-700 group-hover:bg-bhumi-200/80"
                      : "bg-swarna-100 text-swarna-700 group-hover:bg-swarna-200/80"
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-[15px] sm:text-base font-semibold text-bhumi-900 leading-snug">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-bhumi-900/75">
                  {card.description}
                </p>
              </div>

              <div
                className={cn(
                  "mt-4 inline-flex items-center gap-1 text-xs sm:text-[13px] font-semibold",
                  isBhumi ? "text-bhumi-700" : "text-swarna-700"
                )}
              >
                <span>{card.cta}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default async function HomePage() {
  const [{ currentRates }, swarnaData, bhumiProps, geo] = await Promise.all([
    listCurrentGoldRates(),
    listPublishedSwarnaProducts({ limit: 3 }),
    listPublishedBhumiProperties({ limit: 3 }),
    listGeographyHierarchy(),
  ]);

  const rates = currentRates as Array<{
    purity: Purity;
    rate_per_gram_inr: string | number;
    source_name: string;
    effective_date: string;
  }>;

  const categories = (swarnaData.categories ?? []) as Array<{
    id: string;
    name: string;
    slug: string;
  }>;

  const featuredProducts = swarnaData.products as Array<{
    id: string;
    slug: string;
    name: string;
    purity: Purity;
    net_gold_weight_g: number;
    making_charge_type: MakingChargeType;
    making_charge_value: number;
    wastage_pct: number;
    stone_charges_inr: number;
    gst_pct: number;
    image_urls: string[];
    shop_name: string;
    city_name: string;
    priceBreakdown: { estimatedTotalInr: number };
  }>;

  const featuredProperties = bhumiProps as Array<{
    id: string;
    slug: string;
    title: string;
    property_type: string;
    total_price_inr: string | number;
    area_sqft: string | number;
    price_per_sqft_inr: string | number;
    document_review_status: string;
    rera_number: string | null;
    image_urls: string[];
    city_name: string;
    district_name: string;
  }>;

  const cities = geo.cities as Array<{
    id: string;
    name: string;
    district_name: string;
    is_pilot: boolean;
    is_operational: boolean;
  }>;

  const lastUpdated = rates[0]?.effective_date
    ? new Date(rates[0].effective_date).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Admin Managed";

  return (
    <div className="bg-background">
      {/* 1. Directory Search & Quick Discovery Header */}
      <section className="border-b border-ivory-300 bg-ivory-100">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <h1 className="text-2xl sm:text-3xl lg:text-[2rem] font-bold tracking-tight text-bhumi-900 leading-tight">
                Find verified Odisha real estate &amp; gold in one directory
              </h1>
              <p className="text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
                Search plots, homes, verified builders, 22K jewellery stores, and live gold rates
                across Talcher, Angul, Bhubaneswar and beyond.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button size="sm" variant="default" asChild>
                <Link href="/bhumi">
                  <Building2 className="h-4 w-4" />
                  Explore Bhumi
                </Link>
              </Button>
              <Button size="sm" variant="swarna" asChild>
                <Link href="/swarna">
                  <Coins className="h-4 w-4" />
                  Explore Swarna
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link href="/compare">
                  <Scale className="h-4 w-4" />
                  Compare
                </Link>
              </Button>
            </div>
          </div>

          <DirectorySearchBar cities={cities} />

          {/* Compact Popular Categories Row (Justdial-inspired Icon Strip) */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-bhumi-900">
                Popular categories
              </span>
              <span className="text-xs text-muted-foreground">
                Tap a category to filter listings
              </span>
            </div>
            <div className="grid grid-cols-2 min-[480px]:grid-cols-5 lg:grid-cols-10 gap-2.5">
              {PROPERTY_QUICK_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                return (
                  <Link
                    key={cat.type}
                    href={`/bhumi?propertyType=${cat.type}`}
                    className="group flex flex-col items-center gap-2 rounded-xl border border-bhumi-200/80 bg-card p-3 text-center transition-all hover:border-bhumi-500/60 hover:bg-bhumi-50/70"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-bhumi-50 text-bhumi-700 transition-colors group-hover:bg-bhumi-100">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-medium text-bhumi-900 leading-tight line-clamp-2">
                      {cat.label}
                    </span>
                  </Link>
                );
              })}

              {categories.slice(0, 4).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/swarna?category=${cat.slug}`}
                  className="group flex flex-col items-center gap-2 rounded-xl border border-swarna-200/90 bg-card p-3 text-center transition-all hover:border-swarna-500/60 hover:bg-swarna-50/75"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-swarna-50 text-swarna-700 transition-colors group-hover:bg-swarna-100">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-medium text-bhumi-900 leading-tight line-clamp-2">
                    {cat.name}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Bhumi Discovery Section — Green Theme (4-Card Grid) */}
      <div className="bg-card border-b border-ivory-300/80">
        <DiscoveryGridSection
          heading="Explore Bhumi"
          subtitle="Discover verified Odisha properties, compare projects and request direct builder callbacks."
          badgeLabel="Real Estate · Green Theme"
          viewAllHref="/bhumi"
          viewAllLabel="All Bhumi properties"
          theme="bhumi"
          cards={BHUMI_DISCOVERY_CARDS}
        />
      </div>

      {/* 3. Swarna Discovery Section — Gold Theme (4-Card Grid) */}
      <div className="bg-ivory-50/60 border-b border-ivory-300/80">
        <DiscoveryGridSection
          heading="Explore Swarna"
          subtitle="Track gold rates by purity, compare making charges, review schemes and estimate jewellery bills."
          badgeLabel="Gold & Jewellery · Gold Theme"
          viewAllHref="/swarna"
          viewAllLabel="All Swarna jewellery"
          theme="swarna"
          cards={SWARNA_DISCOVERY_CARDS}
        />
      </div>

      {/* 4. Today's Gold Reference Rates */}
      <section className="border-b border-ivory-300 bg-card">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="rounded-xl border border-swarna-200/90 bg-ivory-100/70 p-5 sm:p-6">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5 space-y-1.5">
                <span className="text-xs font-semibold text-swarna-700">
                  Swarna Benchmark Desk
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-bhumi-900">
                  Today&apos;s Gold Reference Rates
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Source: {rates[0]?.source_name ?? "SwarnaBhumi Admin Desk"} &middot; Updated{" "}
                  {lastUpdated}. Indicative rates for transparent estimate comparison.
                </p>
              </div>

              <div className="lg:col-span-5 grid grid-cols-3 gap-2.5 sm:gap-3">
                {rates.length > 0 ? (
                  rates.map((r) => (
                    <div
                      key={r.purity}
                      className="rounded-lg border border-swarna-200 bg-card px-3 py-3 text-center"
                    >
                      <div className="text-xs font-semibold text-swarna-700">
                        {r.purity} Gold
                      </div>
                      <div className="mt-1 text-lg sm:text-xl font-bold text-bhumi-900">
                        {formatInr(Number(r.rate_per_gram_inr))}
                      </div>
                      <div className="text-[11px] text-muted-foreground">per gram</div>
                    </div>
                  ))
                ) : (
                  <div className="col-span-3 rounded-lg border border-dashed border-swarna-300 bg-card px-4 py-4 text-center text-xs text-muted-foreground">
                    Live gold rates will appear here once published from the Swarna-Admin Console.
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 flex flex-row lg:flex-col gap-2">
                <Button variant="swarna" size="sm" className="flex-1" asChild>
                  <Link href="/swarna#calculator">Cost Estimator</Link>
                </Button>
                <Button variant="outline" size="sm" className="flex-1" asChild>
                  <Link href="/swarna">View Catalogue</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Featured Real Estate (Bhumi) */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-bhumi-900">
              Featured Odisha Properties
            </h2>
            <p className="text-sm text-muted-foreground">
              Active properties published by verified builders, owners and Bhumi-Admin.
            </p>
          </div>
          <Link
            href="/bhumi"
            className="inline-flex items-center gap-1 text-sm font-semibold text-bhumi-700 hover:text-bhumi-900 transition-colors"
          >
            View all properties
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featuredProperties.length === 0 && (
            <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-dashed border-bhumi-200 bg-bhumi-50/40 p-8 text-center text-sm text-muted-foreground">
              No published Bhumi properties yet. Publish listings from the Bhumi-Admin Console to
              showcase them here.
            </div>
          )}
          {featuredProperties.map((prop) => (
            <Link
              key={prop.id}
              href={`/bhumi/${prop.slug}`}
              className="group flex flex-col rounded-xl border border-ivory-300 bg-card overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-bhumi-500/50 hover:shadow-md"
            >
              <div className="aspect-[4/3] bg-bhumi-50 border-b border-ivory-300 overflow-hidden">
                <img
                  src={prop.image_urls?.[0] || "/images/bhumi-plot.svg"}
                  alt={prop.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="bhumi">{prop.property_type.replaceAll("_", " ")}</Badge>
                    <Badge variant="outline">
                      Docs: {prop.document_review_status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <h3 className="text-base sm:text-lg font-semibold text-bhumi-900 line-clamp-2 group-hover:text-bhumi-700 transition-colors">
                    {prop.title}
                  </h3>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-bhumi-600" />
                    {prop.city_name}, {prop.district_name}
                  </p>
                </div>
                <div className="flex items-baseline justify-between border-t border-ivory-300/70 pt-3">
                  <div>
                    <span className="text-[11px] font-medium text-muted-foreground block">
                      Asking Price
                    </span>
                    <span className="text-lg font-bold text-bhumi-900">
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

      {/* 6. Featured Jewellery (Swarna) */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-bhumi-900">
              Featured Swarna Jewellery
            </h2>
            <p className="text-sm text-muted-foreground">
              Transparent making-charge and purity breakdowns from verified showrooms.
            </p>
          </div>
          <Link
            href="/swarna"
            className="inline-flex items-center gap-1 text-sm font-semibold text-swarna-700 hover:text-swarna-900 transition-colors"
          >
            View all jewellery
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featuredProducts.length === 0 && (
            <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-dashed border-swarna-200 bg-swarna-50/40 p-8 text-center text-sm text-muted-foreground">
              No published Swarna jewellery pieces yet. Publish listings from the Swarna-Admin Console
              to showcase them here.
            </div>
          )}
          {featuredProducts.map((item) => {
            const breakdown = item.priceBreakdown;
            return (
              <Link
                key={item.id}
                href={`/swarna/${item.slug}`}
                className="group flex flex-col rounded-xl border border-ivory-300 bg-card overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-swarna-500/60 hover:shadow-md"
              >
                <div className="aspect-[4/3] bg-swarna-50 border-b border-ivory-300 overflow-hidden">
                  <img
                    src={item.image_urls?.[0] || "/images/swarna-necklace.svg"}
                    alt={item.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Badge variant="default">{item.purity}</Badge>
                      <span className="text-xs text-muted-foreground">{item.city_name}</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-semibold text-bhumi-900 group-hover:text-swarna-700 transition-colors">
                      {item.name}
                    </h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <BadgeCheck className="h-3.5 w-3.5 text-swarna-600 shrink-0" />
                      {item.shop_name}
                    </p>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-ivory-300/70 pt-3">
                    <div>
                      <span className="text-[11px] font-medium text-muted-foreground block">
                        Est. Total
                      </span>
                      <span className="text-lg font-bold text-bhumi-900">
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

      {/* 7. Odisha Operational Cities Directory */}
      <section className="border-t border-ivory-300 bg-ivory-100/75">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-bhumi-900">
                Browse by Odisha City
              </h2>
              <p className="text-xs text-muted-foreground">
                Select any city to browse active property and jewellery listings.
              </p>
            </div>
            <Link
              href="/partner/apply"
              className="text-xs font-semibold text-bhumi-700 hover:underline inline-flex items-center gap-1"
            >
              Partner with SwarnaBhumi
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {cities.map((c) => (
              <Link
                key={c.id}
                href={`/bhumi?cityId=${c.id}`}
                className="rounded-xl border border-ivory-300 bg-card px-4 py-3 flex flex-col justify-between gap-2 transition-colors hover:border-bhumi-500/50 hover:bg-bhumi-50/40"
              >
                <div>
                  <div className="text-sm font-semibold text-bhumi-900">{c.name}</div>
                  <div className="text-xs text-muted-foreground">{c.district_name}</div>
                </div>
                <Badge
                  variant={c.is_pilot ? "success" : c.is_operational ? "bhumi" : "outline"}
                  className="w-fit"
                >
                  {c.is_pilot ? "Pilot Active" : c.is_operational ? "Operational" : "Upcoming"}
                </Badge>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
