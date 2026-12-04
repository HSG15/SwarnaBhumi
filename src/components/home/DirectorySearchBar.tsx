"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building2, Coins, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DirectoryCityOption {
  id: string;
  name: string;
  district_name: string;
  is_operational: boolean;
}

const GOLD_KEYWORDS = [
  "gold",
  "jewel",
  "necklace",
  "haram",
  "bangle",
  "kada",
  "ring",
  "earring",
  "jhumka",
  "coin",
  "bar",
  "mangalsutra",
  "chain",
  "huid",
  "bis",
  "22k",
  "24k",
  "18k",
  "916",
  "making",
  "scheme",
  "rate",
  "showroom",
  "swarna",
];

function inferTargetVertical(query: string): "swarna" | "bhumi" {
  const lower = query.toLowerCase();
  if (GOLD_KEYWORDS.some((kw) => lower.includes(kw))) {
    return "swarna";
  }
  return "bhumi";
}

export function DirectorySearchBar({
  cities,
}: {
  cities: DirectoryCityOption[];
}) {
  const router = useRouter();
  const [vertical, setVertical] = useState<"all" | "bhumi" | "swarna">("all");
  const [cityId, setCityId] = useState("");
  const [query, setQuery] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    const target = vertical === "all" ? inferTargetVertical(trimmed) : vertical;
    const params = new URLSearchParams();
    if (trimmed) params.set("q", trimmed);
    if (cityId) params.set("cityId", cityId);
    const qs = params.toString();
    router.push(`/${target}${qs ? `?${qs}` : ""}`);
  }

  return (
    <div className="space-y-3">
      {/* Vertical Scope Switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setVertical("all")}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
            vertical === "all"
              ? "bg-bhumi-900 text-ivory-50"
              : "bg-card border border-ivory-300 text-foreground/75 hover:bg-ivory-200/70"
          )}
        >
          All Directory
        </button>
        <button
          type="button"
          onClick={() => setVertical("bhumi")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
            vertical === "bhumi"
              ? "bg-bhumi-700 text-ivory-50"
              : "bg-card border border-bhumi-200 text-bhumi-700 hover:bg-bhumi-50"
          )}
        >
          <Building2 className="h-3.5 w-3.5" />
          Bhumi · Real Estate
        </button>
        <button
          type="button"
          onClick={() => setVertical("swarna")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
            vertical === "swarna"
              ? "bg-swarna-600 text-ivory-50"
              : "bg-card border border-swarna-200 text-swarna-700 hover:bg-swarna-50"
          )}
        >
          <Coins className="h-3.5 w-3.5" />
          Swarna · Gold &amp; Jewellery
        </button>
      </div>

      {/* Justdial-inspired Unified Search Container */}
      <form
        onSubmit={handleSearch}
        className="flex flex-col sm:flex-row items-stretch rounded-xl border border-ivory-300 bg-card p-1.5 shadow-sm focus-within:border-bhumi-600 focus-within:ring-1 focus-within:ring-bhumi-600/30 gap-1.5 sm:gap-0"
      >
        <div className="relative flex items-center sm:w-52 sm:border-r sm:border-ivory-300">
          <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-bhumi-600" />
          <select
            aria-label="Select Odisha city"
            value={cityId}
            onChange={(e) => setCityId(e.target.value)}
            className="h-11 w-full appearance-none rounded-lg sm:rounded-none bg-transparent pl-9 pr-7 text-sm font-medium text-foreground focus:outline-none"
          >
            <option value="">All Odisha Cities</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.is_operational ? "" : " (Soon)"}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            aria-label="Search SwarnaBhumi directory"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              vertical === "swarna"
                ? "Search 22K necklaces, gold rates, showrooms, or schemes..."
                : vertical === "bhumi"
                ? "Search residential plots, flats, villas, Patia, Talcher..."
                : "Search plots, apartments, 22K jewellery, gold rates, or showrooms..."
            }
            className="h-11 w-full bg-transparent pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/80 focus:outline-none"
          />
        </div>

        <Button
          type="submit"
          size="lg"
          variant={vertical === "swarna" ? "swarna" : "default"}
          className="h-11 rounded-lg px-6 text-sm font-semibold shrink-0"
        >
          <Search className="h-4 w-4" />
          Search
        </Button>
      </form>
    </div>
  );
}
