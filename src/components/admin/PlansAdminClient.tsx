"use client";

import React, { useState, useTransition } from "react";
import {
  adminUpdatePlanAction,
  adminUpdatePromotionProductAction,
} from "@/app/actions/moderation";
import type { SubscriptionPlanRow } from "@/app/actions/subscriptions";
import type { PromotionProductRow } from "@/app/actions/promotions";

export function PlansAdminClient({
  initialPlans,
  initialProducts,
}: {
  initialPlans: SubscriptionPlanRow[];
  initialProducts: PromotionProductRow[];
}) {
  const [plans, setPlans] = useState(initialPlans);
  const [products, setProducts] = useState(initialProducts);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const handlePlanSave = (plan: SubscriptionPlanRow) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await adminUpdatePlanAction(plan.id, {
        price_inr: plan.price_inr,
        active_listing_limit: plan.active_listing_limit,
        featured_credits: plan.featured_credits,
        is_active: plan.is_active,
      });
      if (res.success) {
        setFeedback({ type: "success", message: `Updated plan "${plan.name}".` });
      } else {
        setFeedback({ type: "error", message: res.error || "Failed to update plan." });
      }
    });
  };

  const handleProductSave = (prod: PromotionProductRow) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await adminUpdatePromotionProductAction(prod.id, {
        price_inr: prod.price_inr,
        duration_days: prod.duration_days,
        is_active: prod.is_active,
      });
      if (res.success) {
        setFeedback({ type: "success", message: `Updated promotion "${prod.name}".` });
      } else {
        setFeedback({ type: "error", message: res.error || "Failed to update promotion." });
      }
    });
  };

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Subscription Plans (INR)</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => (
            <div key={plan.id} className="bg-card border border-border rounded-xl p-5 space-y-3">
              <div className="font-semibold text-foreground">
                {plan.name}{" "}
                <span className="text-xs text-muted-foreground">({plan.slug})</span>
              </div>
              <label className="block text-xs text-muted-foreground">
                Price (INR)
                <input
                  type="number"
                  value={plan.price_inr}
                  onChange={(e) =>
                    setPlans((prev) =>
                      prev.map((p) =>
                        p.id === plan.id ? { ...p, price_inr: Number(e.target.value) } : p
                      )
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs text-muted-foreground">
                Active Listing Limit
                <input
                  type="number"
                  value={plan.active_listing_limit}
                  onChange={(e) =>
                    setPlans((prev) =>
                      prev.map((p) =>
                        p.id === plan.id
                          ? { ...p, active_listing_limit: Number(e.target.value) }
                          : p
                      )
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={plan.is_active}
                  onChange={(e) =>
                    setPlans((prev) =>
                      prev.map((p) =>
                        p.id === plan.id ? { ...p, is_active: e.target.checked } : p
                      )
                    )
                  }
                />
                Active
              </label>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handlePlanSave(plan)}
                className="w-full py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
              >
                Save Plan
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Promotion Products (INR)</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {products.map((prod) => (
            <div key={prod.id} className="bg-card border border-border rounded-xl p-5 space-y-3">
              <div className="font-semibold text-foreground">
                {prod.name}{" "}
                <span className="text-xs text-muted-foreground">({prod.promotion_type})</span>
              </div>
              <label className="block text-xs text-muted-foreground">
                Price (INR)
                <input
                  type="number"
                  value={prod.price_inr}
                  onChange={(e) =>
                    setProducts((prev) =>
                      prev.map((p) =>
                        p.id === prod.id ? { ...p, price_inr: Number(e.target.value) } : p
                      )
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs text-muted-foreground">
                Duration (days)
                <input
                  type="number"
                  value={prod.duration_days}
                  onChange={(e) =>
                    setProducts((prev) =>
                      prev.map((p) =>
                        p.id === prod.id
                          ? { ...p, duration_days: Number(e.target.value) }
                          : p
                      )
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={prod.is_active}
                  onChange={(e) =>
                    setProducts((prev) =>
                      prev.map((p) =>
                        p.id === prod.id ? { ...p, is_active: e.target.checked } : p
                      )
                    )
                  }
                />
                Active
              </label>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleProductSave(prod)}
                className="w-full py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
              >
                Save Promotion
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
