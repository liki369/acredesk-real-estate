"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 8: 9-Step Guided Property Listing Wizard Server Actions.
 * Enforces authentication, ownership (dealer_id = auth.uid()), sales-only scope,
 * magic-byte + dimension + quota storage validation, orphan cleanup, and
 * non-consuming draft entitlement checks.
 */

import { revalidatePath } from "next/cache";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { INDIAN_CITY_COORDINATES, parseGeoCoordinates } from "@/lib/utils";
import {
  STORAGE_BUCKETS,
  UPLOAD_QUOTAS,
  buildScopedStoragePath,
  checkUploadQuota,
  extractStoragePathFromMediaUrl,
  isOwnedStoragePath,
  validateStorageUpload,
  type StorageBucket,
} from "@/lib/storage/validation";
import {
  evaluateListingEntitlement,
  submitPropertyWithEntitlementRpc,
} from "@/app/actions/entitlements";
import {
  DraftListingSchema,
  SubmitListingSchema,
  WIZARD_DOCUMENTS_MAX_FILES,
  WIZARD_MEDIA_MAX_FILES,
  mapCategoryToDbType,
  type ListingCategory,
  type ListingEntitlementSummary,
  type ListingWizardPayload,
  type ListingWizardSpecs,
} from "@/lib/validations/listing-wizard";

export interface WizardActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  details?: unknown;
}

function resolvePointWkt(
  lat: number | null | undefined,
  lng: number | null | undefined,
  city: string
): { wkt: string; hasExactCoordinates: boolean } {
  if (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    return { wkt: `POINT(${lng} ${lat})`, hasExactCoordinates: true };
  }

  const normalizedCity = city.trim().toLowerCase();
  const cityCoords = INDIAN_CITY_COORDINATES[normalizedCity];
  if (cityCoords) {
    return {
      wkt: `POINT(${cityCoords.lng} ${cityCoords.lat})`,
      hasExactCoordinates: false,
    };
  }

  // Central India fallback for incomplete drafts
  return { wkt: "POINT(78.9629 20.5937)", hasExactCoordinates: false };
}

async function logPropertyActivity(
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
    // Best-effort audit logging
  }
}

export async function getListingEntitlementSummaryAction(
  excludePropertyId?: string | null
): Promise<WizardActionResult<ListingEntitlementSummary>> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const summary = await evaluateListingEntitlement(user.id, {
    excludePropertyId,
  });
  return { success: true, data: summary };
}

export async function getListingDraftAction(
  draftId: string
): Promise<
  WizardActionResult<{
    draft: ListingWizardPayload;
    status: string;
    entitlement: ListingEntitlementSummary;
  }>
> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const adminClient = await createAdminClient();
  const { data: prop, error } = await adminClient
    .from("properties")
    .select("*")
    .eq("id", draftId)
    .single();

  if (error || !prop) {
    return { success: false, error: "Draft listing not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You do not have permission to access this listing.",
    };
  }

  const specs = (prop.specs as ListingWizardSpecs) || {};
  const hasExactCoords = Boolean(specs.has_exact_coordinates);
  const parsedCoords = hasExactCoords
    ? parseGeoCoordinates(prop.lat_lng, prop.city)
    : { lat: null, lng: null };

  const category = (prop.category ||
    (prop.specs as Record<string, unknown>)?.sub_type ||
    prop.type ||
    "house") as ListingCategory;

  const entitlement = await evaluateListingEntitlement(user.id, {
    excludePropertyId: prop.id,
    existingPropertyStatus: prop.status,
  });

  return {
    success: true,
    data: {
      status: prop.status,
      entitlement,
      draft: {
        propertyId: prop.id,
        title: prop.title === "Untitled Draft Listing" ? "" : prop.title || "",
        category,
        transaction_type: "sale",
        description: specs.description || "",
        country: prop.country || "India",
        state: prop.state || "",
        city: prop.city === "Pending City" ? "" : prop.city || "",
        locality: prop.locality || "",
        address: prop.address === "Pending Address" ? "" : prop.address || "",
        lat: parsedCoords.lat,
        lng: parsedCoords.lng,
        price: Number(prop.price) > 0 ? Number(prop.price) : null,
        media_urls: Array.isArray(prop.media_urls) ? prop.media_urls : [],
        specs,
      },
    },
  };
}

export async function saveListingDraftAction(
  input: Partial<ListingWizardPayload>
): Promise<WizardActionResult<{ propertyId: string; updatedAt: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (input.transaction_type && input.transaction_type !== "sale") {
    return {
      success: false,
      error:
        "Rental listings are currently disabled. Only property sales (transaction_type = 'sale') are supported.",
    };
  }

  const parsed = DraftListingSchema.safeParse({
    ...input,
    title: input.title?.trim() || "Untitled Draft Listing",
    transaction_type: input.transaction_type ?? "sale",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid draft payload.",
      details: parsed.error.flatten(),
    };
  }

  const payload = parsed.data;
  const adminClient = await createAdminClient();
  const dbType = mapCategoryToDbType(payload.category);
  const safeCity = payload.city.trim() || "Pending City";
  const safeAddress = payload.address.trim() || "Pending Address";
  const { wkt, hasExactCoordinates } = resolvePointWkt(
    payload.lat,
    payload.lng,
    safeCity
  );

  const mergedSpecs: Record<string, unknown> = {
    ...(payload.specs || {}),
    sub_type: payload.category,
    description: payload.description,
    has_exact_coordinates: hasExactCoordinates,
  };

  if (payload.propertyId) {
    const { data: existing, error: fetchErr } = await adminClient
      .from("properties")
      .select("id, dealer_id, status, specs, media_urls")
      .eq("id", payload.propertyId)
      .single();

    if (fetchErr || !existing) {
      return { success: false, error: "Draft listing not found." };
    }

    if (existing.dealer_id !== user.id) {
      return {
        success: false,
        error: "Forbidden: You do not own this listing.",
      };
    }

    if (existing.status === "suspended" || existing.status === "sold") {
      return {
        success: false,
        error: `Forbidden: Listings with status "${existing.status}" cannot be edited or reverted to draft.`,
      };
    }

    const existingSpecs = (existing.specs as Record<string, unknown>) || {};
    const nextSpecs = {
      ...existingSpecs,
      ...mergedSpecs,
    };

    const nextStatus =
      existing.status === "published" || existing.status === "pending_review"
        ? existing.status
        : "draft";

    const { data: updated, error: updateErr } = await adminClient
      .from("properties")
      .update({
        title: payload.title,
        type: dbType,
        category: payload.category,
        transaction_type: "sale",
        price: payload.price ?? 0,
        address: safeAddress,
        locality: payload.locality || null,
        city: safeCity,
        state: payload.state || null,
        country: payload.country || "India",
        lat_lng: wkt,
        media_urls:
          payload.media_urls.length > 0
            ? payload.media_urls
            : existing.media_urls || [],
        specs: nextSpecs,
        status: nextStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payload.propertyId)
      .select("id, updated_at")
      .single();

    if (updateErr || !updated) {
      return { success: false, error: "Failed to save draft changes." };
    }

    await logPropertyActivity(adminClient, updated.id, user.id, "draft_saved", {
      category: payload.category,
    });

    revalidatePath("/dashboard/inventory");
    return {
      success: true,
      data: { propertyId: updated.id, updatedAt: updated.updated_at },
    };
  }

  // Create new draft — NEVER consumes listing_entitlements
  const { data: created, error: insertErr } = await adminClient
    .from("properties")
    .insert({
      title: payload.title,
      type: dbType,
      category: payload.category,
      transaction_type: "sale",
      price: payload.price ?? 0,
      address: safeAddress,
      locality: payload.locality || null,
      city: safeCity,
      state: payload.state || null,
      country: payload.country || "India",
      lat_lng: wkt,
      media_urls: payload.media_urls,
      specs: mergedSpecs,
      status: "draft",
      dealer_id: user.id,
    })
    .select("id, updated_at")
    .single();

  if (insertErr || !created) {
    return { success: false, error: "Failed to create draft listing." };
  }

  await logPropertyActivity(adminClient, created.id, user.id, "draft_created", {
    category: payload.category,
  });

  revalidatePath("/dashboard/inventory");
  return {
    success: true,
    data: { propertyId: created.id, updatedAt: created.updated_at },
  };
}

export async function uploadPropertyFileAction(
  formData: FormData
): Promise<
  WizardActionResult<{
    bucket: StorageBucket;
    path: string;
    url: string;
    fileName: string;
  }>
> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const propertyId = formData.get("propertyId")?.toString() ?? "";
  const bucketRaw = formData.get("bucket")?.toString() ?? "";
  const file = formData.get("file");

  if (
    bucketRaw !== STORAGE_BUCKETS.MEDIA &&
    bucketRaw !== STORAGE_BUCKETS.DOCUMENTS
  ) {
    return { success: false, error: "Invalid storage bucket." };
  }
  const bucket: StorageBucket = bucketRaw;

  if (!propertyId) {
    return {
      success: false,
      error: "Please save your draft first before uploading files.",
    };
  }

  if (!(file instanceof File)) {
    return { success: false, error: "No file provided for upload." };
  }

  const adminClient = await createAdminClient();
  const { data: prop, error: propErr } = await adminClient
    .from("properties")
    .select("id, dealer_id, media_urls, specs")
    .eq("id", propertyId)
    .single();

  if (propErr || !prop) {
    return { success: false, error: "Listing not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You cannot upload files to another user's listing.",
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  const validation = validateStorageUpload({
    bucket,
    bytes,
    declaredMimeType: file.type || undefined,
    fileName: file.name || undefined,
  });

  if (!validation.valid || !validation.detectedMimeType) {
    return {
      success: false,
      error: validation.error || "File failed server-side validation.",
    };
  }

  const existingMedia: string[] = Array.isArray(prop.media_urls)
    ? prop.media_urls
    : [];
  const existingSpecs = (prop.specs as ListingWizardSpecs) || {};
  const existingDocs: string[] = Array.isArray(existingSpecs.document_paths)
    ? existingSpecs.document_paths
    : [];

  const currentPropertyFileCount =
    bucket === STORAGE_BUCKETS.MEDIA
      ? existingMedia.length
      : existingDocs.length;

  // Enforce wizard per-property limits (15 images / 5 docs)
  const wizardLimit =
    bucket === STORAGE_BUCKETS.MEDIA
      ? WIZARD_MEDIA_MAX_FILES
      : WIZARD_DOCUMENTS_MAX_FILES;
  if (currentPropertyFileCount >= wizardLimit) {
    return {
      success: false,
      error: `Maximum ${wizardLimit} ${
        bucket === STORAGE_BUCKETS.MEDIA ? "images" : "supporting documents"
      } allowed per property.`,
    };
  }

  // Enforce global storage quota check (including existing user storage bytes when list() is available)
  const { data: userProps } = await adminClient
    .from("properties")
    .select("id, media_urls, specs")
    .eq("dealer_id", user.id);

  let currentUserFileCount = 0;
  let currentUserStorageBytes = 0;
  for (const up of userProps ?? []) {
    const m = Array.isArray(up.media_urls) ? up.media_urls.length : 0;
    const d = Array.isArray((up.specs as ListingWizardSpecs)?.document_paths)
      ? ((up.specs as ListingWizardSpecs).document_paths?.length ?? 0)
      : 0;
    currentUserFileCount += m + d;

    const upId = (up as { id?: string }).id;
    if (upId && typeof adminClient.storage?.from === "function") {
      for (const b of [STORAGE_BUCKETS.MEDIA, STORAGE_BUCKETS.DOCUMENTS]) {
        const bucketApi = adminClient.storage.from(b) as {
          list?: (path: string) => Promise<{
            data?: Array<{ metadata?: { size?: number } | null }> | null;
          }>;
        };
        if (typeof bucketApi?.list === "function") {
          try {
            const { data: listed } = await bucketApi.list(`${user.id}/${upId}`);
            for (const item of listed ?? []) {
              const size = Number(item?.metadata?.size ?? 0);
              if (Number.isFinite(size) && size > 0) {
                currentUserStorageBytes += size;
              }
            }
          } catch {
            // Non-blocking fallback if storage list fails
          }
        }
      }
    }
  }

  const quota = checkUploadQuota({
    bucket,
    currentPropertyFileCount,
    currentUserFileCount: Math.min(
      currentUserFileCount,
      UPLOAD_QUOTAS.maxTotalUploadsPerUser
    ),
    currentUserStorageBytes,
    incomingBytes: bytes.length,
  });

  if (!quota.allowed) {
    return {
      success: false,
      error: quota.reason || "Upload quota exceeded.",
    };
  }

  const storagePath = buildScopedStoragePath({
    userId: user.id,
    propertyId,
    detectedMimeType: validation.detectedMimeType,
  });

  const { error: uploadError } = await adminClient.storage
    .from(bucket)
    .upload(storagePath, bytes, {
      contentType: validation.detectedMimeType,
      upsert: false,
    });

  if (uploadError) {
    return {
      success: false,
      error: `Storage upload failed: ${uploadError.message}`,
    };
  }

  let resolvedUrl = storagePath;
  if (bucket === STORAGE_BUCKETS.MEDIA) {
    const { data: pubData } = adminClient.storage
      .from(bucket)
      .getPublicUrl(storagePath);
    resolvedUrl = pubData.publicUrl;

    await adminClient
      .from("properties")
      .update({
        media_urls: [...existingMedia, resolvedUrl],
        updated_at: new Date().toISOString(),
      })
      .eq("id", propertyId);
  } else {
    const { data: signedData } = await adminClient.storage
      .from(bucket)
      .createSignedUrl(storagePath, 3600);
    resolvedUrl = signedData?.signedUrl ?? storagePath;

    await adminClient
      .from("properties")
      .update({
        specs: {
          ...existingSpecs,
          document_paths: [...existingDocs, storagePath],
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", propertyId);
  }

  return {
    success: true,
    data: {
      bucket,
      path: storagePath,
      url: resolvedUrl,
      fileName: file.name,
    },
  };
}

export async function removePropertyFileAction(input: {
  propertyId: string;
  bucket: StorageBucket;
  filePathOrUrl: string;
}): Promise<WizardActionResult<{ removedPath: string | null }>> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const { propertyId, bucket, filePathOrUrl } = input;
  const adminClient = await createAdminClient();

  const { data: prop, error: propErr } = await adminClient
    .from("properties")
    .select("id, dealer_id, media_urls, specs")
    .eq("id", propertyId)
    .single();

  if (propErr || !prop) {
    return { success: false, error: "Listing not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You cannot remove files from another user's listing.",
    };
  }

  const storagePath = extractStoragePathFromMediaUrl(filePathOrUrl, bucket);

  if (storagePath && isOwnedStoragePath(storagePath, user.id)) {
    await adminClient.storage.from(bucket).remove([storagePath]);
  }

  if (bucket === STORAGE_BUCKETS.MEDIA) {
    const currentMedia: string[] = Array.isArray(prop.media_urls)
      ? prop.media_urls
      : [];
    const nextMedia = currentMedia.filter((m) => m !== filePathOrUrl);
    await adminClient
      .from("properties")
      .update({ media_urls: nextMedia, updated_at: new Date().toISOString() })
      .eq("id", propertyId);
  } else {
    const specs = (prop.specs as ListingWizardSpecs) || {};
    const currentDocs: string[] = Array.isArray(specs.document_paths)
      ? specs.document_paths
      : [];
    const nextDocs = currentDocs.filter(
      (d) => d !== filePathOrUrl && d !== storagePath
    );
    await adminClient
      .from("properties")
      .update({
        specs: { ...specs, document_paths: nextDocs },
        updated_at: new Date().toISOString(),
      })
      .eq("id", propertyId);
  }

  return {
    success: true,
    data: { removedPath: storagePath },
  };
}

export async function reorderPropertyMediaAction(input: {
  propertyId: string;
  mediaUrls: string[];
}): Promise<WizardActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const adminClient = await createAdminClient();
  const { data: prop, error: propErr } = await adminClient
    .from("properties")
    .select("id, dealer_id, media_urls")
    .eq("id", input.propertyId)
    .single();

  if (propErr || !prop) {
    return { success: false, error: "Listing not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You cannot reorder media on another user's listing.",
    };
  }

  const existingMedia = new Set<string>(
    Array.isArray(prop.media_urls) ? (prop.media_urls as string[]) : []
  );
  const sanitizedOrder = input.mediaUrls
    .filter((url) => existingMedia.has(url))
    .slice(0, WIZARD_MEDIA_MAX_FILES);

  if (sanitizedOrder.length !== input.mediaUrls.length) {
    return {
      success: false,
      error: "Invalid media list: only existing uploaded images can be reordered.",
    };
  }

  const { error } = await adminClient
    .from("properties")
    .update({
      media_urls: sanitizedOrder,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.propertyId);

  if (error) {
    return { success: false, error: "Failed to update media order." };
  }

  return { success: true };
}

export async function submitListingForReviewAction(
  input: ListingWizardPayload
): Promise<WizardActionResult<{ propertyId: string; status: "pending_review" }>> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (input.transaction_type !== "sale") {
    return {
      success: false,
      error:
        "Rental listings are currently disabled. Only property sales (transaction_type = 'sale') are supported.",
    };
  }

  const parsed = SubmitListingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Please complete all required fields.",
      details: parsed.error.flatten(),
    };
  }

  const payload = parsed.data;
  const adminClient = await createAdminClient();

  let existingStatus: string | null = null;
  if (payload.propertyId) {
    const { data: existing, error: fetchErr } = await adminClient
      .from("properties")
      .select("id, dealer_id, status")
      .eq("id", payload.propertyId)
      .single();

    if (fetchErr || !existing) {
      return { success: false, error: "Listing not found." };
    }

    if (existing.dealer_id !== user.id) {
      return {
        success: false,
        error: "Forbidden: You do not own this listing.",
      };
    }

    if (existing.status === "sold" || existing.status === "suspended") {
      return {
        success: false,
        error: `Listings with status "${existing.status}" cannot be submitted for review.`,
      };
    }
    existingStatus = existing.status ?? null;
  }

  // Server-side entitlement & concurrent allowance pre-check (non-consuming)
  const entitlement = await evaluateListingEntitlement(user.id, {
    excludePropertyId: payload.propertyId,
    existingPropertyStatus: existingStatus,
  });

  if (!entitlement.canSubmitForReview) {
    return {
      success: false,
      error:
        entitlement.reason ||
        "You do not have an available listing allowance to submit this property.",
    };
  }

  const dbType = mapCategoryToDbType(payload.category);
  const { wkt, hasExactCoordinates } = resolvePointWkt(
    payload.lat,
    payload.lng,
    payload.city
  );

  const mergedSpecs: Record<string, unknown> = {
    ...(payload.specs || {}),
    sub_type: payload.category,
    description: payload.description,
    has_exact_coordinates: hasExactCoordinates,
  };

  let finalPropertyId = payload.propertyId ?? null;

  if (finalPropertyId) {
    const { error: updateErr } = await adminClient
      .from("properties")
      .update({
        title: payload.title,
        type: dbType,
        category: payload.category,
        transaction_type: "sale",
        price: payload.price,
        address: payload.address,
        locality: payload.locality,
        city: payload.city,
        state: payload.state,
        country: payload.country || "India",
        lat_lng: wkt,
        media_urls: payload.media_urls,
        specs: mergedSpecs,
        updated_at: new Date().toISOString(),
      })
      .eq("id", finalPropertyId);

    if (updateErr) {
      return { success: false, error: "Failed to save listing details before submission." };
    }
  } else {
    const { data: created, error: insertErr } = await adminClient
      .from("properties")
      .insert({
        title: payload.title,
        type: dbType,
        category: payload.category,
        transaction_type: "sale",
        price: payload.price,
        address: payload.address,
        locality: payload.locality,
        city: payload.city,
        state: payload.state,
        country: payload.country || "India",
        lat_lng: wkt,
        media_urls: payload.media_urls,
        specs: mergedSpecs,
        status: "draft",
        dealer_id: user.id,
      })
      .select("id")
      .single();

    if (insertErr || !created) {
      return { success: false, error: "Failed to save listing before submission." };
    }

    finalPropertyId = created.id;
  }

  // Atomically verify & consume entitlement + transition status -> pending_review
  const rpcRes = await submitPropertyWithEntitlementRpc(finalPropertyId!, user.id);
  if (!rpcRes.success) {
    return {
      success: false,
      error: rpcRes.error || "Unable to submit listing under your current entitlement.",
    };
  }

  if (finalPropertyId) {
    await logPropertyActivity(
      adminClient,
      finalPropertyId,
      user.id,
      "submitted_for_review",
      {
        category: payload.category,
        price: payload.price,
      }
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/explore");

  return {
    success: true,
    data: {
      propertyId: finalPropertyId!,
      status: "pending_review",
    },
  };
}
