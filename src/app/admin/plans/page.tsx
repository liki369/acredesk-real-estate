import { requireSuperadminPage } from "@/lib/admin-auth";
import { PlansAdminClient } from "@/components/admin/PlansAdminClient";
import type { SubscriptionPlanRow } from "@/app/actions/subscriptions";
import type { PromotionProductRow } from "@/app/actions/promotions";

export const dynamic = "force-dynamic";

export default async function AdminPlansPage() {
  const { adminClient } = await requireSuperadminPage();

  const [plansRes, productsRes] = await Promise.all([
    adminClient.from("subscription_plans").select("*").order("price_inr", { ascending: true }),
    adminClient.from("promotion_products").select("*").order("price_inr", { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Monetization Configuration
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Subscription Plans &amp; Promotion Products
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure INR pricing, concurrent listing allowances, and promotion durations.
        </p>
      </div>

      <PlansAdminClient
        initialPlans={(plansRes.data ?? []) as SubscriptionPlanRow[]}
        initialProducts={(productsRes.data ?? []) as PromotionProductRow[]}
      />
    </div>
  );
}
