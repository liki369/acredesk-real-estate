/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public Pricing Page (/pricing) — Server Component.
 */

import React from "react";
import type { Metadata } from "next";
import { getActiveSubscriptionPlans } from "@/lib/queries/properties";
import { PricingView } from "@/components/pricing/PricingView";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://acredesk-real-estate.vercel.app";

export const metadata: Metadata = {
  title: "Pricing & Plans | AcreDesk™",
  description:
    "Compare AcreDesk Free, Seller Plus, and Seller Pro plans in INR, including lifetime free first listing rules and concurrent active listing allowances.",
  alternates: { canonical: `${SITE_URL}/pricing` },
  openGraph: {
    title: "Pricing & Plans | AcreDesk™",
    description:
      "Compare AcreDesk Free, Seller Plus, and Seller Pro plans in INR.",
    url: `${SITE_URL}/pricing`,
    type: "website",
  },
};

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const plans = await getActiveSubscriptionPlans();
  return <PricingView plans={plans} />;
}
