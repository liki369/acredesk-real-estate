"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Sales-scoped Hero Property Search Bar routing to /explore?...
 */

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Search, SlidersHorizontal, IndianRupee } from "lucide-react";

const CATEGORY_OPTIONS = [
  { value: "", label: "All Property Categories" },
  { value: "house", label: "Houses" },
  { value: "villa", label: "Villas" },
  { value: "apartment", label: "Apartments" },
  { value: "residential_plot", label: "Residential Plots" },
  { value: "agricultural_land", label: "Agricultural Land" },
  { value: "commercial", label: "Commercial Properties" },
  { value: "commercial_plot", label: "Commercial Plots" },
  { value: "other", label: "Other Categories" },
] as const;

const BUDGET_OPTIONS = [
  { value: "", label: "Any Budget (INR)" },
  { value: "5000000", label: "Up to ₹50 L" },
  { value: "10000000", label: "Up to ₹1 Cr" },
  { value: "25000000", label: "Up to ₹2.5 Cr" },
  { value: "50000000", label: "Up to ₹5 Cr" },
  { value: "100000000", label: "Up to ₹10 Cr" },
] as const;

export function HeroSearchBar() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    params.set("transaction", "sale");
    if (query.trim()) params.set("q", query.trim());
    if (category) params.set("category", category);
    if (maxPrice) params.set("maxPrice", maxPrice);
    router.push(`/explore?${params.toString()}`);
  }

  return (
    <form
      onSubmit={handleSubmit}
      action="/explore"
      method="GET"
      role="search"
      aria-label="Search properties for sale"
      className="w-full max-w-4xl mx-auto rounded-2xl border border-border bg-card/95 backdrop-blur-md shadow-xl p-3 sm:p-4 text-left"
    >
      <input type="hidden" name="transaction" value="sale" />
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5 sm:gap-3">
        {/* Location / Keyword */}
        <label className="flex-1 flex items-center gap-2.5 rounded-xl border border-border bg-background px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-[#14251D] dark:focus-within:ring-[#D8B66A]">
          <MapPin className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0" />
          <span className="sr-only">City, locality, or keyword</span>
          <input
            type="text"
            name="q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city, locality, or property title..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </label>

        {/* Category */}
        <label className="md:w-52 flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#14251D] dark:focus-within:ring-[#D8B66A]">
          <SlidersHorizontal className="w-4 h-4 text-[#69756E] dark:text-[#A6B5A3] shrink-0" />
          <span className="sr-only">Property category</span>
          <select
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full bg-transparent text-sm text-foreground focus:outline-none cursor-pointer"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value || "all"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Max Budget */}
        <label className="md:w-44 flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#14251D] dark:focus-within:ring-[#D8B66A]">
          <IndianRupee className="w-4 h-4 text-[#69756E] dark:text-[#A6B5A3] shrink-0" />
          <span className="sr-only">Maximum budget</span>
          <select
            name="maxPrice"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-full bg-transparent text-sm text-foreground focus:outline-none cursor-pointer"
          >
            {BUDGET_OPTIONS.map((opt) => (
              <option key={opt.value || "any"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Submit */}
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold bg-[#14251D] text-[#F5F1E8] hover:bg-[#1E352A] dark:bg-[#D8B66A] dark:text-[#101714] dark:hover:bg-[#E2C57E] transition-colors shrink-0 shadow-sm cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span>Search For Sale</span>
        </button>
      </div>
    </form>
  );
}
