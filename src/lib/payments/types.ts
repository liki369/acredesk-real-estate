/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Provider-Independent Payment Abstraction Types (INR launch currency).
 */

export type PaymentProviderName = "razorpay" | "unconfigured";

export interface CheckoutRequest {
  paymentId: string;
  userId: string;
  amountInr: number;
  currency: "INR";
  purpose: "subscription" | "promotion";
  description: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface CheckoutResult {
  success: boolean;
  provider: PaymentProviderName;
  unconfigured?: boolean;
  providerOrderId?: string;
  checkoutPayload?: Record<string, unknown>;
  error?: string;
}

export type NormalizedWebhookEventType =
  | "payment.captured"
  | "payment.failed"
  | "subscription.activated"
  | "subscription.charged"
  | "subscription.halted"
  | "subscription.expired"
  | "refund.processed"
  | "unknown";

export interface WebhookEventPayload {
  eventId: string;
  eventType: NormalizedWebhookEventType;
  rawEvent: string;
  providerPaymentId: string | null;
  providerOrderId: string | null;
  providerSubscriptionId: string | null;
  amountInr: number | null;
  currency: string | null;
  metadata: Record<string, string>;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  isConfigured(): boolean;
  initiateCheckout(input: CheckoutRequest): Promise<CheckoutResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean;
  parseWebhookEvent(rawBody: string): WebhookEventPayload | null;
}
