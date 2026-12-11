import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getPaymentProvider, isLivePaymentsConfigured } from "@/lib/payments";

export async function POST(request: NextRequest) {
  if (!isLivePaymentsConfigured()) {
    return NextResponse.json(
      { error: "Live payment gateway is not configured." },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature =
    request.headers.get("x-razorpay-signature") ??
    request.headers.get("x-payment-signature");

  const provider = getPaymentProvider();
  if (!provider.verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  const event = provider.parseWebhookEvent(rawBody);
  if (!event) {
    return NextResponse.json(
      { error: "Malformed webhook payload." },
      { status: 400 }
    );
  }

  const adminClient = await createAdminClient();

  // Check webhook_event_id idempotency first
  const { data: existingEventPayment } = await adminClient
    .from("payments")
    .select("id, status")
    .eq("webhook_event_id", event.eventId)
    .maybeSingle();

  if (existingEventPayment) {
    return NextResponse.json({ ok: true, idempotent: true }, { status: 200 });
  }

  // Handle subscription lifecycle events first when providerSubscriptionId is present
  if (
    event.providerSubscriptionId &&
    (event.eventType === "subscription.halted" || event.eventType === "subscription.expired")
  ) {
    if (event.eventType === "subscription.halted") {
      const graceUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await adminClient
        .from("user_subscriptions")
        .update({ status: "grace_period", grace_until: graceUntil })
        .eq("provider_subscription_id", event.providerSubscriptionId);
      return NextResponse.json({ ok: true, handled: "grace_period" }, { status: 200 });
    }
    await adminClient
      .from("user_subscriptions")
      .update({ status: "expired" })
      .eq("provider_subscription_id", event.providerSubscriptionId);
    return NextResponse.json({ ok: true, handled: "expired" }, { status: 200 });
  }

  // Locate internal payment row via provider_order_id, provider_payment_id, or metadata.payment_id
  let paymentRow: {
    id: string;
    user_id: string;
    subscription_id: string | null;
    amount_inr: number;
    currency: string;
    status: string;
    payment_purpose: string;
    promotion_product_id: string | null;
    property_id: string | null;
    provider_payment_id: string | null;
    metadata: Record<string, unknown>;
  } | null = null;

  if (event.metadata.payment_id) {
    const { data } = await adminClient
      .from("payments")
      .select("*")
      .eq("id", event.metadata.payment_id)
      .maybeSingle();
    paymentRow = data;
  }

  if (!paymentRow && event.providerOrderId) {
    const { data } = await adminClient
      .from("payments")
      .select("*")
      .eq("provider_order_id", event.providerOrderId)
      .maybeSingle();
    paymentRow = data;
  }

  if (!paymentRow && event.providerPaymentId) {
    const { data } = await adminClient
      .from("payments")
      .select("*")
      .eq("provider_payment_id", event.providerPaymentId)
      .maybeSingle();
    paymentRow = data;
  }

  if (!paymentRow) {
    return NextResponse.json(
      { error: "Matching internal payment record not found." },
      { status: 404 }
    );
  }

  // Validate amount & currency against internal record
  if (
    event.amountInr !== null &&
    event.amountInr !== Number(paymentRow.amount_inr)
  ) {
    return NextResponse.json(
      { error: "Webhook payment amount mismatch." },
      { status: 400 }
    );
  }

  if (
    event.currency &&
    event.currency.toUpperCase() !== String(paymentRow.currency).toUpperCase()
  ) {
    return NextResponse.json(
      { error: "Webhook payment currency mismatch." },
      { status: 400 }
    );
  }

  // Idempotency & terminal-state guards (never regress refunded -> captured/failed or captured -> failed)
  if (
    (event.eventType === "payment.captured" ||
      event.eventType === "subscription.activated" ||
      event.eventType === "subscription.charged") &&
    (paymentRow.status === "captured" || paymentRow.status === "refunded")
  ) {
    return NextResponse.json({ ok: true, idempotent: true }, { status: 200 });
  }

  if (
    event.eventType === "payment.failed" &&
    (paymentRow.status === "captured" || paymentRow.status === "refunded" || paymentRow.status === "failed")
  ) {
    return NextResponse.json({ ok: true, idempotent: true }, { status: 200 });
  }

  if (event.eventType === "refund.processed" && paymentRow.status === "refunded") {
    return NextResponse.json({ ok: true, idempotent: true }, { status: 200 });
  }

  // Failed payment -> NEVER activate subscription or promotion
  if (event.eventType === "payment.failed") {
    await adminClient
      .from("payments")
      .update({
        status: "failed",
        provider_payment_id: event.providerPaymentId ?? paymentRow.provider_payment_id,
        webhook_event_id: event.eventId,
      })
      .eq("id", paymentRow.id);

    return NextResponse.json({ ok: true, status: "failed" }, { status: 200 });
  }

  // Refund processed
  if (event.eventType === "refund.processed") {
    await adminClient
      .from("payments")
      .update({
        status: "refunded",
        refund_status: "processed",
        webhook_event_id: event.eventId,
      })
      .eq("id", paymentRow.id);

    if (paymentRow.payment_purpose === "promotion") {
      await adminClient
        .from("property_promotions")
        .update({ status: "cancelled" })
        .eq("payment_id", paymentRow.id);
    } else if (
      paymentRow.payment_purpose === "subscription" &&
      paymentRow.subscription_id
    ) {
      await adminClient
        .from("user_subscriptions")
        .update({
          status: "cancelled",
          cancelled_at: new Date().toISOString(),
        })
        .eq("id", paymentRow.subscription_id);
    }

    return NextResponse.json({ ok: true, status: "refunded" }, { status: 200 });
  }

  // Successful capture / subscription charge -> mark payment captured & activate target
  if (
    event.eventType === "payment.captured" ||
    event.eventType === "subscription.activated" ||
    event.eventType === "subscription.charged"
  ) {
    await adminClient
      .from("payments")
      .update({
        status: "captured",
        provider: provider.name,
        provider_payment_id: event.providerPaymentId ?? paymentRow.provider_payment_id,
        webhook_event_id: event.eventId,
      })
      .eq("id", paymentRow.id);

    if (paymentRow.payment_purpose === "subscription") {
      const planId =
        typeof paymentRow.metadata?.plan_id === "string"
          ? paymentRow.metadata.plan_id
          : null;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

      if (paymentRow.subscription_id) {
        await adminClient
          .from("user_subscriptions")
          .update({
            status: "active",
            starts_at: now.toISOString(),
            expires_at: expiresAt,
            grace_until: null,
            cancel_at_period_end: false,
            provider: provider.name,
          })
          .eq("id", paymentRow.subscription_id);
      } else if (planId) {
        // Expire any prior active/grace subscriptions for this user before activating the new one
        await adminClient
          .from("user_subscriptions")
          .update({ status: "expired" })
          .eq("user_id", paymentRow.user_id)
          .in("status", ["active", "grace_period"]);

        const { data: insertedSub } = await adminClient
          .from("user_subscriptions")
          .insert({
            user_id: paymentRow.user_id,
            plan_id: planId,
            status: "active",
            starts_at: now.toISOString(),
            expires_at: expiresAt,
            provider: provider.name,
            provider_subscription_id: event.providerSubscriptionId,
          })
          .select("id")
          .maybeSingle();

        if (insertedSub?.id) {
          await adminClient
            .from("payments")
            .update({ subscription_id: insertedSub.id })
            .eq("id", paymentRow.id);
        }
      }
    } else if (
      paymentRow.payment_purpose === "promotion" &&
      paymentRow.property_id &&
      paymentRow.promotion_product_id
    ) {
      const { data: product } = await adminClient
        .from("promotion_products")
        .select("id, promotion_type, duration_days")
        .eq("id", paymentRow.promotion_product_id)
        .maybeSingle();

      if (product) {
        const startsAt = new Date();
        const expiresAt = new Date(
          startsAt.getTime() + Number(product.duration_days) * 24 * 60 * 60 * 1000
        );
        await adminClient.from("property_promotions").insert({
          property_id: paymentRow.property_id,
          user_id: paymentRow.user_id,
          promotion_product_id: product.id,
          promotion_type: product.promotion_type,
          status: "active",
          starts_at: startsAt.toISOString(),
          expires_at: expiresAt.toISOString(),
          payment_id: paymentRow.id,
        });
      }
    }

    return NextResponse.json({ ok: true, status: "captured" }, { status: 200 });
  }

  return NextResponse.json({ ok: true, ignored: event.rawEvent }, { status: 200 });
}
