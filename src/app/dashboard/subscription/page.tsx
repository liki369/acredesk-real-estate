import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSubscriptionDashboardData } from "@/app/actions/subscriptions";
import { getPromotionsDashboardData } from "@/app/actions/promotions";
import { SubscriptionClient } from "@/components/dashboard/SubscriptionClient";

export const dynamic = "force-dynamic";

export default async function SubscriptionPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/dashboard/subscription");
  }

  const [subData, promoData] = await Promise.all([
    getSubscriptionDashboardData(),
    getPromotionsDashboardData(),
  ]);

  return (
    <SubscriptionClient
      plans={subData.plans}
      currentSubscription={subData.currentSubscription}
      entitlement={subData.entitlement}
      livePaymentsEnabled={subData.livePaymentsEnabled}
      promotionProducts={promoData.products}
      eligibleProperties={promoData.eligibleProperties}
      promotions={promoData.promotions}
    />
  );
}
