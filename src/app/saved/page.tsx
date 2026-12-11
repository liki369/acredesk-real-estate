"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public Saved Shortlist (/saved) — Editorial Design System.
 * Displays properties saved in `acredesk_saved` localStorage and
 * provides direct links to sync with /dashboard/saved or compare on /dashboard/compare.
 */

import { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { Navbar } from "@/components/Navbar";
import { MapPin, Heart, ArrowRight, Scale, Trash2, Building2 } from "lucide-react";
import { SAVED_STORAGE_KEY, type SavedLocalItem } from "@/lib/buyer-storage";
import {
  syncLocalFavoritesAction,
  toggleFavoritePropertyAction,
} from "@/app/actions/engagement";

const emptySubscribe = () => () => {};

export default function SavedPage() {
  const [savedItems, setSavedItems] = useState<SavedLocalItem[]>([]);
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const raw = JSON.parse(localStorage.getItem(SAVED_STORAGE_KEY) || "[]");
        const list: SavedLocalItem[] = Array.isArray(raw) ? raw : [];
        setSavedItems(list);
        const ids = list.map((item) => String(item.id)).filter(Boolean);
        if (ids.length > 0) {
          void syncLocalFavoritesAction(ids).catch(() => {});
        }
      } catch {
        setSavedItems([]);
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const removeSavedProperty = (id: string) => {
    const updated = savedItems.filter((p) => String(p.id) !== String(id));
    setSavedItems(updated);
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
    void toggleFavoritePropertyAction(id).catch(() => {});
  };

  if (!mounted) return null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-12 flex flex-col flex-1">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-6 mb-8">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase mb-1">
              Personal Shortlist
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-medium tracking-tight text-foreground">
              Saved Properties
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Shortlisted on this browser ({savedItems.length}{" "}
              {savedItems.length === 1 ? "property" : "properties"}). Sign in to sync across devices.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/dashboard/saved"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors"
            >
              <span>Sync to Account</span>
            </Link>
            <Link
              href="/dashboard/compare"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors"
            >
              <Scale className="w-3.5 h-3.5 text-[#14251D] dark:text-[#D8B66A]" />
              <span>Compare</span>
            </Link>
            <Link
              href="/explore"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-xs font-semibold transition-colors"
            >
              <span>Explore All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {savedItems.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-14 flex flex-col items-center justify-center text-center my-auto">
            <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-4">
              <Heart className="w-6 h-6 text-[#14251D] dark:text-[#D8B66A]" />
            </div>
            <h2 className="font-editorial text-2xl font-medium text-foreground mb-2">
              No Saved Properties Yet
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mb-6">
              Tap the heart icon on any property card on Explore or the homepage to shortlist it
              for comparison and enquiries.
            </p>
            <Link
              href="/explore"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold transition-colors"
            >
              <span>Browse Property Listings</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {savedItems.map((prop) => (
              <div
                key={prop.id}
                className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col group transition-all hover:border-[#14251D]/40 dark:hover:border-[#D8B66A]/40"
              >
                <Link
                  href={`/properties/${prop.id}`}
                  className="relative aspect-[16/10] w-full overflow-hidden bg-secondary block"
                >
                  <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md bg-[#101714]/80 text-[#F5F1E8] text-[11px] font-semibold uppercase tracking-wider">
                    {prop.type || "Property"}
                  </span>

                  {prop.image ? (
                    <Image
                      src={prop.image}
                      alt={prop.title}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <Building2 className="w-8 h-8 opacity-40" />
                    </div>
                  )}
                </Link>

                <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                  <div>
                    <p className="font-semibold text-lg text-foreground mb-1">{prop.price}</p>
                    <Link
                      href={`/properties/${prop.id}`}
                      className="font-editorial text-base font-medium text-foreground hover:underline line-clamp-1 block mb-1"
                    >
                      {prop.title}
                    </Link>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-[#14251D] dark:text-[#D8B66A]" />
                      <span className="truncate">{prop.location || prop.city || "India"}</span>
                    </p>
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                    <Link
                      href={`/properties/${prop.id}`}
                      className="font-semibold text-[#14251D] dark:text-[#D8B66A] hover:underline inline-flex items-center gap-1"
                    >
                      <span>View Details</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => removeSavedProperty(String(prop.id))}
                      aria-label={`Remove ${prop.title} from saved`}
                      className="inline-flex items-center gap-1 text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
