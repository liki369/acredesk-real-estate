/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public Property Discovery Page (/explore) — Server Component.
 * Enforces PublicPropertyDTO and sales-only scope at launch.
 */

import React from "react";
import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import {
  ExploreClient,
  type ExplorePresentationMode,
} from "@/components/explore/ExploreClient";
import {
  searchPublicProperties,
  type PublicPropertySearchFilters,
  type PublicPropertySortOption,
} from "@/lib/queries/properties";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://acredesk-real-estate.vercel.app";

export const metadata: Metadata = {
  title: "Explore Properties for Sale in India | AcreDesk™",
  description:
    "Search published houses, villas, apartments, plots, agricultural land, and commercial properties for sale across India in INR.",
  alternates: {
    canonical: `${SITE_URL}/explore`,
  },
  openGraph: {
    title: "Explore Properties for Sale in India | AcreDesk™",
    description:
      "Search published houses, villas, plots, agricultural land, and commercial properties for sale across India in INR.",
    url: `${SITE_URL}/explore`,
    type: "website",
  },
};

export const dynamic = "force-dynamic";

function firstString(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return undefined;
}

function parsePositiveNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function parseSortOption(value: string | undefined): PublicPropertySortOption {
  switch (value) {
    case "price_asc":
    case "price_desc":
    case "area_desc":
    case "featured":
    case "recent":
      return value;
    default:
      return "recent";
  }
}

function parseViewMode(value: string | undefined): ExplorePresentationMode {
  if (value === "list" || value === "map") return value;
  return "grid";
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;

  const q = firstString(sp.q);
  const city = firstString(sp.city);
  const locality = firstString(sp.locality);
  const category = firstString(sp.category);
  const minPrice = parsePositiveNumber(firstString(sp.minPrice));
  const maxPrice = parsePositiveNumber(firstString(sp.maxPrice));
  const minArea = parsePositiveNumber(firstString(sp.minArea));
  const maxArea = parsePositiveNumber(firstString(sp.maxArea));
  const bedrooms = parsePositiveNumber(firstString(sp.bedrooms));
  const bathrooms = parsePositiveNumber(firstString(sp.bathrooms));
  const premiumOnly = firstString(sp.premium) === "true" || firstString(sp.premium) === "1";
  const verifiedOnly = firstString(sp.verified) === "true" || firstString(sp.verified) === "1";
  const sort = parseSortOption(firstString(sp.sort));
  const page = parsePositiveNumber(firstString(sp.page)) ?? 1;
  const view = parseViewMode(firstString(sp.view));

  const filters: PublicPropertySearchFilters = {
    q,
    city,
    locality,
    category,
    transaction_type: "sale",
    minPrice,
    maxPrice,
    minArea,
    maxArea,
    bedrooms,
    bathrooms,
    premiumOnly,
    verifiedOnly,
    sort,
    page,
    pageSize: 12,
  };

  const result = await searchPublicProperties(filters);
  const initialFilters = {
    q,
    city,
    locality,
    category,
    minPrice,
    maxPrice,
    minArea,
    maxArea,
    bedrooms,
    bathrooms,
    premiumOnly,
    verifiedOnly,
    sort,
    page: result.page,
    view,
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />
      <main className="flex-1">
        <ExploreClient
          key={JSON.stringify(initialFilters)}
          result={result}
          initialFilters={initialFilters}
        />
      </main>
    </div>
  );
}
