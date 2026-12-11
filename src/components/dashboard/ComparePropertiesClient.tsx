"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Responsive Side-by-Side Property Comparison (/dashboard/compare).
 * Compares up to 4 properties on Price, Location, Type, Land Area,
 * Built-up Area, Bedrooms, Bathrooms, Amenities, and Verification Summary.
 */

import React, { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Scale,
  Search,
  ShieldCheck,
  Trash2,
  X,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { formatINRPrice, formatPropertyLocation } from "@/components/PropertyCard";
import { COMPARE_STORAGE_KEY, getComparedPropertyIds } from "@/lib/buyer-storage";
import {
  clearComparePropertiesAction,
  removeComparePropertyAction,
  syncLocalCompareAction,
} from "@/app/actions/engagement";
import type { PublicPropertyDTO } from "@/types/marketplace";

function getSpecString(specs: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = specs[key];
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      return val.toLocaleString("en-IN");
    }
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return "—";
}

function getLandArea(specs: Record<string, unknown>): string {
  const area = getSpecString(specs, ["plot_area", "land_area", "area_sqft", "total_area"]);
  if (area === "—") return "—";
  const unit =
    typeof specs.area_unit === "string" && specs.area_unit.trim()
      ? specs.area_unit.trim()
      : "sq.ft";
  return `${area} ${unit}`;
}

function getBuiltUpArea(specs: Record<string, unknown>): string {
  const area = getSpecString(specs, [
    "built_up_area",
    "super_built_up_area",
    "carpet_area",
    "builtup_area",
  ]);
  if (area === "—") return "—";
  const unit =
    typeof specs.area_unit === "string" && specs.area_unit.trim()
      ? specs.area_unit.trim()
      : "sq.ft";
  return `${area} ${unit}`;
}

function getAmenities(specs: Record<string, unknown>): string[] {
  const raw = specs.amenities;
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean).slice(0, 8);
  }
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  return [];
}

function getVerificationSummary(property: PublicPropertyDTO): string {
  const verified = property.verification_checks.filter((c) => c.status === "verified");
  if (verified.length === 0) {
    return "Pending / Unverified";
  }
  return `${verified.length} Verified (${verified.map((c) => c.check_type.replace(/_/g, " ")).join(", ")})`;
}

export function ComparePropertiesClient({
  initialProperties,
}: {
  initialProperties: PublicPropertyDTO[];
}) {
  const router = useRouter();
  const [removedIds, setRemovedIds] = useState<Set<string>>(() => new Set());
  const [cleared, setCleared] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const hasSyncedRef = useRef(false);

  const properties = cleared
    ? []
    : initialProperties.filter((p) => !removedIds.has(p.id));

  useEffect(() => {
    if (hasSyncedRef.current) return;
    hasSyncedRef.current = true;

    const localIds = getComparedPropertyIds();
    if (localIds.length === 0) return;

    const existingIds = new Set(initialProperties.map((p) => p.id));
    const missing = localIds.filter((id) => !existingIds.has(id));
    if (missing.length === 0) return;

    startTransition(async () => {
      const res = await syncLocalCompareAction(missing);
      if (res.ok && res.syncedCount > 0) {
        setSyncMessage(
          `Synced ${res.syncedCount} comparison ${res.syncedCount === 1 ? "item" : "items"} from this browser.`
        );
        router.refresh();
      }
    });
  }, [initialProperties, router]);

  const handleRemove = (propertyId: string) => {
    setRemovedIds((prev) => new Set(prev).add(propertyId));
    try {
      const current = getComparedPropertyIds().filter((id) => id !== propertyId);
      localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(current));
    } catch {
      // ignore storage errors
    }
    startTransition(async () => {
      await removeComparePropertyAction(propertyId);
      router.refresh();
    });
  };

  const handleClearAll = () => {
    setCleared(true);
    try {
      localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify([]));
    } catch {
      // ignore storage errors
    }
    startTransition(async () => {
      await clearComparePropertiesAction();
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground mb-1">
            Buying &amp; Shortlist
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
            Compare Properties
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Side-by-side comparison of up to 4 shortlisted properties ({properties.length}/4).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {properties.length > 0 && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-card hover:bg-destructive/10 hover:text-destructive text-sm font-medium text-muted-foreground transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All</span>
            </button>
          )}
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>Explore Properties</span>
          </Link>
        </div>
      </div>

      {syncMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{syncMessage}</span>
        </div>
      )}

      {properties.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-secondary flex items-center justify-center">
            <Scale className="w-6 h-6 text-[#14251D] dark:text-[#D8B66A]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-serif text-xl font-semibold text-foreground">
              No Properties Selected for Comparison
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Use the Compare button on any listing card or property detail page to compare up to 4
              properties side by side.
            </p>
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold"
          >
            Browse Properties
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-secondary/40">
                <th className="p-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground w-44 align-top">
                  Specification
                </th>
                {properties.map((prop) => (
                  <th key={prop.id} className="p-4 align-top min-w-[210px]">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/properties/${prop.id}`}
                          className="font-serif text-base font-semibold text-foreground hover:underline line-clamp-2"
                        >
                          {prop.title}
                        </Link>
                        <Link
                          href={`/properties/${prop.id}`}
                          className="mt-1 inline-flex items-center gap-1 text-xs text-[#14251D] dark:text-[#D8B66A] hover:underline"
                        >
                          <span>View Listing</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleRemove(prop.id)}
                        aria-label={`Remove ${prop.title} from comparison`}
                        className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-sm">
              <tr>
                <td className="p-4 font-medium text-muted-foreground">Price</td>
                {properties.map((prop) => (
                  <td key={prop.id} className="p-4 font-semibold text-foreground">
                    {formatINRPrice(prop.price)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-muted-foreground">Location</td>
                {properties.map((prop) => (
                  <td key={prop.id} className="p-4 text-foreground">
                    {formatPropertyLocation(prop)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-muted-foreground">Type</td>
                {properties.map((prop) => (
                  <td key={prop.id} className="p-4 capitalize text-foreground">
                    {prop.category || prop.type}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-muted-foreground">Land Area</td>
                {properties.map((prop) => (
                  <td key={prop.id} className="p-4 text-foreground">
                    {getLandArea(prop.specs)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-muted-foreground">Built-up Area</td>
                {properties.map((prop) => (
                  <td key={prop.id} className="p-4 text-foreground">
                    {getBuiltUpArea(prop.specs)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-muted-foreground">Bedrooms</td>
                {properties.map((prop) => (
                  <td key={prop.id} className="p-4 text-foreground">
                    {getSpecString(prop.specs, ["bedrooms", "bhk"])}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-muted-foreground">Bathrooms</td>
                {properties.map((prop) => (
                  <td key={prop.id} className="p-4 text-foreground">
                    {getSpecString(prop.specs, ["bathrooms"])}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-muted-foreground align-top">Amenities</td>
                {properties.map((prop) => {
                  const amenities = getAmenities(prop.specs);
                  return (
                    <td key={prop.id} className="p-4 align-top">
                      {amenities.length === 0 ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {amenities.map((amenity) => (
                            <span
                              key={amenity}
                              className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground text-xs"
                            >
                              {amenity}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="p-4 font-medium text-muted-foreground align-top">
                  Verification Summary
                </td>
                {properties.map((prop) => (
                  <td key={prop.id} className="p-4 align-top">
                    <div className="inline-flex items-start gap-1.5 text-xs font-medium text-foreground">
                      <ShieldCheck className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                      <span className="capitalize">{getVerificationSummary(prop)}</span>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
