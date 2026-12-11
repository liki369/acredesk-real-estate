"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Reusable Editorial Marketplace Property Card.
 * Strictly consumes PublicPropertyDTO (never raw database records).
 */

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  MapPin,
  Heart,
  GitCompareArrows,
  ShieldCheck,
  Maximize2,
  BedDouble,
  Building2,
  Sparkles,
} from "lucide-react";
import type {
  ActivePromotionBadge,
  PublicPropertyDTO,
  PublicVerificationSummary,
} from "@/types/marketplace";

export function formatINRPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) {
    return "Price on Request";
  }

  if (price >= 10_000_000) {
    const crores = price / 10_000_000;
    const formatted = Number.isInteger(crores)
      ? crores.toString()
      : crores.toFixed(2).replace(/\.?0+$/, "");
    return `₹${formatted} Cr`;
  }

  if (price >= 100_000) {
    const lakhs = price / 100_000;
    const formatted = Number.isInteger(lakhs)
      ? lakhs.toString()
      : lakhs.toFixed(2).replace(/\.?0+$/, "");
    return `₹${formatted} L`;
  }

  return `₹${Math.round(price).toLocaleString("en-IN")}`;
}

export function formatPropertyLocation(
  property: Pick<PublicPropertyDTO, "locality" | "city" | "state">
): string {
  const locality = property.locality?.trim();
  const city = property.city?.trim();
  const state = property.state?.trim();

  if (locality && city) return `${locality}, ${city}`;
  if (city) return city;
  if (state) return state;
  return "India";
}

export function extractPropertyArea(
  specs: Record<string, unknown> | null | undefined
): string | null {
  if (!specs) return null;

  const rawUnit =
    typeof specs.area_unit === "string" && specs.area_unit.trim()
      ? specs.area_unit.trim()
      : typeof specs.unit === "string" && specs.unit.trim()
        ? specs.unit.trim()
        : "sq.ft";

  const candidateKeys = [
    "area_sqft",
    "plot_area",
    "super_built_up_area",
    "built_up_area",
    "area",
    "size",
  ] as const;

  for (const key of candidateKeys) {
    const val = specs[key];
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      const unit = key === "area_sqft" ? "sq.ft" : rawUnit;
      return `${val.toLocaleString("en-IN")} ${unit}`;
    }
    if (typeof val === "string" && val.trim().length > 0) {
      const trimmed = val.trim();
      return /[a-zA-Z]/.test(trimmed) ? trimmed : `${trimmed} ${rawUnit}`;
    }
  }

  return null;
}

export function extractPropertyBedrooms(
  specs: Record<string, unknown> | null | undefined
): number | null {
  if (!specs) return null;

  const raw = specs.bedrooms ?? specs.bhk;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  if (typeof raw === "string" && raw.trim().length > 0) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.floor(parsed);
    }
  }
  return null;
}

export function getActivePromotionBadgeLabel(
  activePromotion: ActivePromotionBadge | null | undefined,
  now: Date = new Date()
): string | null {
  if (!activePromotion) return null;

  const nowMs = now.getTime();
  const startMs = Date.parse(activePromotion.starts_at);
  const endMs = Date.parse(activePromotion.expires_at);

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  if (startMs > nowMs || endMs <= nowMs) return null;

  switch (activePromotion.promotion_type) {
    case "spotlight":
      return "Spotlight";
    case "priority":
      return "Priority";
    case "featured":
      return "Featured";
    default:
      return null;
  }
}

export function hasVerifiedCheck(
  verificationChecks: PublicVerificationSummary[] | null | undefined
): boolean {
  if (!Array.isArray(verificationChecks) || verificationChecks.length === 0) {
    return false;
  }
  return verificationChecks.some((check) => check.status === "verified");
}

export interface PropertyCardProps {
  property: PublicPropertyDTO;
  isSaved?: boolean;
  isCompared?: boolean;
  onToggleSave?: (property: PublicPropertyDTO) => void;
  onToggleCompare?: (property: PublicPropertyDTO) => void;
  className?: string;
}

export function PropertyCard({
  property,
  isSaved = false,
  isCompared = false,
  onToggleSave,
  onToggleCompare,
  className = "",
}: PropertyCardProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const primaryImage =
    property.media_urls?.find((url) => typeof url === "string" && url.trim().length > 0)?.trim() ||
    null;
  const showImage = Boolean(primaryImage) && failedSrc !== primaryImage;

  const promotionLabel = getActivePromotionBadgeLabel(property.active_promotion);
  const isVerified = hasVerifiedCheck(property.verification_checks);
  const locationText = formatPropertyLocation(property);
  const formattedPrice = formatINRPrice(property.price);
  const areaText = extractPropertyArea(property.specs);
  const bedrooms = extractPropertyBedrooms(property.specs);
  const categoryLabel = (
    property.category?.trim() ||
    property.type?.trim() ||
    "Property"
  ).replace(/_/g, " ");

  return (
    <article
      className={`group rounded-xl border border-border bg-card text-card-foreground overflow-hidden transition-all duration-200 hover:border-[#14251D]/40 dark:hover:border-[#D8B66A]/50 hover:shadow-md flex flex-col ${className}`}
    >
      {/* Image Header */}
      <div className="relative aspect-[16/10] w-full bg-muted overflow-hidden">
        <Link
          href={`/properties/${property.id}`}
          className="block w-full h-full focus:outline-none"
          aria-label={`View ${property.title}`}
        >
          {showImage && primaryImage ? (
            <Image
              src={primaryImage}
              alt={property.title}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              onError={() => setFailedSrc(primaryImage)}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground bg-secondary/60">
              <Building2 className="w-8 h-8 opacity-60" />
              <span className="text-xs font-medium">No photo available</span>
            </div>
          )}
        </Link>

        {/* Active Promotion Badge (strictly from active_promotion) */}
        {promotionLabel && (
          <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#D8B66A] text-[#101714] text-[11px] font-semibold tracking-wide shadow-sm">
            <Sparkles className="w-3 h-3" />
            <span>{promotionLabel}</span>
          </div>
        )}

        {/* Save & Compare Interactive Actions */}
        {(onToggleSave || onToggleCompare) && (
          <div className="absolute top-3 right-3 flex items-center gap-1.5">
            {onToggleCompare && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleCompare(property);
                }}
                aria-label={isCompared ? "Remove from comparison" : "Add to comparison"}
                aria-pressed={isCompared}
                title={isCompared ? "Remove from compare" : "Compare property"}
                className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors backdrop-blur-sm ${
                  isCompared
                    ? "bg-[#14251D] text-[#F5F1E8] border-[#14251D] dark:bg-[#D8B66A] dark:text-[#101714] dark:border-[#D8B66A]"
                    : "bg-card/90 text-foreground border-border hover:bg-card"
                }`}
              >
                <GitCompareArrows className="w-4 h-4" />
              </button>
            )}
            {onToggleSave && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleSave(property);
                }}
                aria-label={isSaved ? "Remove from saved properties" : "Save property"}
                aria-pressed={isSaved}
                title={isSaved ? "Saved" : "Save property"}
                className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors backdrop-blur-sm ${
                  isSaved
                    ? "bg-[#14251D] text-[#D8B66A] border-[#14251D] dark:bg-[#D8B66A] dark:text-[#101714] dark:border-[#D8B66A]"
                    : "bg-card/90 text-foreground border-border hover:bg-card"
                }`}
              >
                <Heart className={`w-4 h-4 ${isSaved ? "fill-current" : ""}`} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          {/* Category + Verified Badge Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-secondary text-secondary-foreground text-[11px] font-medium capitalize">
              {categoryLabel}
            </span>

            {isVerified && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#14251D]/10 text-[#14251D] dark:bg-[#A6B5A3]/15 dark:text-[#A6B5A3] text-[11px] font-semibold"
                title="Verified listing record"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified</span>
              </span>
            )}
          </div>

          {/* Price */}
          <div className="text-xl font-semibold tracking-tight text-foreground">
            {formattedPrice}
          </div>

          {/* Title */}
          <Link
            href={`/properties/${property.id}`}
            className="block font-editorial text-lg font-medium leading-snug text-foreground hover:text-[#14251D] dark:hover:text-[#D8B66A] transition-colors line-clamp-1"
          >
            {property.title}
          </Link>

          {/* Location */}
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-[#69756E] dark:text-[#A6B5A3]" />
            <span className="truncate">{locationText}</span>
          </p>
        </div>

        {/* Specs Footer */}
        {(areaText || bedrooms !== null) && (
          <div className="pt-3 border-t border-border flex items-center gap-4 text-xs text-muted-foreground">
            {areaText && (
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <Maximize2 className="w-3.5 h-3.5 text-[#69756E] dark:text-[#A6B5A3]" />
                <span>{areaText}</span>
              </span>
            )}
            {bedrooms !== null && (
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <BedDouble className="w-3.5 h-3.5 text-[#69756E] dark:text-[#A6B5A3]" />
                <span>
                  {bedrooms} {bedrooms === 1 ? "Bedroom" : "Bedrooms"}
                </span>
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
