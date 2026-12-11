import crypto from "crypto";
import type {
  CheckoutRequest,
  CheckoutResult,
  NormalizedWebhookEventType,
  PaymentProvider,
  WebhookEventPayload,
} from "./types";

function getRazorpayEnv() {
  return {
    keyId: process.env.RAZORPAY_KEY_ID?.trim() || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "",
  };
}

function mapEventType(rawEvent: string): NormalizedWebhookEventType {
  switch (rawEvent) {
    case "payment.captured":
    case "order.paid":
      return "payment.captured";
    case "payment.failed":
      return "payment.failed";
    case "subscription.activated":
      return "subscription.activated";
    case "subscription.charged":
      return "subscription.charged";
    case "subscription.halted":
    case "subscription.pending":
      return "subscription.halted";
    case "subscription.expired":
    case "subscription.cancelled":
      return "subscription.expired";
    case "refund.processed":
    case "refund.created":
      return "refund.processed";
    default:
      return "unknown";
  }
}

export class RazorpayPaymentProvider implements PaymentProvider {
  readonly name = "razorpay" as const;

  isConfigured(): boolean {
    const { keyId, keySecret, webhookSecret } = getRazorpayEnv();
    return Boolean(keyId && keySecret && webhookSecret);
  }

  async initiateCheckout(input: CheckoutRequest): Promise<CheckoutResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        provider: "unconfigured",
        unconfigured: true,
        error:
          "Live payments are not enabled yet. Razorpay credentials are not configured in this environment.",
      };
    }

    const { keyId, keySecret } = getRazorpayEnv();
    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    try {
      const response = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: Math.round(input.amountInr * 100), // Razorpay expects paise
          currency: input.currency,
          receipt: input.receipt,
          notes: {
            payment_id: input.paymentId,
            user_id: input.userId,
            purpose: input.purpose,
            ...(input.notes ?? {}),
          },
        }),
      });

      if (!response.ok) {
        return {
          success: false,
          provider: "razorpay",
          error: `Payment gateway order creation failed (${response.status}).`,
        };
      }

      const order = (await response.json()) as { id?: string; amount?: number; currency?: string };
      if (!order.id) {
        return {
          success: false,
          provider: "razorpay",
          error: "Payment gateway returned an invalid order response.",
        };
      }

      return {
        success: true,
        provider: "razorpay",
        providerOrderId: order.id,
        checkoutPayload: {
          key: keyId,
          orderId: order.id,
          amountPaise: order.amount ?? Math.round(input.amountInr * 100),
          currency: order.currency ?? "INR",
          description: input.description,
        },
      };
    } catch {
      return {
        success: false,
        provider: "razorpay",
        error: "Unable to reach payment gateway. Please try again later.",
      };
    }
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
    const { webhookSecret } = getRazorpayEnv();
    if (!webhookSecret || !signatureHeader || !rawBody) {
      return false;
    }

    const expectedHex = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody, "utf8")
      .digest("hex");

    const provided = signatureHeader.trim();
    const expectedBuf = Buffer.from(expectedHex, "utf8");
    const providedBuf = Buffer.from(provided, "utf8");

    if (expectedBuf.length !== providedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  }

  parseWebhookEvent(rawBody: string): WebhookEventPayload | null {
    try {
      const json = JSON.parse(rawBody) as {
        id?: string;
        event?: string;
        payload?: {
          payment?: {
            entity?: {
              id?: string;
              order_id?: string;
              amount?: number;
              currency?: string;
              notes?: Record<string, unknown>;
            };
          };
          subscription?: {
            entity?: {
              id?: string;
              notes?: Record<string, unknown>;
            };
          };
          refund?: {
            entity?: {
              id?: string;
              payment_id?: string;
              amount?: number;
              currency?: string;
              notes?: Record<string, unknown>;
            };
          };
        };
      };

      const rawEvent = typeof json.event === "string" ? json.event : "";
      if (!rawEvent) return null;

      const paymentEntity = json.payload?.payment?.entity;
      const subEntity = json.payload?.subscription?.entity;
      const refundEntity = json.payload?.refund?.entity;

      const providerPaymentId =
        paymentEntity?.id ?? refundEntity?.payment_id ?? null;
      const providerOrderId = paymentEntity?.order_id ?? null;
      const providerSubscriptionId = subEntity?.id ?? null;

      const amountPaise =
        typeof paymentEntity?.amount === "number"
          ? paymentEntity.amount
          : typeof refundEntity?.amount === "number"
            ? refundEntity.amount
            : null;
      const amountInr =
        amountPaise !== null ? Math.round(amountPaise / 100) : null;

      const currency =
        paymentEntity?.currency ?? refundEntity?.currency ?? null;

      const rawNotes =
        paymentEntity?.notes ??
        subEntity?.notes ??
        refundEntity?.notes ??
        {};
      const metadata: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawNotes)) {
        if (typeof v === "string") metadata[k] = v;
      }

      const fallbackEventId = crypto
        .createHash("sha256")
        .update(rawBody)
        .digest("hex")
        .slice(0, 32);

      return {
        eventId: json.id || `${rawEvent}:${providerPaymentId ?? fallbackEventId}`,
        eventType: mapEventType(rawEvent),
        rawEvent,
        providerPaymentId,
        providerOrderId,
        providerSubscriptionId,
        amountInr,
        currency,
        metadata,
      };
    } catch {
      return null;
    }
  }
}
