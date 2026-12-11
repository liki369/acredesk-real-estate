import { RazorpayPaymentProvider } from "./razorpay";
import type { PaymentProvider } from "./types";

export * from "./types";
export { RazorpayPaymentProvider } from "./razorpay";

const razorpayProvider = new RazorpayPaymentProvider();

export function isLivePaymentsConfigured(): boolean {
  return razorpayProvider.isConfigured();
}

export function getPaymentProvider(): PaymentProvider {
  return razorpayProvider;
}
