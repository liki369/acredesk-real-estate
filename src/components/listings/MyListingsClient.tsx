"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 9: Owner-Scoped My Listings Management Workspace.
 */

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Inbox,
  Loader2,
  MapPin,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  archiveMyListing,
  deleteDraftListing,
  markListingAsSold,
  renewOrResubmitListing,
  type OwnerListingItem,
} from "@/app/actions/properties";
import { formatINRPrice } from "@/components/PropertyCard";
import type { PropertyStatus } from "@/types/marketplace";

const STATUS_BADGE_MAP: Record<
  PropertyStatus,
  { label: string; className: string }
> = {
  published: {
    label: "Published",
    className:
      "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30",
  },
  pending_review: {
    label: "Pending Review",
    className:
      "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
  },
  draft: {
    label: "Draft",
    className: "bg-muted text-muted-foreground border-border",
  },
  sold: {
    label: "Sold",
    className:
      "bg-blue-500/15 text-blue-800 dark:text-blue-300 border-blue-500/30",
  },
  archived: {
    label: "Archived",
    className: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  },
  rejected: {
    label: "Rejected",
    className:
      "bg-destructive/15 text-destructive border-destructive/30",
  },
  suspended: {
    label: "Suspended",
    className:
      "bg-destructive/15 text-destructive border-destructive/30",
  },
};

type ConfirmAction =
  | { type: "archive"; item: OwnerListingItem }
  | { type: "sold"; item: OwnerListingItem }
  | { type: "delete"; item: OwnerListingItem }
  | null;

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function MyListingsClient({
  initialListings,
  submittedBanner = false,
}: {
  initialListings: OwnerListingItem[];
  submittedBanner?: boolean;
}) {
  const router = useRouter();
  const [listings, setListings] = useState<OwnerListingItem[]>(initialListings);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(
    submittedBanner
      ? {
          type: "success",
          text: "Your listing has been submitted for moderation review.",
        }
      : null
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        (item.locality ?? "").toLowerCase().includes(q)
      );
    });
  }, [listings, statusFilter, searchQuery]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: listings.length };
    for (const item of listings) {
      map[item.status] = (map[item.status] ?? 0) + 1;
    }
    return map;
  }, [listings]);

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    const { type, item } = confirmAction;
    setPendingId(item.id);
    setFeedback(null);

    try {
      if (type === "archive") {
        const res = await archiveMyListing(item.id);
        if (!res.success) {
          setFeedback({ type: "error", text: res.error || "Archive failed." });
        } else {
          setListings((prev) =>
            prev.map((p) =>
              p.id === item.id
                ? {
                    ...p,
                    status: "archived",
                    archived_at: new Date().toISOString(),
                  }
                : p
            )
          );
          setFeedback({
            type: "success",
            text: `"${item.title}" has been archived.`,
          });
        }
      } else if (type === "sold") {
        const res = await markListingAsSold(item.id);
        if (!res.success) {
          setFeedback({
            type: "error",
            text: res.error || "Failed to mark as sold.",
          });
        } else {
          setListings((prev) =>
            prev.map((p) => (p.id === item.id ? { ...p, status: "sold" } : p))
          );
          setFeedback({
            type: "success",
            text: `"${item.title}" marked as Sold.`,
          });
        }
      } else if (type === "delete") {
        const res = await deleteDraftListing(item.id);
        if (!res.success) {
          setFeedback({
            type: "error",
            text: res.error || "Failed to delete draft.",
          });
        } else {
          setListings((prev) => prev.filter((p) => p.id !== item.id));
          setFeedback({
            type: "success",
            text: `Draft "${item.title}" and its uploaded files were deleted.`,
          });
        }
      }
      router.refresh();
    } finally {
      setPendingId(null);
      setConfirmAction(null);
    }
  };

  const handleRenew = async (item: OwnerListingItem) => {
    setPendingId(item.id);
    setFeedback(null);
    try {
      const res = await renewOrResubmitListing(item.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          text: res.error || "Unable to resubmit listing.",
        });
      } else {
        setListings((prev) =>
          prev.map((p) =>
            p.id === item.id
              ? { ...p, status: "pending_review", archived_at: null }
              : p
          )
        );
        setFeedback({
          type: "success",
          text: `"${item.title}" resubmitted for review.`,
        });
        router.refresh();
      }
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-card border border-border rounded-2xl p-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Seller Workspace
          </p>
          <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
            My Listings
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your property drafts, live listings, promotions, and incoming buyer enquiries.
          </p>
        </div>

        <Link
          href="/dashboard/listings/new"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          Add Property
        </Link>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filter Tabs + Search */}
      <div className="bg-card border border-border rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: "all", label: "All" },
            { key: "published", label: "Published" },
            { key: "pending_review", label: "Pending Review" },
            { key: "draft", label: "Drafts" },
            { key: "sold", label: "Sold" },
            { key: "archived", label: "Archived" },
            { key: "rejected", label: "Rejected" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                statusFilter === tab.key
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {tab.label} ({counts[tab.key] ?? 0})
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search your listings by title, city, or locality..."
            className="w-full rounded-xl border border-input bg-background pl-10 pr-4 py-2.5 text-sm"
          />
        </div>
      </div>

      {/* Listings List */}
      {filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-4">
          <Building2 className="w-10 h-10 text-muted-foreground/60 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-serif font-semibold text-foreground">
              {listings.length === 0
                ? "You haven't created any listings yet"
                : "No listings match your current filter"}
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Use the guided 9-step wizard to publish your first property for sale.
            </p>
          </div>
          <Link
            href="/dashboard/listings/new"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
          >
            <PlusCircle className="w-4 h-4" />
            Create Your First Listing
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const badge =
              STATUS_BADGE_MAP[item.status] ?? STATUS_BADGE_MAP.draft;
            const cover = item.media_urls[0];
            const isBusy = pendingId === item.id;

            return (
              <div
                key={item.id}
                className="bg-card border border-border rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row gap-5"
              >
                {/* Cover Thumbnail */}
                <div className="w-full lg:w-56 h-40 rounded-xl overflow-hidden bg-muted shrink-0 relative">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cover}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <Building2 className="w-8 h-8 opacity-40" />
                    </div>
                  )}
                  {item.activePromotion && (
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gold text-charcoal text-[10px] font-bold uppercase tracking-wider">
                      <Sparkles className="w-3 h-3" />
                      {item.activePromotion.promotion_type}
                    </span>
                  )}
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        Listed {formatShortDate(item.created_at)}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
                      <h3 className="text-lg font-serif font-semibold text-foreground truncate">
                        {item.title}
                      </h3>
                      <p className="text-lg font-bold text-primary shrink-0">
                        {item.price > 0 ? formatINRPrice(item.price) : "Draft Price"}
                      </p>
                    </div>

                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {[item.locality, item.city, item.state]
                        .filter(Boolean)
                        .join(", ") || "Location pending"}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Inbox className="w-3.5 h-3.5 text-primary" />
                        <strong className="text-foreground">
                          {item.enquiryCount}
                        </strong>{" "}
                        Enquir{item.enquiryCount === 1 ? "y" : "ies"}
                      </span>

                      {item.activePromotion ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                          <Sparkles className="w-3.5 h-3.5" />
                          Promoted until{" "}
                          {formatShortDate(item.activePromotion.expires_at)}
                        </span>
                      ) : (
                        <span>Standard Placement</span>
                      )}

                      {item.recentActivity[0] && (
                        <span>
                          Last activity:{" "}
                          {item.recentActivity[0].action.replace(/_/g, " ")} (
                          {formatShortDate(item.recentActivity[0].created_at)})
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
                    {item.status === "published" && (
                      <Link
                        href={`/properties/${item.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        View
                      </Link>
                    )}

                    <Link
                      href={`/dashboard/listings/new?draft=${item.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </Link>

                    <Link
                      href={`/dashboard/listings/new?draft=${item.id}&step=7`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </Link>

                    <Link
                      href={`/dashboard/enquiries-received?property=${item.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                    >
                      <Inbox className="w-3.5 h-3.5" />
                      Enquiries ({item.enquiryCount})
                    </Link>

                    {item.status === "published" && (
                      <Link
                        href={`/dashboard/subscription?promote=${item.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gold/50 bg-gold/10 hover:bg-gold/20 text-xs font-semibold text-foreground"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-gold" />
                        Promote
                      </Link>
                    )}

                    {(item.status === "published" ||
                      item.status === "pending_review") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmAction({ type: "sold", item })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                        Mark as Sold
                      </button>
                    )}

                    {item.status !== "archived" && item.status !== "draft" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmAction({ type: "archive", item })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Archive
                      </button>
                    )}

                    {(item.status === "archived" ||
                      item.status === "rejected") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRenew(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        Renew / Resubmit
                      </button>
                    )}

                    {item.status === "draft" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmAction({ type: "delete", item })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-medium ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Draft
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-serif font-semibold text-foreground">
              {confirmAction.type === "archive" && "Archive this listing?"}
              {confirmAction.type === "sold" && "Mark property as Sold?"}
              {confirmAction.type === "delete" && "Delete this draft?"}
            </h3>
            <p className="text-sm text-muted-foreground">
              {confirmAction.type === "archive" &&
                `Archiving "${confirmAction.item.title}" removes it from public search while keeping all enquiries and activity logs intact. Archiving does not reset your one-time free listing entitlement.`}
              {confirmAction.type === "sold" &&
                `Marking "${confirmAction.item.title}" as Sold will close it from active marketplace search and free up a concurrent active listing slot.`}
              {confirmAction.type === "delete" &&
                `Permanently deleting draft "${confirmAction.item.title}" will also remove all uploaded images and documents from storage. This cannot be undone.`}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={pendingId !== null}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg border border-border bg-background hover:bg-muted text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pendingId !== null}
                onClick={executeConfirmedAction}
                className={`px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 ${
                  confirmAction.type === "delete"
                    ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    : "bg-primary text-primary-foreground hover:bg-primary/90"
                }`}
              >
                {pendingId !== null && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
