"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Proprietary Inventory & Real Estate Database Actions Module.
 * Unauthorized copying, scraping, or distribution is strictly prohibited.
 */

import { createClient, createAdminClient } from "@/lib/supabase/server";
import {
  evaluateListingEntitlement,
  submitPropertyWithEntitlementRpc,
} from "@/app/actions/entitlements";
import { PropertyInsertSchema } from "@/lib/validations";
import { revalidatePath } from "next/cache";
import {
  STORAGE_BUCKETS,
  extractStoragePathFromMediaUrl,
  isOwnedStoragePath,
} from "@/lib/storage/validation";
import {
  getActivePromotion,
  type ActivePromotionBadge,
  type PropertyStatus,
  type RawPromotionRecord,
} from "@/types/marketplace";

export type PropertyRecord = Record<string, unknown> & { id: string };

export type PropertyActionState = {
  error?: string;
  details?: unknown;
  success?: boolean;
  data?: PropertyRecord;
};

const DEFAULT_TYPE_IMAGES: Record<string, string> = {
  house: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&q=80&w=800",
  villa: "https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&q=80&w=800",
  land: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=800",
  plot: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=800",
  commercial: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=800",
};

function parseOptionalCoord(val: FormDataEntryValue | null): string | undefined {
  if (val === null) return undefined;
  const trimmed = val.toString().trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export async function createProperty(
  _prevState: PropertyActionState | null,
  formData: FormData
): Promise<PropertyActionState> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized: Authentication required." };
  }

  const supabaseAdmin = await createAdminClient();
  const { data: userRecord } = await supabaseAdmin
    .from("users")
    .select("id, role")
    .eq("id", user.id)
    .single();

  if (!userRecord || !["superadmin", "dealer"].includes(userRecord.role)) {
    return { error: "Forbidden: Insufficient permissions to create properties." };
  }

  const dealerId = user.id;

  // Parse raw form data (no hardcoded coordinate fallbacks)
  const rawData = {
    title: formData.get("title"),
    type: formData.get("type"),
    price: formData.get("price"),
    address: formData.get("address"),
    city: formData.get("city"),
    lat: parseOptionalCoord(formData.get("lat")),
    lng: parseOptionalCoord(formData.get("lng")),
    status: formData.get("status") || "published",
  };

  // Validate via Zod
  const validated = PropertyInsertSchema.safeParse(rawData);
  if (!validated.success) {
    return { error: "Validation failed", details: validated.error.flatten() };
  }

  const { title, type, price, address, city, lat, lng, status } = validated.data;

  // Map type to valid Postgres DB Enum ('house' | 'land' | 'commercial')
  const dbType =
    type === "plot" || type === "land"
      ? "land"
      : type === "villa" || type === "house"
        ? "house"
        : "commercial";

  // Build the point string for PostGIS
  const pointStr = `POINT(${lng} ${lat})`;
  const defaultImage = DEFAULT_TYPE_IMAGES[type] || DEFAULT_TYPE_IMAGES.house;
  const effectiveStatus = userRecord.role === "superadmin" ? status || "published" : "draft";

  const description = formData.get("description")?.toString().trim() || "";
  const area =
    formData.get("area")?.toString().trim() ||
    (type === "land" || type === "plot" ? "2.5 Acres" : "3,200 sq ft");
  const bedrooms = formData.get("bedrooms")
    ? Number(formData.get("bedrooms"))
    : type === "house" || type === "villa"
      ? 4
      : undefined;
  const bathrooms = formData.get("bathrooms")
    ? Number(formData.get("bathrooms"))
    : type === "house" || type === "villa"
      ? 3
      : undefined;

  const { data, error } = await supabaseAdmin
    .from("properties")
    .insert({
      title,
      type: dbType,
      price,
      address,
      city,
      lat_lng: pointStr,
      status: effectiveStatus,
      dealer_id: dealerId,
      media_urls: [defaultImage],
      specs: {
        sub_type: type,
        description: description || `${type} located at ${address}, ${city}.`,
        bedrooms,
        bathrooms,
        area,
      },
    })
    .select()
    .single();

  if (error) {
    console.error("DB Insert Property Error:", error);
    return { error: "Failed to create property in database" };
  }

  revalidatePath("/");
  revalidatePath("/admin/inventory");
  revalidatePath("/dashboard/inventory");

  return { success: true, data };
}

export async function updateProperty(
  _prevState: PropertyActionState | null,
  formData: FormData
): Promise<PropertyActionState> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized: Authentication required." };
  }

  const propertyId = formData.get("id")?.toString();
  if (!propertyId) {
    return { error: "Missing property ID for update" };
  }

  const supabaseAdmin = await createAdminClient();

  const { data: userRecord } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  // Fetch current property to verify ownership and preserve media_urls / existing specs
  const { data: currentProp } = await supabaseAdmin
    .from("properties")
    .select("dealer_id, status, media_urls, specs")
    .eq("id", propertyId)
    .single();

  if (!currentProp) {
    return { error: "Property not found." };
  }

  if (userRecord?.role !== "superadmin" && currentProp.dealer_id !== user.id) {
    return { error: "Forbidden: You do not have permission to update this property." };
  }

  if (userRecord?.role !== "superadmin" && currentProp.status === "suspended") {
    return { error: "Forbidden: Suspended listings cannot be modified by sellers." };
  }

  const rawData = {
    title: formData.get("title"),
    type: formData.get("type"),
    price: formData.get("price"),
    address: formData.get("address"),
    city: formData.get("city"),
    lat: parseOptionalCoord(formData.get("lat")),
    lng: parseOptionalCoord(formData.get("lng")),
    status: formData.get("status") || "published",
  };

  const validated = PropertyInsertSchema.safeParse(rawData);
  if (!validated.success) {
    return { error: "Validation failed", details: validated.error.flatten() };
  }

  const { title, type, price, address, city, lat, lng, status } = validated.data;

  const dbType =
    type === "plot" || type === "land"
      ? "land"
      : type === "villa" || type === "house"
        ? "house"
        : "commercial";
  const pointStr = `POINT(${lng} ${lat})`;

  const description = formData.get("description")?.toString().trim() || "";
  const area =
    formData.get("area")?.toString().trim() ||
    (type === "land" || type === "plot" ? "2.5 Acres" : "3,200 sq ft");
  const bedrooms = formData.get("bedrooms")
    ? Number(formData.get("bedrooms"))
    : type === "house" || type === "villa"
      ? 4
      : undefined;
  const bathrooms = formData.get("bathrooms")
    ? Number(formData.get("bathrooms"))
    : type === "house" || type === "villa"
      ? 3
      : undefined;

  const defaultImage = DEFAULT_TYPE_IMAGES[type] || DEFAULT_TYPE_IMAGES.house;
  const mediaUrls =
    currentProp.media_urls && currentProp.media_urls.length > 0
      ? currentProp.media_urls
      : [defaultImage];
  const existingSpecs = (currentProp.specs as Record<string, unknown>) || {};
  const effectiveStatus =
    userRecord?.role === "superadmin"
      ? status || "published"
      : status === "draft" || status === "sold"
        ? status
        : currentProp.status || "draft";

  const { data, error } = await supabaseAdmin
    .from("properties")
    .update({
      title,
      type: dbType,
      price,
      address,
      city,
      lat_lng: pointStr,
      status: effectiveStatus,
      media_urls: mediaUrls,
      specs: {
        ...existingSpecs,
        sub_type: type,
        description: description || `${type} located at ${address}, ${city}.`,
        bedrooms,
        bathrooms,
        area,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", propertyId)
    .select()
    .single();

  if (error) {
    console.error("DB Update Property Error:", error);
    return { error: "Failed to update property in database" };
  }

  revalidatePath("/");
  revalidatePath("/admin/inventory");
  revalidatePath("/dashboard/inventory");

  return { success: true, data };
}

export async function getPublishedProperties() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required.", data: [] };
  }

  const supabaseAdmin = await createAdminClient();
  const { data: userRecord } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!userRecord || userRecord.role !== "superadmin") {
    return { success: false, error: "Forbidden: Superadmin access required.", data: [] };
  }

  const { data, error } = await supabaseAdmin
    .from("properties")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching published properties:", error);
    return { success: false, error: error.message, data: [] };
  }

  return { success: true, error: null, data: data || [] };
}

export async function deleteProperty(propertyId: string) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized: Authentication required." };
  }

  if (!propertyId) {
    return { error: "Missing property ID." };
  }

  const supabaseAdmin = await createAdminClient();

  const { data: userRecord } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  const { data: currentProp } = await supabaseAdmin
    .from("properties")
    .select("dealer_id, status")
    .eq("id", propertyId)
    .single();

  if (!currentProp) {
    return { error: "Property not found." };
  }

  if (userRecord?.role !== "superadmin" && currentProp.dealer_id !== user.id) {
    return { error: "Forbidden: You do not own this property." };
  }

  if (userRecord?.role !== "superadmin" && currentProp.status !== "draft") {
    return { error: "Forbidden: Only draft listings can be deleted by sellers. Use archive instead." };
  }

  const { error } = await supabaseAdmin
    .from("properties")
    .delete()
    .eq("id", propertyId);

  if (error) {
    console.error("Delete Property Error:", error);
    return { error: "Failed to delete property" };
  }

  revalidatePath("/");
  revalidatePath("/admin/inventory");
  revalidatePath("/dashboard/inventory");

  return { success: true };
}

// ============================================================================
// Phase 9: Owner-Scoped Listing Management Server Actions
// ============================================================================

export interface PropertyActivityLogEntry {
  id: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface OwnerListingItem {
  id: string;
  title: string;
  type: string;
  category: string | null;
  transaction_type: string;
  price: number;
  address: string;
  locality: string | null;
  city: string;
  state: string | null;
  status: PropertyStatus;
  media_urls: string[];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  enquiryCount: number;
  activePromotion: ActivePromotionBadge | null;
  recentActivity: PropertyActivityLogEntry[];
}

async function recordListingActivity(
  adminClient: Awaited<ReturnType<typeof createAdminClient>>,
  propertyId: string,
  actorId: string,
  action: string,
  details: Record<string, unknown> = {}
) {
  try {
    await adminClient.from("property_activity_logs").insert({
      property_id: propertyId,
      actor_id: actorId,
      action,
      details,
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function getMyListings(): Promise<{
  success: boolean;
  error?: string;
  data: OwnerListingItem[];
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      error: "Unauthorized: Authentication required.",
      data: [],
    };
  }

  const adminClient = await createAdminClient();
  const { data: rows, error } = await adminClient
    .from("properties")
    .select("*")
    .eq("dealer_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return {
      success: false,
      error: "Failed to load your listings.",
      data: [],
    };
  }

  const propertyRows = Array.isArray(rows) ? rows : [];
  if (propertyRows.length === 0) {
    return { success: true, data: [] };
  }

  const propertyIds = propertyRows.map((p) => p.id as string);

  const [inquiriesRes, promosRes, logsRes] = await Promise.all([
    adminClient
      .from("property_inquiries")
      .select("id, property_id")
      .in("property_id", propertyIds),
    adminClient
      .from("property_promotions")
      .select("property_id, promotion_type, status, starts_at, expires_at")
      .in("property_id", propertyIds),
    adminClient
      .from("property_activity_logs")
      .select("id, property_id, action, details, created_at")
      .in("property_id", propertyIds)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const enquiryCountMap = new Map<string, number>();
  for (const inq of inquiriesRes.data ?? []) {
    const pid = inq.property_id as string | null;
    if (pid) {
      enquiryCountMap.set(pid, (enquiryCountMap.get(pid) ?? 0) + 1);
    }
  }

  const promoMap = new Map<string, RawPromotionRecord[]>();
  for (const pr of promosRes.data ?? []) {
    const pid = pr.property_id as string;
    const list = promoMap.get(pid) ?? [];
    list.push({
      promotion_type: pr.promotion_type,
      status: pr.status,
      starts_at: pr.starts_at,
      expires_at: pr.expires_at,
    });
    promoMap.set(pid, list);
  }

  const logsMap = new Map<string, PropertyActivityLogEntry[]>();
  for (const log of logsRes.data ?? []) {
    const pid = log.property_id as string;
    const list = logsMap.get(pid) ?? [];
    if (list.length < 5) {
      list.push({
        id: log.id as string,
        action: log.action as string,
        details: (log.details as Record<string, unknown>) ?? {},
        created_at: log.created_at as string,
      });
      logsMap.set(pid, list);
    }
  }

  const items: OwnerListingItem[] = propertyRows.map((row) => {
    const id = row.id as string;
    return {
      id,
      title: (row.title as string) || "Untitled Property",
      type: (row.type as string) || "house",
      category: (row.category as string | null) ?? null,
      transaction_type: (row.transaction_type as string) || "sale",
      price: Number(row.price ?? 0),
      address: (row.address as string) || "",
      locality: (row.locality as string | null) ?? null,
      city: (row.city as string) || "",
      state: (row.state as string | null) ?? null,
      status: row.status as PropertyStatus,
      media_urls: Array.isArray(row.media_urls)
        ? (row.media_urls as string[])
        : [],
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      archived_at: (row.archived_at as string | null) ?? null,
      enquiryCount: enquiryCountMap.get(id) ?? 0,
      activePromotion: getActivePromotion(promoMap.get(id)),
      recentActivity: logsMap.get(id) ?? [],
    };
  });

  return { success: true, data: items };
}

export async function archiveMyListing(
  propertyId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (!propertyId) {
    return { success: false, error: "Missing property ID." };
  }

  const adminClient = await createAdminClient();
  const { data: prop } = await adminClient
    .from("properties")
    .select("id, dealer_id, status")
    .eq("id", propertyId)
    .single();

  if (!prop) {
    return { success: false, error: "Property not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You do not own this property.",
    };
  }

  if (prop.status === "suspended") {
    return {
      success: false,
      error: "Forbidden: Suspended listings cannot be archived by sellers.",
    };
  }

  const nowIso = new Date().toISOString();
  const { error } = await adminClient
    .from("properties")
    .update({
      status: "archived",
      archived_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", propertyId);

  if (error) {
    return { success: false, error: "Failed to archive listing." };
  }

  // Note: Archiving NEVER deletes the property and NEVER resets listing_entitlements.
  await recordListingActivity(adminClient, propertyId, user.id, "archived", {
    previous_status: prop.status,
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/explore");

  return { success: true };
}

export async function markListingAsSold(
  propertyId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (!propertyId) {
    return { success: false, error: "Missing property ID." };
  }

  const adminClient = await createAdminClient();
  const { data: prop } = await adminClient
    .from("properties")
    .select("id, dealer_id, status")
    .eq("id", propertyId)
    .single();

  if (!prop) {
    return { success: false, error: "Property not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You do not own this property.",
    };
  }

  if (prop.status !== "published") {
    return {
      success: false,
      error: "Only published listings can be marked as sold.",
    };
  }

  const { error } = await adminClient
    .from("properties")
    .update({
      status: "sold",
      updated_at: new Date().toISOString(),
    })
    .eq("id", propertyId);

  if (error) {
    return { success: false, error: "Failed to mark listing as sold." };
  }

  await recordListingActivity(adminClient, propertyId, user.id, "marked_sold", {
    previous_status: prop.status,
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/explore");

  return { success: true };
}

export async function renewOrResubmitListing(
  propertyId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (!propertyId) {
    return { success: false, error: "Missing property ID." };
  }

  const adminClient = await createAdminClient();
  const { data: prop } = await adminClient
    .from("properties")
    .select("id, dealer_id, status")
    .eq("id", propertyId)
    .single();

  if (!prop) {
    return { success: false, error: "Property not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You do not own this property.",
    };
  }

  if (
    prop.status !== "archived" &&
    prop.status !== "rejected" &&
    prop.status !== "draft"
  ) {
    return {
      success: false,
      error: `Listings with status "${prop.status}" cannot be renewed or resubmitted.`,
    };
  }

  // Unified entitlement & concurrent allowance pre-check
  const entitlement = await evaluateListingEntitlement(user.id, {
    excludePropertyId: propertyId,
    existingPropertyStatus: prop.status,
  });

  if (!entitlement.canSubmitForReview) {
    return {
      success: false,
      error:
        entitlement.reason ||
        "You do not have an available listing allowance to renew or resubmit this property.",
    };
  }

  // Atomic RPC verification, entitlement claim (if applicable), and status transition
  const rpcRes = await submitPropertyWithEntitlementRpc(propertyId, user.id);
  if (!rpcRes.success) {
    return {
      success: false,
      error: rpcRes.error || "Failed to resubmit listing.",
    };
  }

  await recordListingActivity(adminClient, propertyId, user.id, "resubmitted", {
    previous_status: prop.status,
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/explore");

  return { success: true };
}

export async function deleteDraftListing(
  propertyId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (!propertyId) {
    return { success: false, error: "Missing property ID." };
  }

  const adminClient = await createAdminClient();
  const { data: prop } = await adminClient
    .from("properties")
    .select("id, dealer_id, status, media_urls, specs")
    .eq("id", propertyId)
    .single();

  if (!prop) {
    return { success: false, error: "Listing not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You do not own this listing.",
    };
  }

  if (prop.status !== "draft") {
    return {
      success: false,
      error:
        "Only draft listings can be permanently deleted. Use Archive for submitted or published listings.",
    };
  }

  // Clean up orphaned storage files in property-media and property-documents
  const mediaUrls = Array.isArray(prop.media_urls)
    ? (prop.media_urls as string[])
    : [];
  const mediaPaths = mediaUrls
    .map((u) => extractStoragePathFromMediaUrl(u, STORAGE_BUCKETS.MEDIA))
    .filter((p): p is string => Boolean(p && isOwnedStoragePath(p, user.id)));

  if (mediaPaths.length > 0) {
    await adminClient.storage.from(STORAGE_BUCKETS.MEDIA).remove(mediaPaths);
  }

  const specs = (prop.specs as Record<string, unknown>) || {};
  const docPathsRaw = Array.isArray(specs.document_paths)
    ? (specs.document_paths as string[])
    : [];
  const docPaths = docPathsRaw
    .map((d) => extractStoragePathFromMediaUrl(d, STORAGE_BUCKETS.DOCUMENTS))
    .filter((p): p is string => Boolean(p && isOwnedStoragePath(p, user.id)));

  if (docPaths.length > 0) {
    await adminClient.storage.from(STORAGE_BUCKETS.DOCUMENTS).remove(docPaths);
  }

  const { error } = await adminClient
    .from("properties")
    .delete()
    .eq("id", propertyId);

  if (error) {
    return { success: false, error: "Failed to delete draft listing." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/inventory");

  return { success: true };
}
