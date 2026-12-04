"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Headphones,
  Heart,
  MapPin,
  Scale,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { formatInr } from "@/lib/services/gold-calculator";

interface PropertyItem {
  id: string;
  slug: string;
  title: string;
  property_type: string;
  district_name: string;
  city_name: string;
  locality_name: string | null;
  total_price_inr: string;
  area_sqft: string;
  price_per_sqft_inr: string;
  dimensions: string | null;
  road_access: string | null;
  availability_status: string;
  document_review_status: string;
  rera_number: string | null;
  partner_business_name: string;
  partner_type: string;
  partner_verification_badge: string;
  image_urls: string[];
  amenities: string[];
}

export default function BhumiPage() {
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [districts, setDistricts] = useState<Array<{ id: string; name: string }>>([]);
  const [cities, setCities] = useState<
    Array<{ id: string; district_id: string; name: string; is_operational: boolean }>
  >([]);
  const [localities, setLocalities] = useState<
    Array<{ id: string; city_id: string; name: string }>
  >([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [q, setQ] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [cityId, setCityId] = useState("");
  const [localityId, setLocalityId] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minArea, setMinArea] = useState("");
  const [sellerType, setSellerType] = useState("");
  const [paramsReady, setParamsReady] = useState(false);

  const [eqName, setEqName] = useState("");
  const [eqPhone, setEqPhone] = useState("");
  const [eqEmail, setEqEmail] = useState("");
  const [eqCityId, setEqCityId] = useState("");
  const [eqNote, setEqNote] = useState("");
  const [eqSubmitting, setEqSubmitting] = useState(false);
  const [eqResult, setEqResult] = useState<string | null>(null);
  const [eqError, setEqError] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    setQ(sp.get("q") || "");
    setDistrictId(sp.get("districtId") || "");
    const paramCity = sp.get("cityId") || "";
    setCityId(paramCity);
    if (paramCity) setEqCityId(paramCity);
    setLocalityId(sp.get("localityId") || "");
    setPropertyType(sp.get("propertyType") || "");
    setSellerType(sp.get("sellerType") || "");
    setParamsReady(true);

    try {
      const existing = JSON.parse(localStorage.getItem("sb_compare_bhumi") || "[]") as string[];
      setCompareIds(existing);
    } catch {}
    Promise.all([
      fetch("/api/geography").then((r) => r.json()),
      fetch("/api/favourites")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([geoRes, favRes]) => {
      if (geoRes?.ok) {
        setDistricts(geoRes.data.districts ?? []);
        setCities(geoRes.data.cities ?? []);
        setLocalities(geoRes.data.localities ?? []);
      }
      if (favRes?.ok) {
        const ids = (favRes.data.properties ?? []).map((p: { item_id: string }) => p.item_id);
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
    if (districtId) params.set("districtId", districtId);
    if (cityId) params.set("cityId", cityId);
    if (localityId) params.set("localityId", localityId);
    if (propertyType) params.set("propertyType", propertyType);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (minArea) params.set("minArea", minArea);
    if (sellerType) params.set("sellerType", sellerType);

    fetch(`/api/bhumi/properties?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) setProperties(res.data.properties ?? []);
        else setLoadError(res.error || "Unable to load Bhumi property catalogue.");
      })
      .catch(() => setLoadError("Unable to reach Bhumi property API."))
      .finally(() => setLoading(false));
  }, [paramsReady, q, districtId, cityId, localityId, propertyType, maxPrice, minArea, sellerType, reloadNonce]);

  const filteredCities = districtId
    ? cities.filter((c) => c.district_id === districtId)
    : cities;
  const filteredLocalities = cityId
    ? localities.filter((l) => l.city_id === cityId)
    : localities;

  function toggleCompare(id: string) {
    const next = compareIds.includes(id)
      ? compareIds.filter((x) => x !== id)
      : [...compareIds.slice(-3), id];
    setCompareIds(next);
    localStorage.setItem("sb_compare_bhumi", JSON.stringify(next));
  }

  async function toggleFavourite(id: string) {
    const res = await fetch("/api/favourites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemType: "property", itemId: id }),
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
      {/* Editorial Bhumi Banner */}
      <section className="border-b border-ivory-300 bg-bhumi-50/75">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="h-[1px] w-6 bg-bhumi-600" />
            <span className="eyebrow-label text-bhumi-700">
              02 / Bhumi &middot; Land &amp; Real Estate
            </span>
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-bhumi-900 leading-[1.08]">
            Find a place to call <span className="italic text-bhumi-600">yours.</span>
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            Explore plots, independent homes, and ORERA-tracked developments across Talcher, Angul,
            and Bhubaneswar with separate seller verification, document logs, and guided site
            visits.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        {/* Location & Budget Filters */}
        <Card id="locations" className="border-ivory-300 bg-ivory-50/70 scroll-mt-24">
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search title, road, Handidhua, Patia..."
                  className="pl-9"
                />
              </div>
              <Select
                value={districtId}
                onChange={(e) => {
                  setDistrictId(e.target.value);
                  setCityId("");
                  setLocalityId("");
                }}
              >
                <option value="">All Odisha Districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} District
                  </option>
                ))}
              </Select>
              <Select
                value={cityId}
                onChange={(e) => {
                  setCityId(e.target.value);
                  setLocalityId("");
                }}
              >
                <option value="">All Cities / Towns</option>
                {filteredCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.is_operational ? "" : "(Expansion Soon)"}
                  </option>
                ))}
              </Select>
              <Select value={localityId} onChange={(e) => setLocalityId(e.target.value)}>
                <option value="">All Localities</option>
                {filteredLocalities.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Select value={propertyType} onChange={(e) => setPropertyType(e.target.value)}>
                <option value="">All Property Types</option>
                <option value="residential_plot">Residential Plot</option>
                <option value="commercial_plot">Commercial Plot</option>
                <option value="agricultural_land">Agricultural Land</option>
                <option value="independent_house">Independent House</option>
                <option value="apartment">Apartment</option>
                <option value="villa">Villa</option>
                <option value="commercial_property">Commercial Property</option>
              </Select>
              <Select value={sellerType} onChange={(e) => setSellerType(e.target.value)}>
                <option value="">Any Seller Type</option>
                <option value="builder">Builder / Developer</option>
                <option value="property_owner">Property Owner</option>
                <option value="real_estate_agent">Approved Real Estate Agent</option>
              </Select>
              <Input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max Budget (₹)"
              />
              <Input
                type="number"
                value={minArea}
                onChange={(e) => setMinArea(e.target.value)}
                placeholder="Min Area (sq.ft)"
              />
            </div>

            {compareIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-bhumi-200 bg-bhumi-50 px-3.5 py-2.5 text-sm">
                <span>
                  <strong>{compareIds.length}</strong> property listing(s) selected for comparison
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setCompareIds([]);
                      localStorage.setItem("sb_compare_bhumi", "[]");
                    }}
                  >
                    Clear
                  </Button>
                  <Button size="sm" variant="default" asChild>
                    <Link href="/compare?tab=bhumi">
                      <Scale className="h-3.5 w-3.5" />
                      Compare Properties
                    </Link>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="h-96 animate-pulse bg-ivory-200/50" />
            ))}
          </div>
        ) : loadError ? (
          <Card className="p-10 text-center space-y-3 border-red-200 bg-red-50/40">
            <h3 className="font-serif text-2xl font-semibold text-bhumi-900">
              Unable to Load Bhumi Listings
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">{loadError}</p>
            <Button type="button" variant="outline" onClick={() => setReloadNonce((n) => n + 1)}>
              Retry
            </Button>
          </Card>
        ) : properties.length === 0 ? (
          <Card className="p-12 text-center space-y-2.5 bg-ivory-50">
            <Building2 className="mx-auto h-8 w-8 text-bhumi-600" />
            <h3 className="font-serif text-2xl font-semibold">
              No Published Properties in Selected Filter
            </h3>
            <p className="text-sm text-muted-foreground max-w-lg mx-auto">
              SwarnaBhumi never displays unverified or fabricated listings in cities where local
              partner onboarding is upcoming. Try Talcher, Angul, or Bhubaneswar.
            </p>
          </Card>
        ) : (
          <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">
            {properties.map((prop) => {
              const compared = compareIds.includes(prop.id);
              const saved = savedIds.has(prop.id);
              return (
                <Card key={prop.id} className="overflow-hidden flex flex-col luxury-card-hover">
                  <div className="aspect-[4/3] bg-bhumi-50 border-b border-ivory-300 relative overflow-hidden">
                    <img
                      src={prop.image_urls?.[0] || "/images/bhumi-plot.svg"}
                      alt={prop.title}
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                    />
                    <button
                      type="button"
                      onClick={() => toggleFavourite(prop.id)}
                      aria-label="Toggle Favourite"
                      className="absolute top-3 right-3 rounded-full border border-ivory-300 bg-card/95 p-2 transition-colors hover:bg-card"
                    >
                      <Heart
                        className={`h-4 w-4 ${saved ? "fill-red-500 text-red-500" : "text-bhumi-900"}`}
                      />
                    </button>
                  </div>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Badge variant="bhumi">{prop.property_type.replaceAll("_", " ")}</Badge>
                      <Badge variant="outline">
                        Docs: {prop.document_review_status.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <CardTitle className="mt-2 line-clamp-2">{prop.title}</CardTitle>
                    <CardDescription className="flex items-center gap-1 text-xs">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-bhumi-600" />
                      {prop.locality_name ? `${prop.locality_name}, ` : ""}
                      {prop.city_name}, {prop.district_name}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-4 text-sm">
                    <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3 space-y-1.5 text-xs">
                      <div className="flex justify-between items-baseline">
                        <span className="font-serif text-xl font-semibold text-bhumi-900">
                          {formatInr(Number(prop.total_price_inr))}
                        </span>
                        <span className="text-bhumi-700 font-medium">
                          {formatInr(Number(prop.price_per_sqft_inr))}/sq.ft
                        </span>
                      </div>
                      <div className="flex justify-between text-muted-foreground">
                        <span>Area: {Number(prop.area_sqft).toLocaleString("en-IN")} sq.ft</span>
                        <span>{prop.dimensions || prop.availability_status}</span>
                      </div>
                      <div className="flex items-center gap-1 text-muted-foreground pt-1.5 border-t border-ivory-300">
                        <ShieldCheck className="h-3.5 w-3.5 text-bhumi-600 shrink-0" />
                        <span className="truncate">
                          {prop.partner_business_name} (
                          {prop.partner_verification_badge.replaceAll("_", " ")})
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button asChild size="sm" variant="default" className="flex-1">
                        <Link href={`/bhumi/${prop.slug}`}>
                          Inspect &amp; Site Visit
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={compared ? "swarna" : "outline"}
                        onClick={() => toggleCompare(prop.id)}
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

        {/* Connect with Participating Builders & Agents */}
        <Card id="expert-enquiry" className="border-bhumi-200 bg-bhumi-50/60 scroll-mt-24">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl text-bhumi-900">
              <Headphones className="h-5 w-5 text-bhumi-700" />
              Connect with Bhumi Property Experts
            </CardTitle>
            <CardDescription>
              Request a callback from a participating builder, owner, or verified Odisha property
              advisor matched to your city and budget.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {eqResult ? (
              <div className="rounded-md border border-bhumi-200 bg-card p-5 space-y-2 text-sm">
                <p className="font-semibold text-bhumi-800 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-bhumi-600" />
                  {eqResult}
                </p>
                <p className="text-xs text-muted-foreground">
                  Track all enquiries anytime in{" "}
                  <Link href="/dashboard/customer" className="font-medium text-bhumi-700 underline">
                    Customer Dashboard
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setEqSubmitting(true);
                  setEqError(null);
                  try {
                    const res = await fetch("/api/leads", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        vertical: "bhumi",
                        leadSource: "callback_request",
                        customerName: eqName,
                        customerPhone: eqPhone,
                        customerEmail: eqEmail,
                        cityId: eqCityId || null,
                        customerRequirements: eqNote || "Property advisor & builder callback request",
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok || !data.ok) {
                      throw new Error(data.error || "Unable to submit enquiry.");
                    }
                    setEqResult(`Enquiry Submitted (${data.data.leadCode}) — an advisor will reach out shortly.`);
                  } catch (err) {
                    setEqError(err instanceof Error ? err.message : "Failed to submit enquiry.");
                  } finally {
                    setEqSubmitting(false);
                  }
                }}
                className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
              >
                <div>
                  <Label htmlFor="eqName">Full Name</Label>
                  <Input
                    id="eqName"
                    required
                    value={eqName}
                    onChange={(e) => setEqName(e.target.value)}
                    placeholder="Your name"
                    className="mt-1 bg-card"
                  />
                </div>
                <div>
                  <Label htmlFor="eqPhone">Phone Number</Label>
                  <Input
                    id="eqPhone"
                    required
                    value={eqPhone}
                    onChange={(e) => setEqPhone(e.target.value)}
                    placeholder="+91-98XXXXXXXX"
                    className="mt-1 bg-card"
                  />
                </div>
                <div>
                  <Label htmlFor="eqEmail">Email Address</Label>
                  <Input
                    id="eqEmail"
                    type="email"
                    required
                    value={eqEmail}
                    onChange={(e) => setEqEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 bg-card"
                  />
                </div>
                <div>
                  <Label htmlFor="eqCity">Preferred City</Label>
                  <Select
                    id="eqCity"
                    value={eqCityId}
                    onChange={(e) => setEqCityId(e.target.value)}
                    className="mt-1 bg-card"
                  >
                    <option value="">Any Odisha City</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <Label htmlFor="eqNote">Requirements / Preferred Locality or Budget</Label>
                  <Textarea
                    id="eqNote"
                    value={eqNote}
                    onChange={(e) => setEqNote(e.target.value)}
                    placeholder="e.g. Looking for 1500+ sq.ft residential plot or 3BHK flat near Patia or Talcher..."
                    className="mt-1 min-h-[60px] bg-card"
                  />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={eqSubmitting} className="w-full h-11">
                    {eqSubmitting ? "Submitting..." : "Make an Enquiry"}
                  </Button>
                </div>
                {eqError && (
                  <p className="sm:col-span-2 lg:col-span-4 rounded-[4px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {eqError}
                  </p>
                )}
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
