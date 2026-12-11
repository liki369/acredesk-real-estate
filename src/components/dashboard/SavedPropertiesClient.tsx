"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Client workspace for DB-backed Saved Properties (/dashboard/saved),
 * automatically syncing `acredesk_saved` localStorage items on mount.
 */

import React, { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Search, Scale, Sparkles, CheckCircle2 } from "lucide-react";
import { PropertyCard } from "@/components/PropertyCard";
import {
  getSavedPropertyIds,
  SAVED_STORAGE_KEY,
} from "@/lib/buyer-storage";
import {
  syncLocalFavoritesAction,
  toggleFavoritePropertyAction,
} from "@/app/actions/engagement";
import type { PublicPropertyDTO } from "@/types/marketplace";

export function SavedPropertiesClient({
  initialProperties,
}: {
  initialProperties: PublicPropertyDTO[];
}) {
  const router = useRouter();
  const [removedIds, setRemovedIds] = useState<Set<string>>(() => new Set());
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const hasSyncedRef = useRef(false);

  const properties = initialProperties.filter((p) => !removedIds.has(p.id));

  useEffect(() => {
    if (hasSyncedRef.current) return;
    hasSyncedRef.current = true;

    const localIds = getSavedPropertyIds();
    if (localIds.length === 0) return;

    const existingIds = new Set(initialProperties.map((p) => p.id));
    const missingIds = localIds.filter((id) => !existingIds.has(id));
    if (missingIds.length === 0) return;

    startTransition(async () => {
      const res = await syncLocalFavoritesAction(missingIds);
      if (res.ok && res.syncedCount > 0) {
        setSyncMessage(
          `Synced ${res.syncedCount} saved ${res.syncedCount === 1 ? "property" : "properties"} from this browser to your account.`
        );
        router.refresh();
      }
    });
  }, [initialProperties, router]);

  const handleRemove = (propertyId: string) => {
    setRemovedIds((prev) => new Set(prev).add(propertyId));
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_STORAGE_KEY) || "[]");
      if (Array.isArray(raw)) {
        const next = raw.filter(
          (item) => String((item as { id?: unknown }).id ?? "") !== propertyId
        );
        localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // ignore localStorage errors
    }
    startTransition(async () => {
      await toggleFavoritePropertyAction(propertyId);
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
            Saved Properties
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Your account-synced shortlist ({properties.length}{" "}
            {properties.length === 1 ? "property" : "properties"}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/compare"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-sm font-medium text-foreground transition-colors"
          >
            <Scale className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A]" />
            <span>Compare</span>
          </Link>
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
            <Heart className="w-6 h-6 text-[#14251D] dark:text-[#D8B66A]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-serif text-xl font-semibold text-foreground">
              No Saved Properties Yet
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Tap the heart icon on any listing in Explore to save it to your account shortlist
              across devices.
            </p>
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>Browse Verified Listings</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {properties.map((property) => (
            <div key={property.id} className="flex flex-col gap-2">
              <PropertyCard property={property} />
              <div className="flex items-center justify-between px-1 text-xs">
                <Link
                  href={`/properties/${property.id}`}
                  className="font-medium text-[#14251D] dark:text-[#D8B66A] hover:underline"
                >
                  View Listing &rarr;
                </Link>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleRemove(property.id)}
                  className="text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50"
                >
                  Remove from saved
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
