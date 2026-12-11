"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public Property Detail View (/properties/[id]).
 * Consumes sanitized PublicPropertyDTO strictly.
 */

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileCheck2,
  Flag,
  GitCompareArrows,
  Heart,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Scale,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import {
  formatINRPrice,
  formatPropertyLocation,
  getActivePromotionBadgeLabel,
} from "@/components/PropertyCard";
import type { MapProperty } from "@/components/Map";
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
import {
  reportPropertyAction,
  submitPropertyEnquiryAction,
} from "@/app/actions/marketplace";
import type { PublicPropertyDTO, PublicVerificationSummary } from "@/types/marketplace";

const InteractiveMap = dynamic(() => import("@/components/Map"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[360px] rounded-xl border border-border bg-muted/50 flex items-center justify-center text-sm text-muted-foreground">
      Loading property map...
    </div>
  ),
});

export interface PropertyDetailViewProps {
  property: PublicPropertyDTO;
}

const SPEC_SKIP_KEYS = new Set([
  "description",
  "amenities",
  "internal_notes",
  "document_paths",
  "reviewer_id",
]);

function formatSpecLabel(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function findVerifiedCheck(
  checks: PublicVerificationSummary[],
  types: readonly PublicVerificationSummary["check_type"][]
): PublicVerificationSummary | undefined {
  return checks.find((c) => c.status === "verified" && types.includes(c.check_type));
}

export function PropertyDetailView({ property }: PropertyDetailViewProps) {
  const images = property.media_urls.filter(
    (u) => typeof u === "string" && u.trim().length > 0
  );
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const [isCompared, setIsCompared] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  // Enquiry / Site Visit Modal state
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [enquiryType, setEnquiryType] = useState<"enquiry" | "site_visit">("enquiry");
  const [enquiryMessage, setEnquiryMessage] = useState("");
  const [preferredVisitAt, setPreferredVisitAt] = useState("");
  const [enquiryPending, setEnquiryPending] = useState(false);
  const [enquiryFeedback, setEnquiryFeedback] = useState<{
    type: "success" | "error";
    text: string;
    requiresAuth?: boolean;
  } | null>(null);

  // Report Modal state
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<
    "fake_listing" | "already_sold" | "wrong_price" | "spam" | "offensive" | "other"
  >("fake_listing");
  const [reportDetails, setReportDetails] = useState("");
  const [reportPending, setReportPending] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<{
    type: "success" | "error";
    text: string;
    requiresAuth?: boolean;
  } | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setIsSaved(getSavedPropertyIds().includes(property.id));
      setIsCompared(getComparedPropertyIds().includes(property.id));
    });
    return () => cancelAnimationFrame(id);
  }, [property.id]);

  const activeImage = images[selectedImageIdx] ?? null;
  const promoLabel = getActivePromotionBadgeLabel(property.active_promotion);
  const categoryLabel = (property.category || property.type || "Property").replace(
    /_/g,
    " "
  );
  const locationText = formatPropertyLocation(property);

  const description =
    typeof property.specs?.description === "string" && property.specs.description.trim()
      ? property.specs.description.trim()
      : null;

  const amenities = Array.isArray(property.specs?.amenities)
    ? property.specs.amenities.filter((a): a is string => typeof a === "string" && a.trim().length > 0)
    : [];

  const specEntries = Object.entries(property.specs ?? {}).filter(
    ([key, val]) =>
      !SPEC_SKIP_KEYS.has(key) &&
      val !== null &&
      val !== undefined &&
      val !== "" &&
      (typeof val === "string" || typeof val === "number" || typeof val === "boolean")
  );

  // 4 Granular Verification Pillars
  const ownershipCheck = findVerifiedCheck(property.verification_checks, ["ownership_doc"]);
  const listingInfoCheck = findVerifiedCheck(property.verification_checks, [
    "location_pin",
    "photo_authenticity",
    "rera_check",
  ]);
  const inspectionCheck = findVerifiedCheck(property.verification_checks, [
    "physical_inspection",
  ]);
  const identityVerified = Boolean(property.seller?.is_verified_seller);

  const verificationPillars = [
    {
      key: "identity",
      title: "Identity",
      icon: UserCheck,
      verified: identityVerified,
      summary: identityVerified
        ? "Seller account identity verification recorded."
        : "Seller identity verification not yet recorded.",
      verifiedAt: null as string | null,
    },
    {
      key: "ownership_doc",
      title: "Ownership Document",
      icon: FileCheck2,
      verified: Boolean(ownershipCheck),
      summary:
        ownershipCheck?.public_summary ||
        (ownershipCheck
          ? "Supporting ownership document reviewed by moderation."
          : "Ownership document check not yet recorded."),
      verifiedAt: ownershipCheck?.verified_at ?? null,
    },
    {
      key: "listing_info",
      title: "Listing Information",
      icon: ShieldCheck,
      verified: Boolean(listingInfoCheck),
      summary:
        listingInfoCheck?.public_summary ||
        (listingInfoCheck
          ? "Location pin, photos, or RERA details checked."
          : "Additional listing information check not yet recorded."),
      verifiedAt: listingInfoCheck?.verified_at ?? null,
    },
    {
      key: "physical_inspection",
      title: "Property Inspection",
      icon: Building2,
      verified: Boolean(inspectionCheck),
      summary:
        inspectionCheck?.public_summary ||
        (inspectionCheck
          ? "On-site physical inspection recorded."
          : "On-site physical inspection not yet recorded."),
      verifiedAt: inspectionCheck?.verified_at ?? null,
    },
  ];

  const hasCoords =
    typeof property.lat === "number" &&
    typeof property.lng === "number" &&
    Number.isFinite(property.lat) &&
    Number.isFinite(property.lng);

  const mapProperty: MapProperty[] = hasCoords
    ? [
        {
          id: property.id,
          title: property.title,
          priceLabel: formatINRPrice(property.price),
          address: property.locality || property.address,
          city: property.city,
          image: images[0] ?? null,
          lat: property.lat as number,
          lng: property.lng as number,
        },
      ]
    : [];

  const handleToggleSave = () => {
    const next = toggleSavedPropertyInStorage(property);
    setIsSaved(next);
    void toggleFavoritePropertyAction(property.id).catch(() => {});
  };

  const handleToggleCompare = () => {
    const res = toggleComparePropertyInStorage(property.id);
    setIsCompared(res.ids.includes(property.id));
    if (!res.limitReached) {
      void toggleComparePropertyAction(property.id).catch(() => {});
    }
  };

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: property.title,
          text: `${property.title} — ${formatINRPrice(property.price)} in ${locationText}`,
          url,
        });
        setShareFeedback("Shared");
      } else if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setShareFeedback("Link copied");
      }
    } catch {
      setShareFeedback("Copy URL from address bar");
    }
    setTimeout(() => setShareFeedback(null), 2500);
  };

  const openEnquiryModal = (type: "enquiry" | "site_visit") => {
    setEnquiryType(type);
    setEnquiryFeedback(null);
    setEnquiryModalOpen(true);
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnquiryPending(true);
    setEnquiryFeedback(null);
    const res = await submitPropertyEnquiryAction({
      propertyId: property.id,
      message: enquiryMessage,
      requestType: enquiryType,
      preferredVisitAt: enquiryType === "site_visit" ? preferredVisitAt || null : null,
    });
    setEnquiryPending(false);
    if (res.ok) {
      setEnquiryFeedback({ type: "success", text: res.message || "Enquiry sent." });
      setEnquiryMessage("");
      setPreferredVisitAt("");
    } else {
      setEnquiryFeedback({
        type: "error",
        text: res.error || "Unable to send enquiry.",
        requiresAuth: res.requiresAuth,
      });
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportPending(true);
    setReportFeedback(null);
    const res = await reportPropertyAction({
      propertyId: property.id,
      reason: reportReason,
      details: reportDetails,
    });
    setReportPending(false);
    if (res.ok) {
      setReportFeedback({ type: "success", text: res.message || "Report submitted." });
      setReportDetails("");
    } else {
      setReportFeedback({
        type: "error",
        text: res.error || "Unable to submit report.",
        requiresAuth: res.requiresAuth,
      });
    }
  };

  const sellerDisplayName =
    property.seller?.display_name ||
    property.seller?.company_name ||
    (property.seller?.username ? `@${property.seller.username}` : "Property Owner");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
        <Link href="/" className="hover:text-foreground transition-colors">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link href="/explore" className="hover:text-foreground transition-colors">
          Explore
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-foreground font-medium truncate max-w-xs">{property.title}</span>
      </nav>

      {/* Top Header + Action Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-secondary text-secondary-foreground text-[11px] font-semibold uppercase tracking-wider">
              {categoryLabel} · For Sale
            </span>
            <span className="px-2.5 py-0.5 rounded-full border border-border text-[11px] font-medium text-muted-foreground">
              Status: Published
            </span>
            {promoLabel && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D8B66A] text-[#101714] text-[11px] font-semibold">
                <Sparkles className="w-3 h-3" />
                {promoLabel}
              </span>
            )}
          </div>

          <h1 className="font-editorial text-3xl sm:text-4xl font-medium text-foreground leading-tight">
            {property.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-primary shrink-0" />
              <span>
                {[property.address, property.locality, property.city, property.state, property.country]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs">
              <Clock className="w-3.5 h-3.5" />
              Listed on {formatDateLabel(property.created_at)}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-3 shrink-0">
          <div className="text-left sm:text-right">
            <div className="text-3xl font-bold text-[#14251D] dark:text-[#D8B66A]">
              {formatINRPrice(property.price)}
            </div>
            {property.price > 0 && (
              <div className="text-xs text-muted-foreground">
                ₹{Math.round(property.price).toLocaleString("en-IN")} INR
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSave}
              aria-pressed={isSaved}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                isSaved
                  ? "bg-rose-600 text-white border-rose-600"
                  : "border-border bg-card hover:bg-muted text-foreground"
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? "fill-current" : ""}`} />
              <span>{isSaved ? "Saved" : "Save"}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleCompare}
              aria-pressed={isCompared}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                isCompared
                  ? "bg-[#14251D] text-[#F5F1E8] border-[#14251D]"
                  : "border-border bg-card hover:bg-muted text-foreground"
              }`}
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span>{isCompared ? "In Compare" : "Compare"}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="h-9 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1.5 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{shareFeedback || "Share"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setReportFeedback(null);
                setReportModalOpen(true);
              }}
              className="h-9 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-muted-foreground hover:text-destructive inline-flex items-center gap-1.5 transition-colors"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Report</span>
            </button>
          </div>
        </div>
      </div>

      {/* Image Gallery & Cover Photo */}
      <section aria-label="Property photos" className="space-y-3">
        <div className="relative aspect-[16/9] max-h-[520px] w-full rounded-2xl overflow-hidden border border-border bg-muted">
          {activeImage ? (
            <Image
              src={activeImage}
              alt={`${property.title} — photo ${selectedImageIdx + 1}`}
              fill
              sizes="(max-width: 1280px) 100vw, 1280px"
              className="object-cover"
              priority
            />
          ) : (
            <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center gap-2 text-muted-foreground bg-secondary/50">
              <Building2 className="w-10 h-10 opacity-50" />
              <span className="text-sm font-medium">No property photos uploaded yet</span>
            </div>
          )}
        </div>

        {images.length > 1 && (
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {images.map((url, idx) => (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => setSelectedImageIdx(idx)}
                aria-label={`View photo ${idx + 1}`}
                className={`relative w-24 h-16 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                  idx === selectedImageIdx
                    ? "border-[#14251D] dark:border-[#D8B66A]"
                    : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <Image
                  src={url}
                  alt={`${property.title} thumbnail ${idx + 1}`}
                  fill
                  sizes="96px"
                  className="object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Main 2-Column Content + Sticky Seller Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-8">
          {/* Description */}
          <section className="rounded-xl border border-border bg-card p-6 space-y-3">
            <h2 className="font-editorial text-2xl font-medium text-foreground">
              Property Overview
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
              {description ||
                "The seller has not added a narrative description for this listing yet. Review the recorded specifications below or send a direct enquiry for additional details."}
            </p>
          </section>

          {/* Specifications & Amenities */}
          <section className="rounded-xl border border-border bg-card p-6 space-y-5">
            <h2 className="font-editorial text-2xl font-medium text-foreground">
              Specifications &amp; Amenities
            </h2>

            {specEntries.length > 0 ? (
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {specEntries.map(([key, value]) => (
                  <div key={key} className="rounded-lg border border-border bg-background/60 p-3">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {formatSpecLabel(key)}
                    </dt>
                    <dd className="text-sm font-semibold text-foreground mt-1">
                      {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                No additional structured specifications recorded.
              </p>
            )}

            {amenities.length > 0 && (
              <div className="pt-4 border-t border-border space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Amenities
                </h3>
                <div className="flex flex-wrap gap-2">
                  {amenities.map((amenity) => (
                    <span
                      key={amenity}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-secondary-foreground text-xs font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                      {amenity}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Granular Trust & Verification Breakdown */}
          <section className="rounded-xl border border-border bg-card p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="font-editorial text-2xl font-medium text-foreground">
                Trust &amp; Verification Breakdown
              </h2>
              <p className="text-xs text-muted-foreground">
                AcreDesk displays individual verification checks only when backed by recorded evidence.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {verificationPillars.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.key}
                    className="rounded-xl border border-border bg-background/60 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-primary" />
                        <span className="text-sm font-semibold text-foreground">
                          {pillar.title}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          pillar.verified
                            ? "bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714]"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {pillar.verified ? "Verified" : "Not Recorded"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {pillar.summary}
                    </p>
                    {pillar.verifiedAt && (
                      <p className="text-[11px] text-muted-foreground">
                        Checked: {formatDateLabel(pillar.verifiedAt)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Honest Legal Disclaimer & Buyer Due-Diligence Guidance */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Scale className="w-4 h-4 text-amber-600 dark:text-[#D8B66A]" />
                <span>Buyer Due-Diligence Guidance (No Legal Title Guarantee)</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Platform moderation and verification checks do not constitute a legal title
                guarantee, property valuation, or RERA certification. Before paying any advance
                or executing an agreement, buyers should independently verify original title deeds,
                encumbrance certificates, municipal approvals, RERA registration, and physical
                property boundaries with qualified legal counsel.
              </p>
            </div>
          </section>

          {/* Location Map */}
          <section className="rounded-xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-editorial text-2xl font-medium text-foreground">
                Location &amp; Map
              </h2>
              <span className="text-xs text-muted-foreground">{locationText}</span>
            </div>

            {hasCoords ? (
              <div className="h-[380px] rounded-xl overflow-hidden border border-border">
                <InteractiveMap properties={mapProperty} />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-background/60 p-8 text-center space-y-1.5">
                <MapPin className="w-6 h-6 text-muted-foreground mx-auto" />
                <p className="text-sm font-medium text-foreground">
                  Exact map coordinates not provided
                </p>
                <p className="text-xs text-muted-foreground">
                  Locality recorded as {locationText}. Contact the seller to confirm exact site coordinates.
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Sticky Seller Profile & Buyer Action Card */}
        <aside className="lg:col-span-1 space-y-5 lg:sticky lg:top-20">
          <div className="rounded-2xl border border-border bg-card p-6 space-y-5 shadow-sm">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#14251D] text-[#F5F1E8] flex items-center justify-center font-editorial text-lg font-semibold shrink-0 overflow-hidden">
                {property.seller?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={property.seller.avatar_url}
                    alt={sellerDisplayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  sellerDisplayName.slice(0, 1).toUpperCase()
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-base font-semibold text-foreground truncate">
                    {sellerDisplayName}
                  </h2>
                  {property.seller?.is_verified_seller && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#14251D]/10 text-[#14251D] dark:bg-[#D8B66A]/20 dark:text-[#D8B66A] text-[10px] font-semibold">
                      <ShieldCheck className="w-3 h-3" />
                      Verified
                    </span>
                  )}
                </div>
                {property.seller?.company_name &&
                  property.seller.company_name !== sellerDisplayName && (
                    <p className="text-xs text-muted-foreground">{property.seller.company_name}</p>
                  )}
                {property.seller?.rera_number && (
                  <p className="text-[11px] text-muted-foreground">
                    RERA: {property.seller.rera_number}
                  </p>
                )}
                {(property.seller?.city || property.seller?.state) && (
                  <p className="text-xs text-muted-foreground">
                    {[property.seller.city, property.seller.state].filter(Boolean).join(", ")}
                  </p>
                )}
              </div>
            </div>

            {property.seller?.username && (
              <Link
                href={`/seller/${property.seller.username}`}
                className="block w-full text-center py-2 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors"
              >
                View Seller Storefront
              </Link>
            )}

            {/* Primary Buyer Contact Actions */}
            <div className="space-y-2.5 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => openEnquiryModal("enquiry")}
                className="w-full h-11 rounded-xl bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Send Enquiry</span>
              </button>

              <button
                type="button"
                onClick={() => openEnquiryModal("site_visit")}
                className="w-full h-10 rounded-xl border border-border bg-background hover:bg-muted text-sm font-semibold text-foreground inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Calendar className="w-4 h-4 text-primary" />
                <span>Request Site Visit</span>
              </button>
            </div>

            {/* Opted-in Public Contact Details (strictly from visibility_settings) */}
            {(property.seller?.phone_public ||
              property.seller?.email_public ||
              property.seller?.whatsapp_number) && (
              <div className="pt-3 border-t border-border space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Opted-In Direct Contact
                </p>
                {property.seller.phone_public && (
                  <a
                    href={`tel:${property.seller.phone_public}`}
                    className="flex items-center gap-2 text-xs text-foreground hover:text-primary"
                  >
                    <Phone className="w-3.5 h-3.5 text-primary" />
                    <span>{property.seller.phone_public}</span>
                  </a>
                )}
                {property.seller.email_public && (
                  <a
                    href={`mailto:${property.seller.email_public}`}
                    className="flex items-center gap-2 text-xs text-foreground hover:text-primary break-all"
                  >
                    <Mail className="w-3.5 h-3.5 text-primary" />
                    <span>{property.seller.email_public}</span>
                  </a>
                )}
                {property.seller.whatsapp_number && (
                  <a
                    href={`https://wa.me/${property.seller.whatsapp_number.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-xs text-foreground hover:text-primary"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-primary" />
                    <span>WhatsApp: {property.seller.whatsapp_number}</span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Safety Box */}
          <div className="rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <ShieldAlert className="w-4 h-4 text-primary" />
              <span>Safe Marketplace Practices</span>
            </div>
            <p>
              Keep initial communication inside AcreDesk enquiries and never transfer booking
              deposits without in-person inspection and legal verification.
            </p>
          </div>
        </aside>
      </div>

      {/* Enquiry / Site Visit Modal */}
      {enquiryModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={enquiryType === "site_visit" ? "Request Site Visit" : "Send Enquiry"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-medium text-foreground">
                {enquiryType === "site_visit" ? "Request a Site Visit" : "Send Enquiry to Seller"}
              </h3>
              <button
                type="button"
                onClick={() => setEnquiryModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg border border-border flex items-center justify-center hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEnquirySubmit} className="space-y-4">
              {enquiryType === "site_visit" && (
                <div className="space-y-1.5">
                  <label htmlFor="visit-date" className="text-xs font-semibold text-foreground">
                    Preferred Visit Date &amp; Time
                  </label>
                  <input
                    id="visit-date"
                    type="datetime-local"
                    value={preferredVisitAt}
                    onChange={(e) => setPreferredVisitAt(e.target.value)}
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="enquiry-msg" className="text-xs font-semibold text-foreground">
                  Message
                </label>
                <textarea
                  id="enquiry-msg"
                  rows={4}
                  required
                  minLength={10}
                  value={enquiryMessage}
                  onChange={(e) => setEnquiryMessage(e.target.value)}
                  placeholder={
                    enquiryType === "site_visit"
                      ? "Share your preferred visit window and any questions for the seller..."
                      : "Ask about documentation, pricing, possession timeline, or site availability..."
                  }
                  className="w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground"
                />
              </div>

              {enquiryFeedback && (
                <div
                  className={`rounded-lg p-3 text-xs ${
                    enquiryFeedback.type === "success"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                      : "bg-destructive/10 text-destructive border border-destructive/30"
                  }`}
                >
                  <p>{enquiryFeedback.text}</p>
                  {enquiryFeedback.requiresAuth && (
                    <Link
                      href={`/login?next=/properties/${property.id}`}
                      className="inline-block mt-1.5 font-semibold underline"
                    >
                      Sign in to continue
                    </Link>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEnquiryModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-border text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enquiryPending}
                  className="h-9 px-4 rounded-lg bg-[#14251D] text-[#F5F1E8] text-xs font-semibold disabled:opacity-50"
                >
                  {enquiryPending
                    ? "Sending..."
                    : enquiryType === "site_visit"
                      ? "Request Visit"
                      : "Send Enquiry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Suspicious Listing Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report suspicious listing"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-destructive" />
                <h3 className="font-editorial text-xl font-medium text-foreground">
                  Report Suspicious Listing
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Close report modal"
                className="w-8 h-8 rounded-lg border border-border flex items-center justify-center hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReportSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="report-reason" className="text-xs font-semibold text-foreground">
                  Reason
                </label>
                <select
                  id="report-reason"
                  value={reportReason}
                  onChange={(e) =>
                    setReportReason(
                      e.target.value as
                        | "fake_listing"
                        | "already_sold"
                        | "wrong_price"
                        | "spam"
                        | "offensive"
                        | "other"
                    )
                  }
                  className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="fake_listing">Suspected fake or misleading listing</option>
                  <option value="already_sold">Property is already sold</option>
                  <option value="wrong_price">Inaccurate or misleading price</option>
                  <option value="spam">Spam or duplicate listing</option>
                  <option value="offensive">Inappropriate content</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="report-details" className="text-xs font-semibold text-foreground">
                  Additional Details (optional)
                </label>
                <textarea
                  id="report-details"
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Share specific details to help our moderation team..."
                  className="w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground"
                />
              </div>

              {reportFeedback && (
                <div
                  className={`rounded-lg p-3 text-xs ${
                    reportFeedback.type === "success"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                      : "bg-destructive/10 text-destructive border border-destructive/30"
                  }`}
                >
                  <p>{reportFeedback.text}</p>
                  {reportFeedback.requiresAuth && (
                    <Link
                      href={`/login?next=/properties/${property.id}`}
                      className="inline-block mt-1.5 font-semibold underline"
                    >
                      Sign in to report
                    </Link>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-border text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportPending}
                  className="h-9 px-4 rounded-lg bg-destructive text-white text-xs font-semibold disabled:opacity-50"
                >
                  {reportPending ? "Submitting..." : "Submit Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
