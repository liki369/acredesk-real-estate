/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public Marketplace Landing Page (Server Component).
 */

import React from "react";
import {
  getActiveSubscriptionPlans,
  getFeaturedPublicProperties,
  getRecentPublicProperties,
} from "@/lib/queries/properties";
import { LandingPageView } from "@/components/home/LandingPageView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [featuredProperties, recentProperties, plans] = await Promise.all([
    getFeaturedPublicProperties(6),
    getRecentPublicProperties(6),
    getActiveSubscriptionPlans(),
  ]);

  return (
    <LandingPageView
      featuredProperties={featuredProperties}
      recentProperties={recentProperties}
      plans={plans}
    />
  );
}
