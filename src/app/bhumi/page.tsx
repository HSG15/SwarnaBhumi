"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Building2,
  Heart,
  MapPin,
  Scale,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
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

  const [q, setQ] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [cityId, setCityId] = useState("");
  const [localityId, setLocalityId] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minArea, setMinArea] = useState("");
  const [sellerType, setSellerType] = useState("");

  useEffect(() => {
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
    setLoading(true);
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
      })
      .finally(() => setLoading(false));
  }, [q, districtId, cityId, localityId, propertyType, maxPrice, minArea, sellerType]);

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
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="rounded-2xl border border-bhumi-200 bg-gradient-to-r from-bhumi-50 via-card to-bhumi-50/40 p-6 sm:p-8 space-y-2">
        <Badge variant="bhumi">Bhumi &middot; Land &amp; Real Estate Brokerage</Badge>
        <h1 className="text-3xl font-bold tracking-tight">
          Discover Verified Odisha Plots, Homes &amp; Commercial Properties
        </h1>
        <p className="text-sm text-muted-foreground max-w-3xl">
          Search across Talcher, Angul, and Bhubaneswar with clear RERA visibility, separate
          document-review tracking, OpenStreetMap views, and sales-assisted site visits.
        </p>
      </div>

      {/* Filters */}
      <Card>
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-bhumi-200 bg-bhumi-50 px-3 py-2 text-sm">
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
                <Button size="sm" variant="bhumi" asChild>
                  <Link href="/compare?tab=bhumi">
                    <Scale className="h-4 w-4" />
                    Compare Properties
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Grid */}
      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="h-96 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : properties.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Building2 className="mx-auto h-8 w-8 text-bhumi-600" />
          <h3 className="text-lg font-semibold">No Published Properties in Selected Filter</h3>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto">
            SwarnaBhumi never shows unverified or fabricated listings in cities where local partner
            onboarding is still upcoming. Try Talcher, Angul, or Bhubaneswar.
          </p>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {properties.map((prop) => {
            const compared = compareIds.includes(prop.id);
            const saved = savedIds.has(prop.id);
            return (
              <Card key={prop.id} className="overflow-hidden flex flex-col">
                <div className="aspect-[16/10] bg-bhumi-50 border-b relative overflow-hidden">
                  <img
                    src={prop.image_urls?.[0] || "/images/bhumi-plot.svg"}
                    alt={prop.title}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => toggleFavourite(prop.id)}
                    aria-label="Toggle Favourite"
                    className="absolute top-2.5 right-2.5 rounded-full bg-card/90 p-2 shadow-sm hover:bg-card"
                  >
                    <Heart
                      className={`h-4 w-4 ${saved ? "fill-red-500 text-red-500" : "text-foreground"}`}
                    />
                  </button>
                </div>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Badge variant="bhumi">{prop.property_type.replaceAll("_", " ")}</Badge>
                    <Badge variant="outline" className="text-[11px]">
                      Docs: {prop.document_review_status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <CardTitle className="text-base line-clamp-2 mt-1">{prop.title}</CardTitle>
                  <CardDescription className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {prop.locality_name ? `${prop.locality_name}, ` : ""}
                    {prop.city_name}, {prop.district_name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-3 text-sm">
                  <div className="rounded-lg bg-muted/50 p-2.5 space-y-1 text-xs">
                    <div className="flex justify-between font-semibold text-sm">
                      <span>{formatInr(Number(prop.total_price_inr))}</span>
                      <span className="text-bhumi-700">
                        {formatInr(Number(prop.price_per_sqft_inr))}/sq.ft
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Area: {Number(prop.area_sqft).toLocaleString("en-IN")} sq.ft</span>
                      <span>{prop.dimensions || prop.availability_status}</span>
                    </div>
                    <div className="flex items-center gap-1 text-muted-foreground pt-1 border-t">
                      <ShieldCheck className="h-3.5 w-3.5 text-bhumi-600 shrink-0" />
                      <span className="truncate">
                        {prop.partner_business_name} ({prop.partner_verification_badge.replaceAll("_", " ")})
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant="bhumi" className="flex-1">
                      <Link href={`/bhumi/${prop.slug}`}>Inspect &amp; Site Visit</Link>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={compared ? "default" : "outline"}
                      onClick={() => toggleCompare(prop.id)}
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
    </div>
  );
}
