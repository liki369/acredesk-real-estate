"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 13: Seller Verification Submission & Property Reporting Actions.
 * Sellers can only submit verification requests with status = 'pending';
 * only superadmins can mark records as 'verified'.
 */

import { revalidatePath } from "next/cache";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { isOwnedStoragePath } from "@/lib/storage/validation";
import type { VerificationCheckType } from "@/types/marketplace";

const ALLOWED_CHECK_TYPES: VerificationCheckType[] = [
  "ownership_doc",
  "location_pin",
  "photo_authenticity",
  "rera_check",
  "physical_inspection",
];

const ALLOWED_REPORT_REASONS = [
  "fake_listing",
  "already_sold",
  "wrong_price",
  "spam",
  "offensive",
  "other",
] as const;

export type ReportReason = (typeof ALLOWED_REPORT_REASONS)[number];

export async function submitPropertyVerificationAction(input: {
  propertyId: string;
  checkType: VerificationCheckType;
  documentPaths?: string[];
  notes?: string;
}): Promise<{ success: boolean; recordId?: string; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (!ALLOWED_CHECK_TYPES.includes(input.checkType)) {
    return { success: false, error: "Invalid verification check type." };
  }

  const adminClient = await createAdminClient();
  const { data: prop } = await adminClient
    .from("properties")
    .select("id, dealer_id, status")
    .eq("id", input.propertyId)
    .maybeSingle();

  if (!prop) {
    return { success: false, error: "Property not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You can only submit verification for your own property.",
    };
  }

  const docPaths = (input.documentPaths ?? []).filter((p) =>
    isOwnedStoragePath(p, user.id)
  );

  // Always force status = 'pending' and clear reviewer_id/verified_at on seller submission
  const { data: existing } = await adminClient
    .from("property_verification_records")
    .select("id")
    .eq("property_id", input.propertyId)
    .eq("check_type", input.checkType)
    .maybeSingle();

  let recordId: string;
  if (existing) {
    const { error } = await adminClient
      .from("property_verification_records")
      .update({
        status: "pending",
        reviewer_id: null,
        verified_at: null,
        document_paths: docPaths,
        internal_notes: input.notes?.trim() || null,
      })
      .eq("id", existing.id);

    if (error) {
      return { success: false, error: "Failed to update verification submission." };
    }
    recordId = existing.id;
  } else {
    const { data: inserted, error } = await adminClient
      .from("property_verification_records")
      .insert({
        property_id: input.propertyId,
        check_type: input.checkType,
        status: "pending",
        reviewer_id: null,
        verified_at: null,
        document_paths: docPaths,
        internal_notes: input.notes?.trim() || null,
      })
      .select("id")
      .single();

    if (error || !inserted) {
      return { success: false, error: "Failed to submit verification request." };
    }
    recordId = inserted.id;
  }

  await adminClient.from("property_activity_logs").insert({
    property_id: input.propertyId,
    actor_id: user.id,
    action: "verification_submitted",
    details: { check_type: input.checkType, document_count: docPaths.length },
  });

  revalidatePath("/dashboard/inventory");
  revalidatePath("/admin/verifications");
  return { success: true, recordId };
}

export async function submitPropertyReportAction(input: {
  propertyId: string;
  reason: ReportReason;
  details?: string;
}): Promise<{ success: boolean; reportId?: string; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Please sign in to report a listing." };
  }

  if (!ALLOWED_REPORT_REASONS.includes(input.reason)) {
    return { success: false, error: "Invalid report reason." };
  }

  const adminClient = await createAdminClient();
  const { data: prop } = await adminClient
    .from("properties")
    .select("id")
    .eq("id", input.propertyId)
    .maybeSingle();

  if (!prop) {
    return { success: false, error: "Property not found." };
  }

  const { data: inserted, error } = await adminClient
    .from("property_reports")
    .insert({
      property_id: input.propertyId,
      reporter_id: user.id,
      reason: input.reason,
      details: input.details?.trim().slice(0, 1000) || null,
      status: "open",
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return { success: false, error: "Failed to submit property report." };
  }

  revalidatePath("/admin/reports");
  return { success: true, reportId: inserted.id };
}
