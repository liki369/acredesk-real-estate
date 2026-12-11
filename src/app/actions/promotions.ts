"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 12: Authoritative Property Promotions Server Actions.
 * Expired promotions (expires_at <= now) automatically stop receiving placement,
 * and promotions NEVER grant verification badges.
 */

import crypto from "crypto";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getPaymentProvider, isLivePaymentsConfigured } from "@/lib/payments";

export interface PromotionProductRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  promotion_type: "featured" | "priority" | "spotlight";
  placement: string;
  duration_days: number;
  price_inr: number;
  currency: string;
  eligibility: Record<string, unknown>;
  is_active: boolean;
}

export interface PropertyPromotionRow {
  id: string;
  property_id: string;
  promotion_product_id: string | null;
  promotion_type: "featured" | "priority" | "spotlight";
  status: "pending" | "active" | "expired" | "cancelled";
  starts_at: string;
  expires_at: string;
  payment_id: string | null;
  property?: { id: string; title: string; status: string } | null;
}

export async function getPromotionsDashboardData(): Promise<{
  products: PromotionProductRow[];
  eligibleProperties: { id: string; title: string; status: string }[];
  promotions: PropertyPromotionRow[];
  livePaymentsEnabled: boolean;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const adminClient = await createAdminClient();
  const { data: productsData } = await adminClient
    .from("promotion_products")
    .select("*")
    .eq("is_active", true)
    .order("price_inr", { ascending: true });

  const products = (productsData ?? []) as PromotionProductRow[];

  if (!user) {
    return {
      products,
      eligibleProperties: [],
      promotions: [],
      livePaymentsEnabled: isLivePaymentsConfigured(),
    };
  }

  const [propsRes, promosRes] = await Promise.all([
    adminClient
      .from("properties")
      .select("id, title, status")
      .eq("dealer_id", user.id)
      .in("status", ["published", "pending_review"])
      .order("created_at", { ascending: false }),
    adminClient
      .from("property_promotions")
      .select("*, property:properties(id, title, status)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  const nowMs = Date.now();
  const promotions = ((promosRes.data ?? []) as PropertyPromotionRow[]).map((p) => {
    const expMs = new Date(p.expires_at).getTime();
    if (p.status === "active" && expMs <= nowMs) {
      return { ...p, status: "expired" as const };
    }
    return p;
  });

  return {
    products,
    eligibleProperties: (propsRes.data ?? []) as { id: string; title: string; status: string }[],
    promotions,
    livePaymentsEnabled: isLivePaymentsConfigured(),
  };
}

export async function initiatePromotionPurchaseAction(
  propertyId: string,
  promotionProductId: string
): Promise<{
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
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const adminClient = await createAdminClient();

  const [{ data: prop }, { data: product }] = await Promise.all([
    adminClient
      .from("properties")
      .select("id, dealer_id, title, status")
      .eq("id", propertyId)
      .maybeSingle(),
    adminClient
      .from("promotion_products")
      .select("*")
      .eq("id", promotionProductId)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (!prop) {
    return { success: false, error: "Listing not found." };
  }

  if (prop.dealer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You can only promote your own listings.",
    };
  }

  if (prop.status !== "published") {
    return {
      success: false,
      error: "Only published listings can be promoted.",
    };
  }

  if (!product) {
    return { success: false, error: "Selected promotion package not found." };
  }

  if (!isLivePaymentsConfigured()) {
    return {
      success: false,
      unconfigured: true,
      error:
        "Live payments are not enabled yet. Promotion checkout is disabled until Razorpay credentials are configured.",
    };
  }

  const idempotencyKey = `promo_${user.id}_${propertyId}_${product.id}_${crypto.randomUUID()}`;
  const { data: paymentRow, error: payErr } = await adminClient
    .from("payments")
    .insert({
      user_id: user.id,
      amount_inr: product.price_inr,
      currency: "INR",
      status: "pending",
      provider: getPaymentProvider().name,
      payment_purpose: "promotion",
      promotion_product_id: product.id,
      property_id: propertyId,
      idempotency_key: idempotencyKey,
      metadata: {
        promotion_product_id: product.id,
        promotion_slug: product.slug,
        property_id: propertyId,
      },
    })
    .select("id")
    .single();

  if (payErr || !paymentRow) {
    return { success: false, error: "Unable to create promotion payment record." };
  }

  const checkout = await getPaymentProvider().initiateCheckout({
    paymentId: paymentRow.id,
    userId: user.id,
    amountInr: Number(product.price_inr),
    currency: "INR",
    purpose: "promotion",
    description: `${product.name} for ${prop.title}`,
    receipt: paymentRow.id.slice(0, 32),
    notes: {
      property_id: propertyId,
      promotion_product_id: product.id,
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
      error: checkout.error || "Unable to initiate promotion checkout.",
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
