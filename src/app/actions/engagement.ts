"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 14 Engagement Server Actions:
 * - property_favorites (toggle, sync acredesk_saved localStorage -> DB, list)
 * - saved_searches (create, update/rename/edit filters, delete, opt-in alert toggle)
 * - property_comparisons (add/remove/sync acredesk_compare -> DB, max 4 items)
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getPublicPropertiesByIds } from "@/lib/queries/properties";
import type { PublicPropertyDTO } from "@/types/marketplace";

const MAX_COMPARE_ITEMS = 4;
const MAX_SYNC_FAVORITES = 50;

const UuidSchema = z.string().uuid("Invalid identifier.");

const SavedSearchFiltersSchema = z.object({
  q: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
  locality: z.string().trim().max(80).optional(),
  category: z.string().trim().max(40).optional(),
  minPrice: z.number().finite().nonnegative().optional(),
  maxPrice: z.number().finite().positive().optional(),
  minArea: z.number().finite().nonnegative().optional(),
  maxArea: z.number().finite().positive().optional(),
  bedrooms: z.number().int().min(0).max(20).optional(),
  bathrooms: z.number().int().min(0).max(20).optional(),
  verifiedOnly: z.boolean().optional(),
  premiumOnly: z.boolean().optional(),
  sort: z
    .enum(["recent", "price_asc", "price_desc", "area_desc", "featured"])
    .optional(),
  transaction_type: z.literal("sale").default("sale"),
});

export type SavedSearchFilters = z.infer<typeof SavedSearchFiltersSchema>;

export interface SavedSearchRecord {
  id: string;
  user_id: string;
  name: string;
  filters: SavedSearchFilters;
  email_alerts: boolean;
  last_notified_at: string | null;
  created_at: string;
  updated_at: string;
}

const CreateSavedSearchSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Search name must be at least 2 characters.")
    .max(100, "Search name must be under 100 characters."),
  filters: SavedSearchFiltersSchema.default({ transaction_type: "sale" }),
  emailAlerts: z.boolean().default(false),
});

const UpdateSavedSearchSchema = z.object({
  id: UuidSchema,
  name: z
    .string()
    .trim()
    .min(2, "Search name must be at least 2 characters.")
    .max(100, "Search name must be under 100 characters.")
    .optional(),
  filters: SavedSearchFiltersSchema.optional(),
  emailAlerts: z.boolean().optional(),
});

function cleanFilters(raw: SavedSearchFilters): SavedSearchFilters {
  const cleaned: SavedSearchFilters = { transaction_type: "sale" };
  if (raw.q) cleaned.q = raw.q;
  if (raw.city) cleaned.city = raw.city;
  if (raw.locality) cleaned.locality = raw.locality;
  if (raw.category) cleaned.category = raw.category;
  if (typeof raw.minPrice === "number" && raw.minPrice > 0) cleaned.minPrice = raw.minPrice;
  if (typeof raw.maxPrice === "number" && raw.maxPrice > 0) cleaned.maxPrice = raw.maxPrice;
  if (typeof raw.minArea === "number" && raw.minArea > 0) cleaned.minArea = raw.minArea;
  if (typeof raw.maxArea === "number" && raw.maxArea > 0) cleaned.maxArea = raw.maxArea;
  if (typeof raw.bedrooms === "number" && raw.bedrooms > 0) cleaned.bedrooms = raw.bedrooms;
  if (typeof raw.bathrooms === "number" && raw.bathrooms > 0) cleaned.bathrooms = raw.bathrooms;
  if (raw.verifiedOnly) cleaned.verifiedOnly = true;
  if (raw.premiumOnly) cleaned.premiumOnly = true;
  if (raw.sort) cleaned.sort = raw.sort;
  return cleaned;
}

/* -------------------------------------------------------------------------- */
/* Favorites (`property_favorites`)                                           */
/* -------------------------------------------------------------------------- */

export async function toggleFavoritePropertyAction(propertyId: string): Promise<{
  ok: boolean;
  isFavorite?: boolean;
  requiresAuth?: boolean;
  error?: string;
}> {
  const parsed = UuidSchema.safeParse(propertyId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid property identifier." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        ok: false,
        requiresAuth: true,
        error: "Please sign in to save properties to your account.",
      };
    }

    const { data: existing } = await supabase
      .from("property_favorites")
      .select("id")
      .eq("user_id", user.id)
      .eq("property_id", parsed.data)
      .maybeSingle();

    if (existing?.id) {
      const { error: delError } = await supabase
        .from("property_favorites")
        .delete()
        .eq("id", existing.id)
        .eq("user_id", user.id);

      if (delError) {
        return { ok: false, error: "Unable to remove property from saved list." };
      }

      revalidatePath("/dashboard/saved");
      revalidatePath("/dashboard");
      return { ok: true, isFavorite: false };
    }

    const { data: property } = await supabase
      .from("properties")
      .select("id")
      .eq("id", parsed.data)
      .eq("status", "published")
      .eq("transaction_type", "sale")
      .maybeSingle();

    if (!property) {
      return { ok: false, error: "Only published sales properties can be saved." };
    }

    const { error: insError } = await supabase
      .from("property_favorites")
      .insert({ user_id: user.id, property_id: parsed.data });

    if (insError) {
      return { ok: false, error: "Unable to save property right now." };
    }

    revalidatePath("/dashboard/saved");
    revalidatePath("/dashboard");
    return { ok: true, isFavorite: true };
  } catch {
    return { ok: false, error: "Unexpected error updating saved properties." };
  }
}

export async function syncLocalFavoritesAction(propertyIds: string[]): Promise<{
  ok: boolean;
  syncedCount: number;
  favoriteIds: string[];
  requiresAuth?: boolean;
  error?: string;
}> {
  const validIds = Array.from(
    new Set(
      (Array.isArray(propertyIds) ? propertyIds : [])
        .filter((id) => UuidSchema.safeParse(id).success)
        .slice(0, MAX_SYNC_FAVORITES)
    )
  );

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        ok: false,
        syncedCount: 0,
        favoriteIds: [],
        requiresAuth: true,
        error: "Authentication required.",
      };
    }

    let syncedCount = 0;

    if (validIds.length > 0) {
      const { data: publishedProps } = await supabase
        .from("properties")
        .select("id")
        .in("id", validIds)
        .eq("status", "published")
        .eq("transaction_type", "sale");

      const publishedIds = (publishedProps ?? []).map((p) => String(p.id));

      if (publishedIds.length > 0) {
        const rows = publishedIds.map((pid) => ({
          user_id: user.id,
          property_id: pid,
        }));

        const { error: upsertErr } = await supabase
          .from("property_favorites")
          .upsert(rows, { onConflict: "user_id,property_id", ignoreDuplicates: true });

        if (!upsertErr) {
          syncedCount = publishedIds.length;
        }
      }
    }

    const { data: allFavs } = await supabase
      .from("property_favorites")
      .select("property_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    const favoriteIds = (allFavs ?? []).map((row) => String(row.property_id));

    if (syncedCount > 0) {
      revalidatePath("/dashboard/saved");
      revalidatePath("/dashboard");
    }

    return { ok: true, syncedCount, favoriteIds };
  } catch {
    return {
      ok: false,
      syncedCount: 0,
      favoriteIds: [],
      error: "Failed to sync saved properties.",
    };
  }
}

export async function getUserFavoriteProperties(userId: string): Promise<PublicPropertyDTO[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("property_favorites")
      .select("property_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error || !Array.isArray(data) || data.length === 0) {
      return [];
    }

    const ids = data.map((row) => String(row.property_id));
    return getPublicPropertiesByIds(ids);
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/* Saved Searches (`saved_searches`)                                          */
/* -------------------------------------------------------------------------- */

export async function listUserSavedSearches(userId: string): Promise<SavedSearchRecord[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("saved_searches")
      .select("id, user_id, name, filters, email_alerts, last_notified_at, created_at, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (error || !Array.isArray(data)) return [];
    return data as SavedSearchRecord[];
  } catch {
    return [];
  }
}

export async function createSavedSearchAction(
  input: z.input<typeof CreateSavedSearchSchema>
): Promise<{
  ok: boolean;
  search?: SavedSearchRecord;
  requiresAuth?: boolean;
  error?: string;
}> {
  const parsed = CreateSavedSearchSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid saved search details.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        ok: false,
        requiresAuth: true,
        error: "Please sign in to save searches.",
      };
    }

    const filters = cleanFilters(parsed.data.filters);

    const { data, error } = await supabase
      .from("saved_searches")
      .insert({
        user_id: user.id,
        name: parsed.data.name,
        filters,
        email_alerts: parsed.data.emailAlerts,
      })
      .select("id, user_id, name, filters, email_alerts, last_notified_at, created_at, updated_at")
      .single();

    if (error || !data) {
      return { ok: false, error: "Could not save search right now." };
    }

    revalidatePath("/dashboard/saved-searches");
    return { ok: true, search: data as SavedSearchRecord };
  } catch {
    return { ok: false, error: "Unexpected error creating saved search." };
  }
}

export async function updateSavedSearchAction(
  input: z.input<typeof UpdateSavedSearchSchema>
): Promise<{
  ok: boolean;
  search?: SavedSearchRecord;
  error?: string;
}> {
  const parsed = UpdateSavedSearchSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid saved search update.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, error: "Authentication required." };
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.filters !== undefined) updates.filters = cleanFilters(parsed.data.filters);
    if (parsed.data.emailAlerts !== undefined) updates.email_alerts = parsed.data.emailAlerts;

    if (Object.keys(updates).length === 0) {
      return { ok: false, error: "No changes provided." };
    }

    const { data, error } = await supabase
      .from("saved_searches")
      .update(updates)
      .eq("id", parsed.data.id)
      .eq("user_id", user.id)
      .select("id, user_id, name, filters, email_alerts, last_notified_at, created_at, updated_at")
      .single();

    if (error || !data) {
      return { ok: false, error: "Saved search not found or cannot be updated." };
    }

    revalidatePath("/dashboard/saved-searches");
    return { ok: true, search: data as SavedSearchRecord };
  } catch {
    return { ok: false, error: "Unexpected error updating saved search." };
  }
}

export async function toggleSavedSearchAlertAction(
  id: string,
  emailAlerts: boolean
): Promise<{ ok: boolean; emailAlerts?: boolean; error?: string }> {
  const res = await updateSavedSearchAction({ id, emailAlerts: Boolean(emailAlerts) });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, emailAlerts: res.search?.email_alerts ?? Boolean(emailAlerts) };
}

export async function deleteSavedSearchAction(id: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const parsed = UuidSchema.safeParse(id);
  if (!parsed.success) {
    return { ok: false, error: "Invalid saved search identifier." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, error: "Authentication required." };
    }

    const { error } = await supabase
      .from("saved_searches")
      .delete()
      .eq("id", parsed.data)
      .eq("user_id", user.id);

    if (error) {
      return { ok: false, error: "Unable to delete saved search." };
    }

    revalidatePath("/dashboard/saved-searches");
    return { ok: true };
  } catch {
    return { ok: false, error: "Unexpected error deleting saved search." };
  }
}

/* -------------------------------------------------------------------------- */
/* Property Comparisons (`property_comparisons`, max 4)                       */
/* -------------------------------------------------------------------------- */

export async function toggleComparePropertyAction(propertyId: string): Promise<{
  ok: boolean;
  isCompared?: boolean;
  limitReached?: boolean;
  count?: number;
  requiresAuth?: boolean;
  error?: string;
}> {
  const parsed = UuidSchema.safeParse(propertyId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid property identifier." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        ok: false,
        requiresAuth: true,
        error: "Please sign in to save property comparisons.",
      };
    }

    const { data: currentRows } = await supabase
      .from("property_comparisons")
      .select("id, property_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    const rows = Array.isArray(currentRows) ? currentRows : [];
    const existing = rows.find((r) => String(r.property_id) === parsed.data);

    if (existing) {
      const { error: delErr } = await supabase
        .from("property_comparisons")
        .delete()
        .eq("id", existing.id)
        .eq("user_id", user.id);

      if (delErr) {
        return { ok: false, error: "Unable to remove property from comparison." };
      }

      revalidatePath("/dashboard/compare");
      return { ok: true, isCompared: false, count: Math.max(0, rows.length - 1) };
    }

    if (rows.length >= MAX_COMPARE_ITEMS) {
      return {
        ok: false,
        limitReached: true,
        count: rows.length,
        error: `You can compare up to ${MAX_COMPARE_ITEMS} properties side by side.`,
      };
    }

    const { data: property } = await supabase
      .from("properties")
      .select("id")
      .eq("id", parsed.data)
      .eq("status", "published")
      .eq("transaction_type", "sale")
      .maybeSingle();

    if (!property) {
      return { ok: false, error: "Only published sales properties can be compared." };
    }

    const { error: insErr } = await supabase
      .from("property_comparisons")
      .insert({ user_id: user.id, property_id: parsed.data });

    if (insErr) {
      return { ok: false, error: "Unable to add property to comparison." };
    }

    revalidatePath("/dashboard/compare");
    return { ok: true, isCompared: true, count: rows.length + 1 };
  } catch {
    return { ok: false, error: "Unexpected error updating comparison list." };
  }
}

export async function syncLocalCompareAction(propertyIds: string[]): Promise<{
  ok: boolean;
  compareIds: string[];
  syncedCount: number;
  error?: string;
}> {
  const validIds = Array.from(
    new Set(
      (Array.isArray(propertyIds) ? propertyIds : []).filter((id) => UuidSchema.safeParse(id).success)
    )
  ).slice(0, MAX_COMPARE_ITEMS);

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, compareIds: [], syncedCount: 0, error: "Authentication required." };
    }

    const { data: currentRows } = await supabase
      .from("property_comparisons")
      .select("property_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    const existingIds = new Set((currentRows ?? []).map((r) => String(r.property_id)));
    const remainingSlots = Math.max(0, MAX_COMPARE_ITEMS - existingIds.size);
    const candidateIds = validIds.filter((id) => !existingIds.has(id)).slice(0, remainingSlots);

    let syncedCount = 0;

    if (candidateIds.length > 0) {
      const { data: publishedProps } = await supabase
        .from("properties")
        .select("id")
        .in("id", candidateIds)
        .eq("status", "published")
        .eq("transaction_type", "sale");

      const publishedIds = (publishedProps ?? []).map((p) => String(p.id));
      if (publishedIds.length > 0) {
        const { error: upsertErr } = await supabase
          .from("property_comparisons")
          .upsert(
            publishedIds.map((pid) => ({ user_id: user.id, property_id: pid })),
            { onConflict: "user_id,property_id", ignoreDuplicates: true }
          );
        if (!upsertErr) {
          syncedCount = publishedIds.length;
        }
      }
    }

    const { data: updatedRows } = await supabase
      .from("property_comparisons")
      .select("property_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    const compareIds = (updatedRows ?? []).map((r) => String(r.property_id));
    if (syncedCount > 0) {
      revalidatePath("/dashboard/compare");
    }

    return { ok: true, compareIds, syncedCount };
  } catch {
    return { ok: false, compareIds: [], syncedCount: 0, error: "Failed to sync comparison list." };
  }
}

export async function removeComparePropertyAction(propertyId: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const parsed = UuidSchema.safeParse(propertyId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid property identifier." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, error: "Authentication required." };
    }

    const { error } = await supabase
      .from("property_comparisons")
      .delete()
      .eq("user_id", user.id)
      .eq("property_id", parsed.data);

    if (error) {
      return { ok: false, error: "Unable to remove property from comparison." };
    }

    revalidatePath("/dashboard/compare");
    return { ok: true };
  } catch {
    return { ok: false, error: "Unexpected error removing comparison." };
  }
}

export async function clearComparePropertiesAction(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, error: "Authentication required." };
    }

    const { error } = await supabase
      .from("property_comparisons")
      .delete()
      .eq("user_id", user.id);

    if (error) {
      return { ok: false, error: "Unable to clear comparison list." };
    }

    revalidatePath("/dashboard/compare");
    return { ok: true };
  } catch {
    return { ok: false, error: "Unexpected error clearing comparison list." };
  }
}

export async function getUserCompareProperties(userId: string): Promise<PublicPropertyDTO[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("property_comparisons")
      .select("property_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(MAX_COMPARE_ITEMS);

    if (error || !Array.isArray(data) || data.length === 0) {
      return [];
    }

    const ids = data.map((row) => String(row.property_id));
    return getPublicPropertiesByIds(ids);
  } catch {
    return [];
  }
}
