"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 13: Superadmin-Only Trust, Moderation & Configuration Server Actions.
 * Every action enforces `role === 'superadmin'` server-side and writes to
 * `public.admin_audit_logs`.
 */

import { revalidatePath } from "next/cache";
import { createClient, createAdminClient } from "@/lib/supabase/server";

type AdminAuthResult =
  | { ok: true; adminId: string; adminClient: Awaited<ReturnType<typeof createAdminClient>> }
  | { ok: false; error: string };

async function requireSuperadmin(): Promise<AdminAuthResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "Unauthorized: Authentication required." };
  }

  const adminClient = await createAdminClient();
  const { data: userRow } = await adminClient
    .from("users")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!userRow || userRow.role !== "superadmin") {
    return { ok: false, error: "Forbidden: Superadmin access required." };
  }

  return { ok: true, adminId: user.id, adminClient };
}

async function writeAuditLog(
  adminClient: Awaited<ReturnType<typeof createAdminClient>>,
  adminId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {}
) {
  await adminClient.from("admin_audit_logs").insert({
    admin_id: adminId,
    action,
    target_type: targetType,
    target_id: targetId,
    details,
  });
}

async function notifySeller(
  adminClient: Awaited<ReturnType<typeof createAdminClient>>,
  userId: string,
  type: string,
  title: string,
  body: string,
  linkUrl: string
) {
  await adminClient.from("notifications").insert({
    user_id: userId,
    type,
    title,
    body,
    link_url: linkUrl,
  });
}

export async function approveListingAction(
  propertyId: string,
  notes?: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const { data: prop } = await auth.adminClient
    .from("properties")
    .select("id, dealer_id, title, status")
    .eq("id", propertyId)
    .maybeSingle();

  if (!prop) return { success: false, error: "Property not found." };

  const { error } = await auth.adminClient
    .from("properties")
    .update({ status: "published", updated_at: new Date().toISOString() })
    .eq("id", propertyId);

  if (error) return { success: false, error: "Failed to approve listing." };

  await Promise.all([
    auth.adminClient.from("property_activity_logs").insert({
      property_id: propertyId,
      actor_id: auth.adminId,
      action: "moderation_approved",
      details: { previous_status: prop.status, notes: notes ?? null },
    }),
    writeAuditLog(auth.adminClient, auth.adminId, "approve_listing", "property", propertyId, {
      previous_status: prop.status,
      notes: notes ?? null,
    }),
    notifySeller(
      auth.adminClient,
      prop.dealer_id,
      "moderation",
      "Listing Approved",
      `Your listing "${prop.title}" has been approved and is now live on AcreDesk.`,
      `/properties/${propertyId}`
    ),
  ]);

  revalidatePath("/admin/moderation");
  revalidatePath("/admin/inventory");
  revalidatePath("/explore");
  revalidatePath("/");
  return { success: true };
}

export async function rejectListingAction(
  propertyId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const trimmed = reason.trim();
  if (trimmed.length < 5) {
    return { success: false, error: "Please provide a rejection reason (min 5 characters)." };
  }

  const { data: prop } = await auth.adminClient
    .from("properties")
    .select("id, dealer_id, title, status")
    .eq("id", propertyId)
    .maybeSingle();

  if (!prop) return { success: false, error: "Property not found." };

  const { error } = await auth.adminClient
    .from("properties")
    .update({ status: "rejected", updated_at: new Date().toISOString() })
    .eq("id", propertyId);

  if (error) return { success: false, error: "Failed to reject listing." };

  await Promise.all([
    auth.adminClient.from("property_activity_logs").insert({
      property_id: propertyId,
      actor_id: auth.adminId,
      action: "moderation_rejected",
      details: { previous_status: prop.status, reason: trimmed },
    }),
    writeAuditLog(auth.adminClient, auth.adminId, "reject_listing", "property", propertyId, {
      previous_status: prop.status,
      reason: trimmed,
    }),
    notifySeller(
      auth.adminClient,
      prop.dealer_id,
      "moderation",
      "Listing Rejected",
      `Your listing "${prop.title}" was not approved: ${trimmed}`,
      "/dashboard/inventory"
    ),
  ]);

  revalidatePath("/admin/moderation");
  revalidatePath("/admin/inventory");
  return { success: true };
}

export async function requestListingCorrectionsAction(
  propertyId: string,
  notes: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const trimmed = notes.trim();
  if (trimmed.length < 5) {
    return { success: false, error: "Please provide correction notes (min 5 characters)." };
  }

  const { data: prop } = await auth.adminClient
    .from("properties")
    .select("id, dealer_id, title, status")
    .eq("id", propertyId)
    .maybeSingle();

  if (!prop) return { success: false, error: "Property not found." };

  const { error } = await auth.adminClient
    .from("properties")
    .update({ status: "rejected", updated_at: new Date().toISOString() })
    .eq("id", propertyId);

  if (error) return { success: false, error: "Failed to request corrections." };

  await Promise.all([
    auth.adminClient.from("property_activity_logs").insert({
      property_id: propertyId,
      actor_id: auth.adminId,
      action: "moderation_corrections_requested",
      details: { previous_status: prop.status, notes: trimmed },
    }),
    writeAuditLog(
      auth.adminClient,
      auth.adminId,
      "request_listing_corrections",
      "property",
      propertyId,
      { previous_status: prop.status, notes: trimmed }
    ),
    notifySeller(
      auth.adminClient,
      prop.dealer_id,
      "moderation",
      "Corrections Requested",
      `Please update "${prop.title}" before resubmitting: ${trimmed}`,
      `/dashboard/listings/new?draftId=${propertyId}`
    ),
  ]);

  revalidatePath("/admin/moderation");
  revalidatePath("/admin/inventory");
  return { success: true };
}

export async function suspendListingAction(
  propertyId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const trimmed = reason.trim();
  if (trimmed.length < 5) {
    return { success: false, error: "Please provide a suspension reason (min 5 characters)." };
  }

  const { data: prop } = await auth.adminClient
    .from("properties")
    .select("id, dealer_id, title, status")
    .eq("id", propertyId)
    .maybeSingle();

  if (!prop) return { success: false, error: "Property not found." };

  const { error } = await auth.adminClient
    .from("properties")
    .update({ status: "suspended", updated_at: new Date().toISOString() })
    .eq("id", propertyId);

  if (error) return { success: false, error: "Failed to suspend listing." };

  await Promise.all([
    auth.adminClient.from("property_activity_logs").insert({
      property_id: propertyId,
      actor_id: auth.adminId,
      action: "moderation_suspended",
      details: { previous_status: prop.status, reason: trimmed },
    }),
    writeAuditLog(auth.adminClient, auth.adminId, "suspend_listing", "property", propertyId, {
      previous_status: prop.status,
      reason: trimmed,
    }),
    notifySeller(
      auth.adminClient,
      prop.dealer_id,
      "moderation",
      "Listing Suspended",
      `Your listing "${prop.title}" has been suspended: ${trimmed}`,
      "/dashboard/inventory"
    ),
  ]);

  revalidatePath("/admin/moderation");
  revalidatePath("/admin/inventory");
  revalidatePath("/explore");
  return { success: true };
}

export async function reviewVerificationRecordAction(
  recordId: string,
  decision: "verified" | "rejected" | "needs_info",
  publicSummary: string,
  internalNotes?: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const { data: record } = await auth.adminClient
    .from("property_verification_records")
    .select("id, property_id, check_type, status")
    .eq("id", recordId)
    .maybeSingle();

  if (!record) return { success: false, error: "Verification record not found." };

  const { error } = await auth.adminClient
    .from("property_verification_records")
    .update({
      status: decision,
      reviewer_id: auth.adminId,
      public_summary: publicSummary.trim() || null,
      internal_notes: internalNotes?.trim() || null,
      verified_at: decision === "verified" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", recordId);

  if (error) return { success: false, error: "Failed to update verification record." };

  await writeAuditLog(
    auth.adminClient,
    auth.adminId,
    "review_verification",
    "property_verification_record",
    recordId,
    {
      property_id: record.property_id,
      check_type: record.check_type,
      decision,
      public_summary: publicSummary.trim(),
    }
  );

  revalidatePath("/admin/verifications");
  revalidatePath(`/properties/${record.property_id}`);
  return { success: true };
}

export async function resolvePropertyReportAction(
  reportId: string,
  status: "under_review" | "resolved" | "dismissed",
  resolutionNotes: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const { data: report } = await auth.adminClient
    .from("property_reports")
    .select("id, property_id, status")
    .eq("id", reportId)
    .maybeSingle();

  if (!report) return { success: false, error: "Report not found." };

  const { error } = await auth.adminClient
    .from("property_reports")
    .update({
      status,
      reviewer_id: auth.adminId,
      resolution_notes: resolutionNotes.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", reportId);

  if (error) return { success: false, error: "Failed to update report status." };

  await writeAuditLog(
    auth.adminClient,
    auth.adminId,
    "resolve_property_report",
    "property_report",
    reportId,
    { property_id: report.property_id, status, resolution_notes: resolutionNotes.trim() }
  );

  revalidatePath("/admin/reports");
  return { success: true };
}

export async function adminUpdatePlanAction(
  planId: string,
  updates: {
    name?: string;
    description?: string;
    price_inr?: number;
    active_listing_limit?: number;
    featured_credits?: number;
    is_active?: boolean;
  }
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  if (
    (updates.price_inr !== undefined && (!Number.isFinite(updates.price_inr) || updates.price_inr < 0)) ||
    (updates.active_listing_limit !== undefined &&
      (!Number.isFinite(updates.active_listing_limit) || updates.active_listing_limit < 0)) ||
    (updates.featured_credits !== undefined &&
      (!Number.isFinite(updates.featured_credits) || updates.featured_credits < 0))
  ) {
    return { success: false, error: "Invalid numeric plan values." };
  }

  const { error } = await auth.adminClient
    .from("subscription_plans")
    .update(updates)
    .eq("id", planId);

  if (error) return { success: false, error: "Failed to update subscription plan." };

  await writeAuditLog(
    auth.adminClient,
    auth.adminId,
    "update_subscription_plan",
    "subscription_plan",
    planId,
    updates as Record<string, unknown>
  );

  revalidatePath("/admin/plans");
  revalidatePath("/pricing");
  revalidatePath("/dashboard/subscription");
  return { success: true };
}

export async function adminUpdatePromotionProductAction(
  productId: string,
  updates: {
    name?: string;
    description?: string;
    price_inr?: number;
    duration_days?: number;
    is_active?: boolean;
  }
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  if (
    (updates.price_inr !== undefined && (!Number.isFinite(updates.price_inr) || updates.price_inr < 0)) ||
    (updates.duration_days !== undefined &&
      (!Number.isFinite(updates.duration_days) || updates.duration_days <= 0))
  ) {
    return { success: false, error: "Invalid numeric promotion product values." };
  }

  const { error } = await auth.adminClient
    .from("promotion_products")
    .update(updates)
    .eq("id", productId);

  if (error) return { success: false, error: "Failed to update promotion product." };

  await writeAuditLog(
    auth.adminClient,
    auth.adminId,
    "update_promotion_product",
    "promotion_product",
    productId,
    updates as Record<string, unknown>
  );

  revalidatePath("/admin/plans");
  revalidatePath("/dashboard/subscription");
  return { success: true };
}

export async function adminReviewRefundAction(
  paymentId: string,
  decision: "approved" | "rejected" | "processed",
  notes?: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const { data: payment } = await auth.adminClient
    .from("payments")
    .select("id, user_id, status, refund_status, payment_purpose, subscription_id")
    .eq("id", paymentId)
    .maybeSingle();

  if (!payment) return { success: false, error: "Payment record not found." };

  const updatePayload: Record<string, unknown> = {
    refund_status: decision,
    refund_reviewed_by: auth.adminId,
    refund_reviewed_at: new Date().toISOString(),
  };

  if (decision === "processed") {
    updatePayload.status = "refunded";
  }

  const { error } = await auth.adminClient
    .from("payments")
    .update(updatePayload)
    .eq("id", paymentId);

  if (error) return { success: false, error: "Failed to review refund request." };

  if (decision === "processed") {
    if (payment.payment_purpose === "promotion") {
      await auth.adminClient
        .from("property_promotions")
        .update({ status: "cancelled" })
        .eq("payment_id", paymentId);
    } else if (
      payment.payment_purpose === "subscription" &&
      payment.subscription_id
    ) {
      await auth.adminClient
        .from("user_subscriptions")
        .update({
          status: "cancelled",
          cancelled_at: new Date().toISOString(),
        })
        .eq("id", payment.subscription_id);
    }
  }

  await writeAuditLog(
    auth.adminClient,
    auth.adminId,
    "review_refund",
    "payment",
    paymentId,
    { decision, notes: notes ?? null }
  );

  revalidatePath("/admin/payments");
  revalidatePath("/dashboard/payments");
  return { success: true };
}

export async function adminPublishLegalDocAction(input: {
  id?: string;
  slug: string;
  title: string;
  version: string;
  content_md: string;
  is_published: boolean;
}): Promise<{ success: boolean; docId?: string; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const payload = {
    slug: input.slug.trim(),
    title: input.title.trim(),
    version: input.version.trim(),
    content_md: input.content_md,
    is_published: input.is_published,
    published_at: input.is_published ? new Date().toISOString() : null,
  };

  let docId = input.id;
  if (docId) {
    const { error } = await auth.adminClient
      .from("legal_documents")
      .update(payload)
      .eq("id", docId);
    if (error) return { success: false, error: "Failed to update legal document." };
  } else {
    const { data: upserted, error } = await auth.adminClient
      .from("legal_documents")
      .upsert(payload, { onConflict: "slug" })
      .select("id")
      .single();
    if (error || !upserted) {
      return { success: false, error: "Failed to save legal document." };
    }
    docId = upserted.id;
  }

  await writeAuditLog(
    auth.adminClient,
    auth.adminId,
    "publish_legal_document",
    "legal_document",
    docId ?? null,
    { slug: payload.slug, version: payload.version, is_published: payload.is_published }
  );

  revalidatePath("/admin/legal");
  return { success: true, docId };
}

export async function adminResolveSupportAction(
  requestId: string,
  status: "in_progress" | "resolved" | "closed",
  adminNotes?: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireSuperadmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const { error } = await auth.adminClient
    .from("support_requests")
    .update({
      status,
      assigned_admin_id: auth.adminId,
      admin_notes: adminNotes?.trim() || null,
      resolved_at: status === "resolved" || status === "closed" ? new Date().toISOString() : null,
    })
    .eq("id", requestId);

  if (error) return { success: false, error: "Failed to update support request." };

  await writeAuditLog(
    auth.adminClient,
    auth.adminId,
    "resolve_support_request",
    "support_request",
    requestId,
    { status, admin_notes: adminNotes ?? null }
  );

  revalidatePath("/admin/support");
  return { success: true };
}
