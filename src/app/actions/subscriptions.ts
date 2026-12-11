"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 12: Member Subscription & Payments Server Actions.
 */

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import {
  evaluateListingEntitlement,
  type ListingEntitlementEvaluation,
} from "@/app/actions/entitlements";
import { getPaymentProvider, isLivePaymentsConfigured } from "@/lib/payments";

export interface SubscriptionPlanRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_inr: number;
  currency: string;
  billing_interval: string;
  active_listing_limit: number;
  featured_credits: number;
  features: Record<string, unknown>;
  is_active: boolean;
}

export interface UserSubscriptionRow {
  id: string;
  plan_id: string;
  status: string;
  starts_at: string;
  expires_at: string | null;
  grace_until: string | null;
  cancelled_at: string | null;
  cancel_at_period_end: boolean;
  plan?: SubscriptionPlanRow | null;
}

export interface PaymentHistoryRow {
  id: string;
  amount_inr: number;
  currency: string;
  status: string;
  provider: string;
  provider_payment_id: string | null;
  provider_order_id: string | null;
  payment_purpose: string;
  refund_status: string;
  refund_reason: string | null;
  refund_requested_at: string | null;
  created_at: string;
  metadata: Record<string, unknown>;
}

export async function getSubscriptionDashboardData(): Promise<{
  plans: SubscriptionPlanRow[];
  currentSubscription: UserSubscriptionRow | null;
  entitlement: ListingEntitlementEvaluation | null;
  livePaymentsEnabled: boolean;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const adminClient = await createAdminClient();
  const { data: plansData } = await adminClient
    .from("subscription_plans")
    .select("*")
    .eq("is_active", true)
    .order("price_inr", { ascending: true });

  const plans = (plansData ?? []) as SubscriptionPlanRow[];

  if (!user) {
    return {
      plans,
      currentSubscription: null,
      entitlement: null,
      livePaymentsEnabled: isLivePaymentsConfigured(),
    };
  }

  const [subRes, entitlement] = await Promise.all([
    adminClient
      .from("user_subscriptions")
      .select("*, plan:subscription_plans(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    evaluateListingEntitlement(user.id),
  ]);

  return {
    plans,
    currentSubscription: (subRes.data as UserSubscriptionRow | null) ?? null,
    entitlement,
    livePaymentsEnabled: isLivePaymentsConfigured(),
  };
}

export async function initiateSubscriptionCheckoutAction(planSlug: string): Promise<{
  success: boolean;
  unconfigured?: boolean;
  paymentId?: string;
  checkoutPayload?: Record<string, unknown>;
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Please log in to upgrade your plan." };
  }

  const adminClient = await createAdminClient();
  const { data: plan, error: planErr } = await adminClient
    .from("subscription_plans")
    .select("*")
    .eq("slug", planSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (planErr || !plan) {
    return { success: false, error: "Selected subscription plan was not found." };
  }

  if (Number(plan.price_inr) <= 0) {
    return {
      success: false,
      error: "Free tier does not require payment checkout.",
    };
  }

  if (!isLivePaymentsConfigured()) {
    return {
      success: false,
      unconfigured: true,
      error:
        "Live payments are not enabled yet. Razorpay gateway credentials are not configured in this environment, so paid upgrades cannot be simulated.",
    };
  }

  const idempotencyKey = `sub_${user.id}_${plan.id}_${crypto.randomUUID()}`;
  const { data: paymentRow, error: payErr } = await adminClient
    .from("payments")
    .insert({
      user_id: user.id,
      amount_inr: plan.price_inr,
      currency: "INR",
      status: "pending",
      provider: getPaymentProvider().name,
      payment_purpose: "subscription",
      idempotency_key: idempotencyKey,
      metadata: {
        plan_id: plan.id,
        plan_slug: plan.slug,
        plan_name: plan.name,
      },
    })
    .select("id")
    .single();

  if (payErr || !paymentRow) {
    return { success: false, error: "Unable to create payment record." };
  }

  const checkout = await getPaymentProvider().initiateCheckout({
    paymentId: paymentRow.id,
    userId: user.id,
    amountInr: Number(plan.price_inr),
    currency: "INR",
    purpose: "subscription",
    description: `AcreDesk ${plan.name} Subscription`,
    receipt: paymentRow.id.slice(0, 32),
    notes: {
      plan_id: plan.id,
      plan_slug: plan.slug,
    },
  });

  if (!checkout.success) {
    await adminClient
      .from("payments")
      .update({ status: "failed" })
      .eq("id", paymentRow.id);

    return {
      success: false,
      unconfigured: checkout.unconfigured,
      error: checkout.error || "Unable to initiate payment checkout.",
    };
  }

  if (checkout.providerOrderId) {
    await adminClient
      .from("payments")
      .update({ provider_order_id: checkout.providerOrderId })
      .eq("id", paymentRow.id);
  }

  return {
    success: true,
    paymentId: paymentRow.id,
    checkoutPayload: checkout.checkoutPayload,
  };
}

export async function cancelSubscriptionAtPeriodEndAction(
  subscriptionId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const adminClient = await createAdminClient();
  const { data: sub } = await adminClient
    .from("user_subscriptions")
    .select("id, user_id, status")
    .eq("id", subscriptionId)
    .maybeSingle();

  if (!sub) {
    return { success: false, error: "Subscription not found." };
  }

  if (sub.user_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You cannot modify another user's subscription.",
    };
  }

  if (sub.status === "expired" || sub.status === "cancelled") {
    return {
      success: false,
      error: "This subscription is already expired or cancelled.",
    };
  }

  const { error } = await adminClient
    .from("user_subscriptions")
    .update({
      cancel_at_period_end: true,
      cancelled_at: new Date().toISOString(),
    })
    .eq("id", subscriptionId);

  if (error) {
    return { success: false, error: "Failed to schedule cancellation." };
  }

  revalidatePath("/dashboard/subscription");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function getPaymentsDashboardData(): Promise<{
  payments: PaymentHistoryRow[];
  livePaymentsEnabled: boolean;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { payments: [], livePaymentsEnabled: isLivePaymentsConfigured() };
  }

  const adminClient = await createAdminClient();
  const { data } = await adminClient
    .from("payments")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return {
    payments: (data ?? []) as PaymentHistoryRow[],
    livePaymentsEnabled: isLivePaymentsConfigured(),
  };
}

export async function requestPaymentRefundAction(
  paymentId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length < 10) {
    return {
      success: false,
      error: "Please provide a refund reason of at least 10 characters.",
    };
  }

  const adminClient = await createAdminClient();
  const { data: payment } = await adminClient
    .from("payments")
    .select("id, user_id, status, refund_status")
    .eq("id", paymentId)
    .maybeSingle();

  if (!payment) {
    return { success: false, error: "Payment record not found." };
  }

  if (payment.user_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You cannot request a refund for another user's payment.",
    };
  }

  if (payment.status !== "captured") {
    return {
      success: false,
      error: "Only captured payments are eligible for a refund request.",
    };
  }

  if (payment.refund_status && payment.refund_status !== "none") {
    return {
      success: false,
      error: `A refund request is already in "${payment.refund_status}" status.`,
    };
  }

  const { error } = await adminClient
    .from("payments")
    .update({
      refund_status: "requested",
      refund_reason: trimmedReason,
      refund_requested_at: new Date().toISOString(),
    })
    .eq("id", paymentId);

  if (error) {
    return { success: false, error: "Failed to submit refund request." };
  }

  revalidatePath("/dashboard/payments");
  return { success: true };
}
