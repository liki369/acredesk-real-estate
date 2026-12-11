"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Client workspace for Saved Searches (/dashboard/saved-searches).
 */

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Bell,
  BellOff,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  Check,
  X,
} from "lucide-react";
import {
  createSavedSearchAction,
  deleteSavedSearchAction,
  toggleSavedSearchAlertAction,
  updateSavedSearchAction,
  type SavedSearchFilters,
  type SavedSearchRecord,
} from "@/app/actions/engagement";

function buildExploreHref(filters: SavedSearchFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.city) params.set("city", filters.city);
  if (filters.locality) params.set("locality", filters.locality);
  if (filters.category) params.set("category", filters.category);
  if (filters.minPrice) params.set("minPrice", String(filters.minPrice));
  if (filters.maxPrice) params.set("maxPrice", String(filters.maxPrice));
  if (filters.minArea) params.set("minArea", String(filters.minArea));
  if (filters.maxArea) params.set("maxArea", String(filters.maxArea));
  if (filters.bedrooms) params.set("bedrooms", String(filters.bedrooms));
  if (filters.bathrooms) params.set("bathrooms", String(filters.bathrooms));
  if (filters.verifiedOnly) params.set("verified", "true");
  if (filters.premiumOnly) params.set("premium", "true");
  if (filters.sort) params.set("sort", filters.sort);
  const qs = params.toString();
  return qs ? `/explore?${qs}` : "/explore";
}

function summarizeFilters(filters: SavedSearchFilters): string[] {
  const tags: string[] = ["For Sale"];
  if (filters.q) tags.push(`Keyword: ${filters.q}`);
  if (filters.city) tags.push(`City: ${filters.city}`);
  if (filters.category) tags.push(`Type: ${filters.category}`);
  if (filters.minPrice) tags.push(`Min ₹${filters.minPrice.toLocaleString("en-IN")}`);
  if (filters.maxPrice) tags.push(`Max ₹${filters.maxPrice.toLocaleString("en-IN")}`);
  if (filters.minArea) tags.push(`Min ${filters.minArea.toLocaleString("en-IN")} sq.ft`);
  if (filters.maxArea) tags.push(`Max ${filters.maxArea.toLocaleString("en-IN")} sq.ft`);
  if (filters.bedrooms) tags.push(`${filters.bedrooms}+ Beds`);
  if (filters.bathrooms) tags.push(`${filters.bathrooms}+ Baths`);
  if (filters.verifiedOnly) tags.push("Verified Only");
  return tags;
}

export function SavedSearchesClient({
  initialSearches,
  emailProviderConfigured,
}: {
  initialSearches: SavedSearchRecord[];
  emailProviderConfigured: boolean;
}) {
  const router = useRouter();
  const [searches, setSearches] = useState<SavedSearchRecord[]>(initialSearches);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editMinPrice, setEditMinPrice] = useState("");
  const [editMaxPrice, setEditMaxPrice] = useState("");
  const [editBedrooms, setEditBedrooms] = useState("");
  const [editVerifiedOnly, setEditVerifiedOnly] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  // Create form state
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [category, setCategory] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [emailAlerts, setEmailAlerts] = useState(false);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const filters: SavedSearchFilters = {
      transaction_type: "sale",
      ...(city.trim() ? { city: city.trim() } : {}),
      ...(category ? { category } : {}),
      ...(minPrice ? { minPrice: Number(minPrice) } : {}),
      ...(maxPrice ? { maxPrice: Number(maxPrice) } : {}),
      ...(bedrooms ? { bedrooms: Number(bedrooms) } : {}),
      ...(verifiedOnly ? { verifiedOnly: true } : {}),
    };

    startTransition(async () => {
      const res = await createSavedSearchAction({
        name,
        filters,
        emailAlerts,
      });

      if (res.ok && res.search) {
        setSearches((prev) => [res.search!, ...prev]);
        setName("");
        setCity("");
        setCategory("");
        setMinPrice("");
        setMaxPrice("");
        setBedrooms("");
        setVerifiedOnly(false);
        setEmailAlerts(false);
        setShowForm(false);
        setFeedback({ type: "success", message: "Saved search created." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error || "Unable to save search." });
      }
    });
  };

  const handleToggleAlert = (item: SavedSearchRecord) => {
    const nextValue = !item.email_alerts;
    setSearches((prev) =>
      prev.map((s) => (s.id === item.id ? { ...s, email_alerts: nextValue } : s))
    );

    startTransition(async () => {
      const res = await toggleSavedSearchAlertAction(item.id, nextValue);
      if (!res.ok) {
        setSearches((prev) =>
          prev.map((s) => (s.id === item.id ? { ...s, email_alerts: item.email_alerts } : s))
        );
        setFeedback({ type: "error", message: res.error || "Could not update alert preference." });
      }
    });
  };

  const startEditing = (item: SavedSearchRecord) => {
    const f = item.filters || { transaction_type: "sale" };
    setEditingId(item.id);
    setEditName(item.name);
    setEditCity(f.city ?? "");
    setEditCategory(f.category ?? "");
    setEditMinPrice(f.minPrice ? String(f.minPrice) : "");
    setEditMaxPrice(f.maxPrice ? String(f.maxPrice) : "");
    setEditBedrooms(f.bedrooms ? String(f.bedrooms) : "");
    setEditVerifiedOnly(Boolean(f.verifiedOnly));
  };

  const handleEditSave = (item: SavedSearchRecord) => {
    if (!editName.trim()) return;
    setFeedback(null);
    const updatedFilters: SavedSearchFilters = {
      ...(item.filters || { transaction_type: "sale" }),
      transaction_type: "sale",
      city: editCity.trim() || undefined,
      category: editCategory || undefined,
      minPrice: editMinPrice ? Number(editMinPrice) : undefined,
      maxPrice: editMaxPrice ? Number(editMaxPrice) : undefined,
      bedrooms: editBedrooms ? Number(editBedrooms) : undefined,
      verifiedOnly: editVerifiedOnly || undefined,
    };

    startTransition(async () => {
      const res = await updateSavedSearchAction({
        id: item.id,
        name: editName.trim(),
        filters: updatedFilters,
      });
      if (res.ok && res.search) {
        setSearches((prev) => prev.map((s) => (s.id === item.id ? res.search! : s)));
        setEditingId(null);
        setFeedback({ type: "success", message: "Saved search updated." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error || "Could not update saved search." });
      }
    });
  };

  const handleDelete = (id: string) => {
    setSearches((prev) => prev.filter((s) => s.id !== id));
    startTransition(async () => {
      const res = await deleteSavedSearchAction(id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error || "Could not delete saved search." });
        router.refresh();
      }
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
            Saved Searches
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Save sales filter presets and manage optional alert opt-ins.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? "Close Form" : "New Saved Search"}</span>
        </button>
      </div>

      {!emailProviderConfigured && (
        <div className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-xs text-muted-foreground">
          Email alert delivery is currently in standby until an email provider is configured. Your
          opt-in preferences are saved and strictly respected.
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-border bg-card p-6 space-y-4"
        >
          <h2 className="font-serif text-lg font-semibold text-foreground">
            Create Sales Search Preset
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Search Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Bengaluru 3BHK Villas"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                City
              </label>
              <input
                type="text"
                placeholder="e.g. Bengaluru"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">All Sale Categories</option>
                <option value="house">House</option>
                <option value="villa">Villa</option>
                <option value="plot">Plot</option>
                <option value="land">Land</option>
                <option value="commercial">Commercial</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Min Price (INR)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 5000000"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Max Price (INR)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 25000000"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Min Bedrooms
              </label>
              <input
                type="number"
                min={0}
                max={20}
                placeholder="e.g. 3"
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="rounded border-border"
              />
              <span>Verified listings only</span>
            </label>

            <label className="inline-flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                className="rounded border-border"
              />
              <span>Opt in to new-listing email alerts</span>
            </label>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold disabled:opacity-50"
            >
              {isPending ? "Saving..." : "Save Search"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {searches.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-secondary flex items-center justify-center">
            <Bookmark className="w-6 h-6 text-[#14251D] dark:text-[#D8B66A]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-serif text-xl font-semibold text-foreground">
              No Saved Searches Yet
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Create a search preset for your preferred city, budget, and property type to revisit
              matching listings in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Create Your First Search</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {searches.map((item) => {
            const tags = summarizeFilters(item.filters || { transaction_type: "sale" });
            const isEditing = editingId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-border bg-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-2.5">
                  {isEditing ? (
                    <div className="space-y-3 w-full max-w-2xl">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Search name"
                          aria-label="Edit search name"
                          className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                        />
                        <input
                          type="text"
                          value={editCity}
                          onChange={(e) => setEditCity(e.target.value)}
                          placeholder="City"
                          aria-label="Edit city filter"
                          className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                        />
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          aria-label="Edit category filter"
                          className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                        >
                          <option value="">All Sale Categories</option>
                          <option value="house">House</option>
                          <option value="villa">Villa</option>
                          <option value="plot">Plot</option>
                          <option value="land">Land</option>
                          <option value="commercial">Commercial</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          value={editMinPrice}
                          onChange={(e) => setEditMinPrice(e.target.value)}
                          placeholder="Min Price (INR)"
                          aria-label="Edit minimum price"
                          className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                        />
                        <input
                          type="number"
                          min={0}
                          value={editMaxPrice}
                          onChange={(e) => setEditMaxPrice(e.target.value)}
                          placeholder="Max Price (INR)"
                          aria-label="Edit maximum price"
                          className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                        />
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={editBedrooms}
                          onChange={(e) => setEditBedrooms(e.target.value)}
                          placeholder="Min Bedrooms"
                          aria-label="Edit minimum bedrooms"
                          className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editVerifiedOnly}
                            onChange={(e) => setEditVerifiedOnly(e.target.checked)}
                            className="rounded border-border"
                          />
                          <span>Verified listings only</span>
                        </label>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleEditSave(item)}
                          aria-label="Save changes"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel edit"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-secondary text-muted-foreground text-xs font-medium"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-base text-foreground">{item.name}</h3>
                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        aria-label={`Edit ${item.name}`}
                        className="p-1 text-muted-foreground hover:text-foreground"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full bg-secondary text-secondary-foreground text-xs font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggleAlert(item)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      item.email_alerts
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.email_alerts ? (
                      <>
                        <Bell className="w-3.5 h-3.5" />
                        <span>Alerts On</span>
                      </>
                    ) : (
                      <>
                        <BellOff className="w-3.5 h-3.5" />
                        <span>Alerts Off</span>
                      </>
                    )}
                  </button>

                  <Link
                    href={buildExploreHref(item.filters || { transaction_type: "sale" })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-xs font-semibold transition-colors"
                  >
                    <span>Run Search</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDelete(item.id)}
                    aria-label={`Delete ${item.name}`}
                    className="p-2 rounded-lg border border-border text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
