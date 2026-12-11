"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Interactive Explore Marketplace Client Component.
 * Consumes sanitized PublicPropertySearchResult from /explore Server Component.
 * Strictly sales-only at launch (rental UI/filters disabled).
 */

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronDown,
  Filter,
  GitCompareArrows,
  Heart,
  LayoutGrid,
  List,
  Map as MapIcon,
  MapPin,
  Maximize2,
  BedDouble,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import {
  PropertyCard,
  extractPropertyArea,
  extractPropertyBedrooms,
  formatINRPrice,
  formatPropertyLocation,
  getActivePromotionBadgeLabel,
  hasVerifiedCheck,
} from "@/components/PropertyCard";
import type { MapProperty } from "@/components/Map";
import type {
  PublicPropertySearchFilters,
  PublicPropertySearchResult,
  PublicPropertySortOption,
} from "@/lib/queries/properties";
import {
  getComparedPropertyIds,
  getSavedPropertyIds,
  toggleComparePropertyInStorage,
  toggleSavedPropertyInStorage,
} from "@/lib/buyer-storage";
import {
  toggleComparePropertyAction,
  toggleFavoritePropertyAction,
} from "@/app/actions/engagement";
import type { PublicPropertyDTO } from "@/types/marketplace";

const InteractiveMap = dynamic(() => import("@/components/Map"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[460px] rounded-xl border border-border bg-muted/50 flex items-center justify-center text-sm text-muted-foreground">
      Loading interactive map...
    </div>
  ),
});

export type ExplorePresentationMode = "grid" | "list" | "map";

export interface ExploreClientProps {
  result: PublicPropertySearchResult;
  initialFilters: Omit<PublicPropertySearchFilters, "client" | "now"> & {
    view?: ExplorePresentationMode;
  };
}

const CATEGORY_OPTIONS = [
  { value: "all", label: "All Categories" },
  { value: "house", label: "Houses" },
  { value: "villa", label: "Villas" },
  { value: "apartment", label: "Apartments" },
  { value: "residential_plot", label: "Residential Plots" },
  { value: "agricultural_land", label: "Agricultural Land" },
  { value: "commercial", label: "Commercial Properties" },
  { value: "commercial_plot", label: "Commercial Plots" },
  { value: "other", label: "Other Categories" },
] as const;

const SORT_OPTIONS: { value: PublicPropertySortOption; label: string }[] = [
  { value: "recent", label: "Recently Added" },
  { value: "featured", label: "Featured First" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "area_desc", label: "Area: Largest First" },
];

function buildExploreUrl(
  filters: Omit<PublicPropertySearchFilters, "client" | "now"> & {
    view?: ExplorePresentationMode;
  }
): string {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.city && filters.city !== "all") params.set("city", filters.city);
  if (filters.locality?.trim()) params.set("locality", filters.locality.trim());
  if (filters.category && filters.category !== "all") params.set("category", filters.category);
  if (typeof filters.minPrice === "number" && filters.minPrice > 0) {
    params.set("minPrice", String(filters.minPrice));
  }
  if (typeof filters.maxPrice === "number" && filters.maxPrice > 0) {
    params.set("maxPrice", String(filters.maxPrice));
  }
  if (typeof filters.minArea === "number" && filters.minArea > 0) {
    params.set("minArea", String(filters.minArea));
  }
  if (typeof filters.maxArea === "number" && filters.maxArea > 0) {
    params.set("maxArea", String(filters.maxArea));
  }
  if (typeof filters.bedrooms === "number" && filters.bedrooms > 0) {
    params.set("bedrooms", String(filters.bedrooms));
  }
  if (typeof filters.bathrooms === "number" && filters.bathrooms > 0) {
    params.set("bathrooms", String(filters.bathrooms));
  }
  if (filters.premiumOnly) params.set("premium", "true");
  if (filters.verifiedOnly) params.set("verified", "true");
  if (filters.sort && filters.sort !== "recent") params.set("sort", filters.sort);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.view && filters.view !== "grid") params.set("view", filters.view);

  const qs = params.toString();
  return qs ? `/explore?${qs}` : "/explore";
}

export function ExploreClient({ result, initialFilters }: ExploreClientProps) {
  const router = useRouter();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ExplorePresentationMode>(
    initialFilters.view ?? "grid"
  );

  // Local controlled form state synced from initialFilters
  const [q, setQ] = useState(initialFilters.q ?? "");
  const [city, setCity] = useState(initialFilters.city ?? "all");
  const [locality, setLocality] = useState(initialFilters.locality ?? "");
  const [category, setCategory] = useState(initialFilters.category ?? "all");
  const [minPrice, setMinPrice] = useState(
    initialFilters.minPrice ? String(initialFilters.minPrice) : ""
  );
  const [maxPrice, setMaxPrice] = useState(
    initialFilters.maxPrice ? String(initialFilters.maxPrice) : ""
  );
  const [minArea, setMinArea] = useState(
    initialFilters.minArea ? String(initialFilters.minArea) : ""
  );
  const [maxArea, setMaxArea] = useState(
    initialFilters.maxArea ? String(initialFilters.maxArea) : ""
  );
  const [bedrooms, setBedrooms] = useState(
    initialFilters.bedrooms ? String(initialFilters.bedrooms) : ""
  );
  const [bathrooms, setBathrooms] = useState(
    initialFilters.bathrooms ? String(initialFilters.bathrooms) : ""
  );
  const [premiumOnly, setPremiumOnly] = useState(Boolean(initialFilters.premiumOnly));
  const [verifiedOnly, setVerifiedOnly] = useState(Boolean(initialFilters.verifiedOnly));
  const [sort, setSort] = useState<PublicPropertySortOption>(
    initialFilters.sort ?? "recent"
  );

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [comparedIds, setComparedIds] = useState<string[]>([]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setSavedIds(getSavedPropertyIds());
      setComparedIds(getComparedPropertyIds());
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const applyFilters = (
    overrides: Partial<
      Omit<PublicPropertySearchFilters, "client" | "now"> & {
        view?: ExplorePresentationMode;
      }
    > = {}
  ) => {
    const nextFilters = {
      q: overrides.q !== undefined ? overrides.q : q,
      city: overrides.city !== undefined ? overrides.city : city,
      locality: overrides.locality !== undefined ? overrides.locality : locality,
      category: overrides.category !== undefined ? overrides.category : category,
      minPrice:
        overrides.minPrice !== undefined
          ? overrides.minPrice
          : minPrice
            ? Number(minPrice)
            : undefined,
      maxPrice:
        overrides.maxPrice !== undefined
          ? overrides.maxPrice
          : maxPrice
            ? Number(maxPrice)
            : undefined,
      minArea:
        overrides.minArea !== undefined
          ? overrides.minArea
          : minArea
            ? Number(minArea)
            : undefined,
      maxArea:
        overrides.maxArea !== undefined
          ? overrides.maxArea
          : maxArea
            ? Number(maxArea)
            : undefined,
      bedrooms:
        overrides.bedrooms !== undefined
          ? overrides.bedrooms
          : bedrooms
            ? Number(bedrooms)
            : undefined,
      bathrooms:
        overrides.bathrooms !== undefined
          ? overrides.bathrooms
          : bathrooms
            ? Number(bathrooms)
            : undefined,
      premiumOnly:
        overrides.premiumOnly !== undefined ? overrides.premiumOnly : premiumOnly,
      verifiedOnly:
        overrides.verifiedOnly !== undefined ? overrides.verifiedOnly : verifiedOnly,
      sort: overrides.sort !== undefined ? overrides.sort : sort,
      page: overrides.page !== undefined ? overrides.page : 1,
      view: overrides.view !== undefined ? overrides.view : viewMode,
    };

    setMobileDrawerOpen(false);
    router.push(buildExploreUrl(nextFilters));
  };

  const clearAllFilters = () => {
    setQ("");
    setCity("all");
    setLocality("");
    setCategory("all");
    setMinPrice("");
    setMaxPrice("");
    setMinArea("");
    setMaxArea("");
    setBedrooms("");
    setBathrooms("");
    setPremiumOnly(false);
    setVerifiedOnly(false);
    setSort("recent");
    setMobileDrawerOpen(false);
    router.push(viewMode !== "grid" ? `/explore?view=${viewMode}` : "/explore");
  };

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (initialFilters.q?.trim()) {
      chips.push({
        key: "q",
        label: `Search: "${initialFilters.q.trim()}"`,
        onRemove: () => {
          setQ("");
          applyFilters({ q: "" });
        },
      });
    }
    if (initialFilters.city && initialFilters.city !== "all") {
      chips.push({
        key: "city",
        label: `City: ${initialFilters.city}`,
        onRemove: () => {
          setCity("all");
          applyFilters({ city: "all" });
        },
      });
    }
    if (initialFilters.locality?.trim()) {
      chips.push({
        key: "locality",
        label: `Locality: ${initialFilters.locality.trim()}`,
        onRemove: () => {
          setLocality("");
          applyFilters({ locality: "" });
        },
      });
    }
    if (initialFilters.category && initialFilters.category !== "all") {
      chips.push({
        key: "category",
        label: `Category: ${initialFilters.category.replace(/_/g, " ")}`,
        onRemove: () => {
          setCategory("all");
          applyFilters({ category: "all" });
        },
      });
    }
    if (initialFilters.minPrice) {
      chips.push({
        key: "minPrice",
        label: `Min ${formatINRPrice(initialFilters.minPrice)}`,
        onRemove: () => {
          setMinPrice("");
          applyFilters({ minPrice: 0 });
        },
      });
    }
    if (initialFilters.maxPrice) {
      chips.push({
        key: "maxPrice",
        label: `Max ${formatINRPrice(initialFilters.maxPrice)}`,
        onRemove: () => {
          setMaxPrice("");
          applyFilters({ maxPrice: 0 });
        },
      });
    }
    if (initialFilters.minArea) {
      chips.push({
        key: "minArea",
        label: `Min ${initialFilters.minArea.toLocaleString("en-IN")} sq.ft`,
        onRemove: () => {
          setMinArea("");
          applyFilters({ minArea: 0 });
        },
      });
    }
    if (initialFilters.maxArea) {
      chips.push({
        key: "maxArea",
        label: `Max ${initialFilters.maxArea.toLocaleString("en-IN")} sq.ft`,
        onRemove: () => {
          setMaxArea("");
          applyFilters({ maxArea: 0 });
        },
      });
    }
    if (initialFilters.bedrooms) {
      chips.push({
        key: "bedrooms",
        label: `${initialFilters.bedrooms}+ Beds`,
        onRemove: () => {
          setBedrooms("");
          applyFilters({ bedrooms: 0 });
        },
      });
    }
    if (initialFilters.bathrooms) {
      chips.push({
        key: "bathrooms",
        label: `${initialFilters.bathrooms}+ Baths`,
        onRemove: () => {
          setBathrooms("");
          applyFilters({ bathrooms: 0 });
        },
      });
    }
    if (initialFilters.premiumOnly) {
      chips.push({
        key: "premiumOnly",
        label: "Promoted Only",
        onRemove: () => {
          setPremiumOnly(false);
          applyFilters({ premiumOnly: false });
        },
      });
    }
    if (initialFilters.verifiedOnly) {
      chips.push({
        key: "verifiedOnly",
        label: "Verified Checks Only",
        onRemove: () => {
          setVerifiedOnly(false);
          applyFilters({ verifiedOnly: false });
        },
      });
    }
    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFilters]);

  const mapProperties: MapProperty[] = useMemo(() => {
    return result.items
      .filter((item) => typeof item.lat === "number" && typeof item.lng === "number")
      .map((item) => ({
        id: item.id,
        title: item.title,
        priceLabel: formatINRPrice(item.price),
        address: item.locality || item.address,
        city: item.city,
        image: item.media_urls[0] ?? null,
        lat: item.lat as number,
        lng: item.lng as number,
      }));
  }, [result.items]);

  const handleToggleSave = (property: PublicPropertyDTO) => {
    const saved = toggleSavedPropertyInStorage(property);
    setSavedIds((prev) =>
      saved ? Array.from(new Set([...prev, property.id])) : prev.filter((id) => id !== property.id)
    );
    void toggleFavoritePropertyAction(property.id).catch(() => {});
  };

  const handleToggleCompare = (property: PublicPropertyDTO) => {
    const res = toggleComparePropertyInStorage(property.id);
    setComparedIds(res.ids);
    if (!res.limitReached) {
      void toggleComparePropertyAction(property.id).catch(() => {});
    }
  };

  const filterFormContent = (
    <div className="space-y-5">
      {/* Sales-Only Scope Indicator */}
      <div className="rounded-lg border border-border bg-secondary/50 px-3 py-2.5 flex items-center justify-between text-xs">
        <span className="font-semibold text-foreground">Property Sales (INR)</span>
        <span className="text-[11px] text-muted-foreground">Rentals disabled</span>
      </div>

      {/* Category */}
      <div className="space-y-1.5">
        <label htmlFor="explore-category" className="text-xs font-semibold text-foreground">
          Category
        </label>
        <select
          id="explore-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          {CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* City */}
      <div className="space-y-1.5">
        <label htmlFor="explore-city" className="text-xs font-semibold text-foreground">
          City
        </label>
        {result.availableCities.length > 0 ? (
          <select
            id="explore-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="all">All Cities</option>
            {result.availableCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        ) : (
          <input
            id="explore-city"
            type="text"
            value={city === "all" ? "" : city}
            onChange={(e) => setCity(e.target.value || "all")}
            placeholder="e.g. Bengaluru, Pune"
            className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          />
        )}
      </div>

      {/* Locality */}
      <div className="space-y-1.5">
        <label htmlFor="explore-locality" className="text-xs font-semibold text-foreground">
          Locality / Area
        </label>
        <input
          id="explore-locality"
          type="text"
          value={locality}
          onChange={(e) => setLocality(e.target.value)}
          placeholder="e.g. Indiranagar, Whitefield"
          className="w-full h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        />
      </div>

      {/* Price Range (INR) */}
      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-foreground block">Price Range (₹ INR)</span>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="Min ₹"
            aria-label="Minimum price in INR"
            className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
          />
          <input
            type="number"
            min={0}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max ₹"
            aria-label="Maximum price in INR"
            className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
          />
        </div>
      </div>

      {/* Area Range */}
      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-foreground block">Area (sq.ft)</span>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            value={minArea}
            onChange={(e) => setMinArea(e.target.value)}
            placeholder="Min sq.ft"
            aria-label="Minimum area in sq.ft"
            className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
          />
          <input
            type="number"
            min={0}
            value={maxArea}
            onChange={(e) => setMaxArea(e.target.value)}
            placeholder="Max sq.ft"
            aria-label="Maximum area in sq.ft"
            className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
          />
        </div>
      </div>

      {/* Bedrooms & Bathrooms */}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <label htmlFor="explore-beds" className="text-xs font-semibold text-foreground">
            Bedrooms
          </label>
          <select
            id="explore-beds"
            value={bedrooms}
            onChange={(e) => setBedrooms(e.target.value)}
            className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
          >
            <option value="">Any</option>
            <option value="1">1+ BHK</option>
            <option value="2">2+ BHK</option>
            <option value="3">3+ BHK</option>
            <option value="4">4+ BHK</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="explore-baths" className="text-xs font-semibold text-foreground">
            Bathrooms
          </label>
          <select
            id="explore-baths"
            value={bathrooms}
            onChange={(e) => setBathrooms(e.target.value)}
            className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
          >
            <option value="">Any</option>
            <option value="1">1+</option>
            <option value="2">2+</option>
            <option value="3">3+</option>
          </select>
        </div>
      </div>

      {/* Toggles */}
      <div className="space-y-2.5 pt-1">
        <label className="flex items-center gap-2.5 text-sm text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(e) => setVerifiedOnly(e.target.checked)}
            className="rounded border-border"
          />
          <span>Verified checks only</span>
        </label>
        <label className="flex items-center gap-2.5 text-sm text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={premiumOnly}
            onChange={(e) => setPremiumOnly(e.target.checked)}
            className="rounded border-border"
          />
          <span>Promoted listings only</span>
        </label>
      </div>

      {/* Actions */}
      <div className="pt-2 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => applyFilters()}
          className="w-full h-10 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold transition-colors"
        >
          Apply Filters
        </button>
        {activeChips.length > 0 && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="w-full h-9 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors"
          >
            Clear All Filters
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header & Search Bar */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#69756E] dark:text-[#A6B5A3]">
              AcreDesk Marketplace · Properties for Sale
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-medium text-foreground mt-1">
              Explore Properties
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Showing <span className="font-semibold text-foreground">{result.total}</span>{" "}
            {result.total === 1 ? "published sale listing" : "published sale listings"}
          </p>
        </div>

        {/* Top Search + Controls Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyFilters();
          }}
          className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center bg-card border border-border rounded-xl p-3 shadow-sm"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by city, locality, project, or keyword..."
              aria-label="Search properties"
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mobile Filter Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden inline-flex items-center gap-2 h-10 px-3.5 rounded-lg border border-border bg-background hover:bg-muted text-sm font-medium text-foreground"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Filters</span>
              {activeChips.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#14251D] text-[#F5F1E8] text-[10px] font-bold">
                  {activeChips.length}
                </span>
              )}
            </button>

            {/* Sort Select */}
            <div className="relative">
              <select
                value={sort}
                onChange={(e) => {
                  const nextSort = e.target.value as PublicPropertySortOption;
                  setSort(nextSort);
                  applyFilters({ sort: nextSort });
                }}
                aria-label="Sort properties"
                className="h-10 pl-3 pr-8 rounded-lg border border-border bg-background text-sm font-medium text-foreground appearance-none cursor-pointer"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-muted-foreground pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>

            {/* Presentation Mode Switcher (Grid / List / Map) */}
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex items-center rounded-lg border border-border bg-background p-1"
            >
              <button
                type="button"
                onClick={() => {
                  setViewMode("grid");
                  applyFilters({ view: "grid", page: result.page });
                }}
                aria-pressed={viewMode === "grid"}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === "grid"
                    ? "bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("list");
                  applyFilters({ view: "list", page: result.page });
                }}
                aria-pressed={viewMode === "list"}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === "list"
                    ? "bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("map");
                  applyFilters({ view: "map", page: result.page });
                }}
                aria-pressed={viewMode === "map"}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === "map"
                    ? "bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Map</span>
              </button>
            </div>

            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold transition-colors"
            >
              Search
            </button>
          </div>
        </form>

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-secondary-foreground text-xs font-medium border border-border hover:bg-muted transition-colors"
              >
                <span>{chip.label}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-semibold text-primary hover:underline px-2 py-1"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* Main Content Layout: Desktop Sidebar + Results */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Desktop Filter Sidebar */}
        <aside className="hidden lg:block lg:col-span-1 rounded-xl border border-border bg-card p-5 sticky top-20">
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-border">
            <Filter className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Refine Results</h2>
          </div>
          {filterFormContent}
        </aside>

        {/* Results Column */}
        <div className="lg:col-span-3 space-y-6">
          {result.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 sm:p-14 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-secondary mx-auto flex items-center justify-center text-primary">
                <Building2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="font-editorial text-2xl font-medium text-foreground">
                  {activeChips.length > 0
                    ? "No published properties match your filters"
                    : "No published properties are live yet"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {activeChips.length > 0
                    ? "Try widening your budget, removing a location filter, or clearing all filters to view available sales listings."
                    : "AcreDesk only displays genuine, moderation-approved listings. Check back soon or list your own property for sale."}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {activeChips.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="h-10 px-5 rounded-lg bg-[#14251D] text-[#F5F1E8] text-sm font-semibold hover:bg-[#14251D]/90 transition-colors"
                  >
                    Clear All Filters
                  </button>
                )}
                <Link
                  href="/dashboard/listings/new"
                  className="h-10 px-5 rounded-lg border border-border bg-background hover:bg-muted text-sm font-semibold text-foreground inline-flex items-center gap-2 transition-colors"
                >
                  <span>List Your Property</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : viewMode === "map" ? (
            <div className="space-y-4">
              {mapProperties.length === 0 ? (
                <div className="rounded-xl border border-border bg-card p-8 text-center space-y-2">
                  <MapPin className="w-6 h-6 text-muted-foreground mx-auto" />
                  <p className="text-sm font-medium text-foreground">
                    None of the matching listings include map coordinates yet.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Switch to Grid or List view to inspect all {result.items.length} matching listings.
                  </p>
                </div>
              ) : (
                <div className="h-[520px] rounded-xl overflow-hidden border border-border">
                  <InteractiveMap
                    properties={mapProperties}
                    onSelectProperty={(prop) => router.push(`/properties/${prop.id}`)}
                  />
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.items.map((property) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    isSaved={savedIds.includes(property.id)}
                    isCompared={comparedIds.includes(property.id)}
                    onToggleSave={handleToggleSave}
                    onToggleCompare={handleToggleCompare}
                  />
                ))}
              </div>
            </div>
          ) : viewMode === "list" ? (
            <div className="space-y-4">
              {result.items.map((property) => {
                const primaryImage = property.media_urls[0];
                const promoLabel = getActivePromotionBadgeLabel(property.active_promotion);
                const verified = hasVerifiedCheck(property.verification_checks);
                const area = extractPropertyArea(property.specs);
                const beds = extractPropertyBedrooms(property.specs);
                const isSaved = savedIds.includes(property.id);
                const isCompared = comparedIds.includes(property.id);

                return (
                  <article
                    key={property.id}
                    className="rounded-xl border border-border bg-card overflow-hidden flex flex-col sm:flex-row hover:border-[#14251D]/40 transition-colors"
                  >
                    <Link
                      href={`/properties/${property.id}`}
                      className="relative w-full sm:w-64 aspect-[16/10] sm:aspect-auto bg-muted shrink-0"
                    >
                      {primaryImage ? (
                        <Image
                          src={primaryImage}
                          alt={property.title}
                          fill
                          sizes="(max-width: 640px) 100vw, 256px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full min-h-[160px] flex items-center justify-center text-muted-foreground">
                          <Building2 className="w-7 h-7 opacity-50" />
                        </div>
                      )}
                    </Link>

                    <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              {(property.category || property.type).replace(/_/g, " ")} · For Sale
                            </span>
                            {promoLabel && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D8B66A] text-[#101714] text-[11px] font-semibold">
                                <Sparkles className="w-3 h-3" />
                                {promoLabel}
                              </span>
                            )}
                            {verified && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#14251D]/10 text-[#14251D] dark:bg-[#A6B5A3]/15 dark:text-[#A6B5A3] text-[11px] font-semibold">
                                <ShieldCheck className="w-3 h-3" />
                                Verified Check
                              </span>
                            )}
                          </div>
                          <span className="text-lg font-bold text-[#14251D] dark:text-[#D8B66A]">
                            {formatINRPrice(property.price)}
                          </span>
                        </div>

                        <Link
                          href={`/properties/${property.id}`}
                          className="block font-editorial text-xl font-medium text-foreground hover:text-primary transition-colors"
                        >
                          {property.title}
                        </Link>

                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatPropertyLocation(property)}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
                        <div className="flex items-center gap-4 text-xs text-muted-foreground">
                          {area && (
                            <span className="inline-flex items-center gap-1">
                              <Maximize2 className="w-3.5 h-3.5" />
                              {area}
                            </span>
                          )}
                          {beds !== null && (
                            <span className="inline-flex items-center gap-1">
                              <BedDouble className="w-3.5 h-3.5" />
                              {beds} BHK
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleCompare(property)}
                            aria-pressed={isCompared}
                            className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                              isCompared
                                ? "bg-[#14251D] text-[#F5F1E8] border-[#14251D]"
                                : "border-border bg-background hover:bg-muted"
                            }`}
                          >
                            <GitCompareArrows className="w-3.5 h-3.5" />
                            <span>{isCompared ? "Compared" : "Compare"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSave(property)}
                            aria-pressed={isSaved}
                            className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                              isSaved
                                ? "bg-rose-600 text-white border-rose-600"
                                : "border-border bg-background hover:bg-muted"
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isSaved ? "fill-current" : ""}`} />
                            <span>{isSaved ? "Saved" : "Save"}</span>
                          </button>
                          <Link
                            href={`/properties/${property.id}`}
                            className="h-8 px-3 rounded-lg bg-[#14251D] text-[#F5F1E8] text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <span>View</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {result.items.map((property) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  isSaved={savedIds.includes(property.id)}
                  isCompared={comparedIds.includes(property.id)}
                  onToggleSave={handleToggleSave}
                  onToggleCompare={handleToggleCompare}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {result.totalPages > 1 && (
            <nav
              aria-label="Explore pagination"
              className="flex items-center justify-between pt-4 border-t border-border"
            >
              <button
                type="button"
                disabled={result.page <= 1}
                onClick={() => applyFilters({ page: result.page - 1 })}
                className="h-9 px-3.5 rounded-lg border border-border bg-card text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 hover:bg-muted"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <span className="text-xs text-muted-foreground">
                Page <span className="font-semibold text-foreground">{result.page}</span> of{" "}
                <span className="font-semibold text-foreground">{result.totalPages}</span>
              </span>

              <button
                type="button"
                disabled={result.page >= result.totalPages}
                onClick={() => applyFilters({ page: result.page + 1 })}
                className="h-9 px-3.5 rounded-lg border border-border bg-card text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 hover:bg-muted"
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </nav>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter properties"
          className="fixed inset-0 z-50 lg:hidden flex justify-end bg-black/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm bg-card h-full overflow-y-auto p-5 space-y-5 shadow-2xl border-l border-border">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">Filters</h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close filters"
                className="w-8 h-8 rounded-lg border border-border flex items-center justify-center hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {filterFormContent}
          </div>
        </div>
      )}
    </div>
  );
}
