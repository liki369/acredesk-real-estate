"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public Seller Storefront View (/seller/[username]).
 * Strictly consumes PublicSellerStorefrontDTO (sanitized via sanitizeSellerProfile).
 */

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
} from "lucide-react";
import {
  PropertyCard,
  formatINRPrice,
  formatPropertyLocation,
} from "@/components/PropertyCard";
import {
  getComparedPropertyIds,
  getSavedPropertyIds,
  toggleComparePropertyInStorage,
  toggleSavedPropertyInStorage,
} from "@/lib/buyer-storage";
import type { PublicSellerStorefrontDTO } from "@/lib/queries/properties";
import type { PublicPropertyDTO } from "@/types/marketplace";

export interface SellerStorefrontViewProps {
  storefront: PublicSellerStorefrontDTO;
}

function formatMonthYear(iso: string | null | undefined): string {
  if (!iso) return "Member";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Member";
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

export function SellerStorefrontView({ storefront }: SellerStorefrontViewProps) {
  const { seller, memberSince, activeListings, soldHistory, stats } = storefront;

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [comparedIds, setComparedIds] = useState<string[]>([]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setSavedIds(getSavedPropertyIds());
      setComparedIds(getComparedPropertyIds());
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const displayName =
    seller.display_name ||
    seller.company_name ||
    (seller.username ? `@${seller.username}` : "AcreDesk Seller");

  const locationText = [seller.city, seller.state].filter(Boolean).join(", ");
  const hasPublicContact = Boolean(
    seller.phone_public || seller.email_public || seller.whatsapp_number
  );

  const handleToggleSave = (property: PublicPropertyDTO) => {
    const saved = toggleSavedPropertyInStorage(property);
    setSavedIds((prev) =>
      saved ? Array.from(new Set([...prev, property.id])) : prev.filter((id) => id !== property.id)
    );
  };

  const handleToggleCompare = (property: PublicPropertyDTO) => {
    const res = toggleComparePropertyInStorage(property.id);
    setComparedIds(res.ids);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Editorial Header */}
      <section className="border-b border-border bg-[#14251D] text-[#F5F1E8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#A6B5A3]">
            <Link href="/" className="hover:text-[#F5F1E8] transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link href="/explore" className="hover:text-[#F5F1E8] transition-colors">
              Explore
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#F5F1E8] font-medium">
              {seller.username ? `@${seller.username}` : displayName}
            </span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4 sm:gap-5">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#101714] border border-[#D8B66A]/40 text-[#D8B66A] flex items-center justify-center font-editorial text-2xl sm:text-3xl font-semibold shrink-0 overflow-hidden">
                {seller.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={seller.avatar_url}
                    alt={displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  displayName.slice(0, 1).toUpperCase()
                )}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-editorial text-2xl sm:text-4xl font-medium text-[#F5F1E8]">
                    {displayName}
                  </h1>
                  {seller.is_verified_seller && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D8B66A] text-[#101714] text-xs font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verified Seller
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A6B5A3]">
                  {seller.username && <span>@{seller.username}</span>}
                  {seller.company_name && seller.company_name !== displayName && (
                    <span>{seller.company_name}</span>
                  )}
                  {seller.rera_number && <span>RERA: {seller.rera_number}</span>}
                  {locationText && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#D8B66A]" />
                      {locationText}
                    </span>
                  )}
                  {memberSince && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#D8B66A]" />
                      Member since {formatMonthYear(memberSince)}
                    </span>
                  )}
                </div>

                {seller.bio && (
                  <p className="text-sm text-[#F5F1E8]/85 max-w-2xl leading-relaxed pt-1">
                    {seller.bio}
                  </p>
                )}
              </div>
            </div>

            {/* Public Opted-In Contact Box */}
            <div className="rounded-xl border border-white/15 bg-[#101714]/60 p-4 sm:p-5 min-w-[260px] space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D8B66A]">
                Public Contact
              </p>
              {hasPublicContact ? (
                <div className="space-y-2 text-xs">
                  {seller.phone_public && (
                    <a
                      href={`tel:${seller.phone_public}`}
                      className="flex items-center gap-2 text-[#F5F1E8] hover:text-[#D8B66A] transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#D8B66A]" />
                      <span>{seller.phone_public}</span>
                    </a>
                  )}
                  {seller.email_public && (
                    <a
                      href={`mailto:${seller.email_public}`}
                      className="flex items-center gap-2 text-[#F5F1E8] hover:text-[#D8B66A] transition-colors break-all"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#D8B66A]" />
                      <span>{seller.email_public}</span>
                    </a>
                  )}
                  {seller.whatsapp_number && (
                    <a
                      href={`https://wa.me/${seller.whatsapp_number.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-[#F5F1E8] hover:text-[#D8B66A] transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#D8B66A]" />
                      <span>WhatsApp: {seller.whatsapp_number}</span>
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#A6B5A3] leading-relaxed">
                  Direct contact details are private. Open any active listing below to send an
                  in-platform enquiry or request a site visit.
                </p>
              )}
            </div>
          </div>

          {/* Storefront Metrics */}
          <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-2 max-w-xl">
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="text-xl sm:text-2xl font-bold text-[#F5F1E8]">
                {stats.activeCount}
              </div>
              <div className="text-[11px] text-[#A6B5A3]">Active Listings</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="text-xl sm:text-2xl font-bold text-[#F5F1E8]">
                {stats.soldCount}
              </div>
              <div className="text-[11px] text-[#A6B5A3]">Sold History</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="text-xl sm:text-2xl font-bold text-[#D8B66A]">
                {stats.verifiedListingsCount}
              </div>
              <div className="text-[11px] text-[#A6B5A3]">Verified Checks</div>
            </div>
          </div>
        </div>
      </section>

      {/* Storefront Listings & Sold History */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-12">
        {/* Active Listings */}
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-foreground">
              Active Properties for Sale
            </h2>
            <span className="text-xs text-muted-foreground">
              {activeListings.length} {activeListings.length === 1 ? "listing" : "listings"}
            </span>
          </div>

          {activeListings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
              <Building2 className="w-7 h-7 text-muted-foreground mx-auto opacity-60" />
              <p className="text-sm font-medium text-foreground">
                No active published listings right now
              </p>
              <p className="text-xs text-muted-foreground">
                This seller currently has no live properties for sale on AcreDesk.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {activeListings.map((property) => (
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
        </section>

        {/* Legitimate Sold History */}
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-foreground">
              Sold History
            </h2>
            <span className="text-xs text-muted-foreground">
              {soldHistory.length} {soldHistory.length === 1 ? "property" : "properties"}
            </span>
          </div>

          {soldHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
              <p className="text-sm text-muted-foreground">
                No completed sales recorded on this storefront yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {soldHistory.map((item) => {
                const thumb = item.media_urls[0];
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-border bg-card overflow-hidden flex flex-col opacity-90"
                  >
                    <div className="relative aspect-[16/10] bg-muted">
                      {thumb ? (
                        <Image
                          src={thumb}
                          alt={item.title}
                          fill
                          sizes="(max-width: 768px) 100vw, 33vw"
                          className="object-cover grayscale-[25%]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                          <Building2 className="w-7 h-7 opacity-50" />
                        </div>
                      )}
                      <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#101714] text-[#F5F1E8] text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3 text-[#D8B66A]" />
                        <span>Sold</span>
                      </div>
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {(item.category || item.type).replace(/_/g, " ")}
                      </div>
                      <h3 className="font-editorial text-lg font-medium text-foreground line-clamp-1">
                        {item.title}
                      </h3>
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>{formatPropertyLocation(item)}</span>
                      </p>
                      <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
                        <span className="font-bold text-foreground">
                          {formatINRPrice(item.price)}
                        </span>
                        <span className="text-muted-foreground">
                          Recorded {formatMonthYear(item.sold_at)}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
