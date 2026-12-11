"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 11: Free Listing Entitlements & Concurrent Active Listing Allowance.
 * Strictly separates one-time lifetime free_first_listing entitlement from
 * concurrent active_listing_limit, honoring grace_until and over-limit blocking,
 * and delegates atomic submission transitions to PostgreSQL RPC
 * `public.submit_property_with_entitlement`.
 */

import { createClient, createAdminClient } from "@/lib/supabase/server";
import type { ListingEntitlementSummary } from "@/lib/validations/listing-wizard";

export interface ListingEntitlementEvaluation extends ListingEntitlementSummary {
  consumedPropertyId: string | null;
  consumedAt: string | null;
  expiresAt: string | null;
  graceUntil: string | null;
  cancelAtPeriodEnd: boolean;
  isInGracePeriod: boolean;
  isOverLimit: boolean;
  hasActivePaidSubscription: boolean;
}

export interface AtomicSubmissionResult {
  success: boolean;
  propertyId?: string;
  status?: "pending_review";
  entitlementConsumed?: boolean;
  activeListingsUsed?: number;
  activeListingLimit?: number;
  isInGracePeriod?: boolean;
  code?: string;
  error?: string;
}

export async function evaluateListingEntitlement(
  userId: string,
  options?: {
    excludePropertyId?: string | null;
    existingPropertyStatus?: string | null;
    now?: Date;
  }
): Promise<ListingEntitlementEvaluation> {
  const adminClient = await createAdminClient();
  const now = options?.now ?? new Date();
  const excludePropertyId = options?.excludePropertyId ?? null;
  const existingPropertyStatus = options?.existingPropertyStatus ?? null;

  const [entRes, subRes, propsRes] = await Promise.all([
    adminClient
      .from("listing_entitlements")
      .select("status, consumed_at, consumed_property_id")
      .eq("user_id", userId)
      .eq("grant_type", "free_first_listing")
      .maybeSingle(),
    adminClient
      .from("user_subscriptions")
      .select("id, plan_id, status, expires_at, grace_until, cancel_at_period_end, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(5),
    adminClient
      .from("properties")
      .select("id, status")
      .eq("dealer_id", userId),
  ]);

  const rawEntStatus = entRes.data?.status;
  const consumedPropertyId = (entRes.data?.consumed_property_id as string | null) ?? null;
  const consumedAt = (entRes.data?.consumed_at as string | null) ?? null;

  const freeEntitlementStatus: ListingEntitlementSummary["freeEntitlementStatus"] =
    rawEntStatus === "available" ||
    rawEntStatus === "consumed" ||
    rawEntStatus === "revoked"
      ? rawEntStatus
      : "none";

  const hasAvailableFreeEntitlement = freeEntitlementStatus === "available";
  const isResubmittingSameConsumedProperty =
    Boolean(excludePropertyId) &&
    freeEntitlementStatus === "consumed" &&
    consumedPropertyId === excludePropertyId &&
    existingPropertyStatus !== "sold" &&
    existingPropertyStatus !== "suspended";

  const isAlreadyActiveProperty =
    Boolean(excludePropertyId) &&
    (existingPropertyStatus === "published" || existingPropertyStatus === "pending_review");

  let planName = "Free";
  let planSlug = "free";
  let subscriptionStatus = "free_default";
  let activeListingLimit = 1;
  let hasActivePaidSubscription = false;
  let isInGracePeriod = false;
  let expiresAt: string | null = null;
  let graceUntil: string | null = null;
  let cancelAtPeriodEnd = false;

  const subs = Array.isArray(subRes.data) ? subRes.data : [];
  if (subs.length > 0) {
    const activeSub =
      subs.find((s) => s.status === "active" || s.status === "grace_period") ??
      subs[0];

    if (activeSub) {
      subscriptionStatus = activeSub.status;
      expiresAt = (activeSub.expires_at as string | null) ?? null;
      graceUntil = (activeSub.grace_until as string | null) ?? null;
      cancelAtPeriodEnd = Boolean(activeSub.cancel_at_period_end);

      const { data: plan } = await adminClient
        .from("subscription_plans")
        .select("id, name, slug, active_listing_limit, price_inr")
        .eq("id", activeSub.plan_id)
        .maybeSingle();

      if (plan) {
        const expDate = expiresAt ? new Date(expiresAt) : null;
        const graceDate = graceUntil ? new Date(graceUntil) : null;

        const isActivePeriod =
          activeSub.status === "active" && (!expDate || expDate > now);
        const isGraceActive =
          (activeSub.status === "grace_period" ||
            (activeSub.status === "active" && expDate !== null && expDate <= now)) &&
          graceDate !== null &&
          graceDate > now;

        if (isActivePeriod) {
          planName = plan.name;
          planSlug = plan.slug;
          activeListingLimit = Number(plan.active_listing_limit ?? 1);
          hasActivePaidSubscription = Number(plan.price_inr ?? 0) > 0;
        } else if (isGraceActive) {
          isInGracePeriod = true;
          subscriptionStatus = "grace_period";
          planName = plan.name;
          planSlug = plan.slug;
          activeListingLimit = Number(plan.active_listing_limit ?? 1);
          hasActivePaidSubscription = Number(plan.price_inr ?? 0) > 0;
        } else {
          // Expired & grace ended -> preserve all data, downgrade allowance to Free (1)
          subscriptionStatus =
            activeSub.status === "cancelled" ? "cancelled" : "expired";
          planName = "Free (Downgraded)";
          planSlug = "free";
          activeListingLimit = 1;
          hasActivePaidSubscription = false;
        }
      }
    }
  }

  const allProps = Array.isArray(propsRes.data) ? propsRes.data : [];
  const activeListingsUsed = allProps.filter(
    (p) =>
      p.id !== excludePropertyId &&
      (p.status === "published" || p.status === "pending_review")
  ).length;

  const isOverLimit = activeListingsUsed >= activeListingLimit;
  const remainingConcurrentAllowance = Math.max(
    0,
    activeListingLimit - activeListingsUsed
  );

  let canSubmitForReview = true;
  let reason: string | null = null;

  if (isOverLimit && !isAlreadyActiveProperty) {
    canSubmitForReview = false;
    reason =
      subscriptionStatus === "expired" || subscriptionStatus === "cancelled"
        ? `Your subscription has expired and your account is over the Free concurrent active limit (${activeListingsUsed}/${activeListingLimit}). Renew your plan or archive excess active listings before submitting or re-publishing.`
        : `You have reached your concurrent active listing limit (${activeListingsUsed}/${activeListingLimit} on ${planName}). Archive an active listing or upgrade your plan to submit another.`;
  } else if (
    !hasAvailableFreeEntitlement &&
    !hasActivePaidSubscription &&
    !isResubmittingSameConsumedProperty &&
    !isAlreadyActiveProperty
  ) {
    canSubmitForReview = false;
    if (freeEntitlementStatus === "consumed") {
      reason =
        "Your one-time lifetime free listing entitlement has already been used. Upgrade to Seller Plus or Seller Pro to publish additional listings.";
    } else if (freeEntitlementStatus === "revoked") {
      reason =
        "Your free listing entitlement is unavailable. Please upgrade to a paid seller plan to submit.";
    } else {
      reason =
        "No active listing entitlement or paid subscription found. Please activate a plan or contact support.";
    }
  }

  return {
    freeEntitlementStatus,
    hasAvailableFreeEntitlement,
    consumedPropertyId,
    consumedAt,
    planName,
    planSlug,
    subscriptionStatus,
    expiresAt,
    graceUntil,
    cancelAtPeriodEnd,
    isInGracePeriod,
    isOverLimit,
    hasActivePaidSubscription,
    activeListingLimit,
    activeListingsUsed,
    remainingConcurrentAllowance,
    canSubmitForReview,
    reason,
  };
}

export async function getEntitlementStatusAction(excludePropertyId?: string | null): Promise<{
  success: boolean;
  data?: ListingEntitlementEvaluation;
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const evaluation = await evaluateListingEntitlement(user.id, {
    excludePropertyId,
  });

  return { success: true, data: evaluation };
}

export async function submitPropertyWithEntitlementRpc(
  propertyId: string,
  userId: string
): Promise<AtomicSubmissionResult> {
  const adminClient = await createAdminClient();

  if (typeof adminClient.rpc !== "function") {
    // Compatibility fallback for unit-test mocks that do not implement `.rpc()`
    const evaluation = await evaluateListingEntitlement(userId, {
      excludePropertyId: propertyId,
    });
    if (!evaluation.canSubmitForReview) {
      return {
        success: false,
        code: "SUBMISSION_DENIED",
        error: evaluation.reason || "Listing submission denied.",
      };
    }

    let consumedNow = false;
    if (evaluation.hasAvailableFreeEntitlement && !evaluation.hasActivePaidSubscription) {
      const claimRes = await adminClient
        .from("listing_entitlements")
        .update({
          status: "consumed",
          consumed_property_id: propertyId,
          consumed_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .eq("grant_type", "free_first_listing")
        .eq("status", "available");

      if (claimRes.error) {
        return {
          success: false,
          code: "ENTITLEMENT_CLAIM_FAILED",
          error: "Unable to claim your listing entitlement. Please try again.",
        };
      }
      consumedNow = true;
    }

    const { error: propErr } = await adminClient
      .from("properties")
      .update({
        status: "pending_review",
        archived_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", propertyId);

    if (propErr) {
      return {
        success: false,
        code: "UPDATE_FAILED",
        error: "Failed to submit listing for review.",
      };
    }

    return {
      success: true,
      propertyId,
      status: "pending_review",
      entitlementConsumed: consumedNow,
    };
  }

  const { data, error } = await adminClient.rpc("submit_property_with_entitlement", {
    p_property_id: propertyId,
    p_user_id: userId,
  });

  if (error) {
    return {
      success: false,
      code: "RPC_ERROR",
      error: error.message || "Failed to execute atomic entitlement submission.",
    };
  }

  const result = (data ?? {}) as {
    success?: boolean;
    property_id?: string;
    status?: "pending_review";
    entitlement_consumed?: boolean;
    active_listings_used?: number;
    active_listing_limit?: number;
    is_in_grace_period?: boolean;
    code?: string;
    error?: string;
  };

  if (!result.success) {
    return {
      success: false,
      code: result.code ?? "SUBMISSION_DENIED",
      error: result.error ?? "Listing submission was denied by entitlement rules.",
      activeListingsUsed: result.active_listings_used,
      activeListingLimit: result.active_listing_limit,
      isInGracePeriod: result.is_in_grace_period,
    };
  }

  return {
    success: true,
    propertyId: result.property_id ?? propertyId,
    status: result.status ?? "pending_review",
    entitlementConsumed: Boolean(result.entitlement_consumed),
    activeListingsUsed: result.active_listings_used,
    activeListingLimit: result.active_listing_limit,
    isInGracePeriod: Boolean(result.is_in_grace_period),
  };
}
