"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  Crown,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  ShieldAlert,
  Clock,
  ArrowRight,
  Loader2,
} from "lucide-react";
import type { ListingEntitlementEvaluation } from "@/app/actions/entitlements";
import {
  cancelSubscriptionAtPeriodEndAction,
  initiateSubscriptionCheckoutAction,
  type SubscriptionPlanRow,
  type UserSubscriptionRow,
} from "@/app/actions/subscriptions";
import {
  initiatePromotionPurchaseAction,
  type PromotionProductRow,
  type PropertyPromotionRow,
} from "@/app/actions/promotions";

interface SubscriptionClientProps {
  plans: SubscriptionPlanRow[];
  currentSubscription: UserSubscriptionRow | null;
  entitlement: ListingEntitlementEvaluation | null;
  livePaymentsEnabled: boolean;
  promotionProducts: PromotionProductRow[];
  eligibleProperties: { id: string; title: string; status: string }[];
  promotions: PropertyPromotionRow[];
}

export function SubscriptionClient({
  plans,
  currentSubscription,
  entitlement,
  livePaymentsEnabled,
  promotionProducts,
  eligibleProperties,
  promotions,
}: SubscriptionClientProps) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "info" | "error" | "success";
    message: string;
  } | null>(null);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    eligibleProperties[0]?.id ?? ""
  );

  const handleUpgrade = (planSlug: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await initiateSubscriptionCheckoutAction(planSlug);
      if (res.success) {
        setFeedback({
          type: "success",
          message: `Checkout order initialized (Payment ID: ${res.paymentId}). Complete payment to activate your plan.`,
        });
      } else {
        setFeedback({
          type: res.unconfigured ? "info" : "error",
          message: res.error || "Unable to initiate subscription upgrade.",
        });
      }
    });
  };

  const handleCancel = () => {
    if (!currentSubscription) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelSubscriptionAtPeriodEndAction(currentSubscription.id);
      if (res.success) {
        setFeedback({
          type: "success",
          message:
            "Auto-renewal cancelled. Your current plan allowance remains active until the end of the billing period.",
        });
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Unable to cancel subscription.",
        });
      }
    });
  };

  const handlePromote = (productId: string) => {
    if (!selectedPropertyId) {
      setFeedback({
        type: "error",
        message: "Select a published property first before purchasing a promotion.",
      });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await initiatePromotionPurchaseAction(selectedPropertyId, productId);
      if (res.success) {
        setFeedback({
          type: "success",
          message: `Promotion checkout initialized (Payment ID: ${res.paymentId}).`,
        });
      } else {
        setFeedback({
          type: res.unconfigured ? "info" : "error",
          message: res.error || "Unable to start promotion checkout.",
        });
      }
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Account &amp; Billing
          </span>
          <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
            Subscription &amp; Listing Allowances
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your seller plan, lifetime free first listing entitlement, and property promotions in INR.
          </p>
        </div>

        <Link
          href="/dashboard/payments"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card hover:bg-muted text-sm font-medium text-foreground transition-colors"
        >
          View Payment History
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {!livePaymentsEnabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3.5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-foreground">
              Live Payment Gateway Not Yet Enabled
            </p>
            <p className="text-muted-foreground mt-0.5">
              Paid upgrades and promotion checkouts are currently in preview mode until Razorpay credentials are configured. No simulated charges will be processed.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : feedback.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/40 bg-amber-500/10 text-foreground"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Current Entitlement & Plan Status */}
      {entitlement && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-xl p-5 space-y-2">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Active Plan
            </div>
            <div className="flex items-center justify-between">
              <div className="text-xl font-semibold text-foreground flex items-center gap-2">
                <Crown className="w-5 h-5 text-gold" />
                {entitlement.planName}
              </div>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium capitalize">
                {entitlement.subscriptionStatus.replace("_", " ")}
              </span>
            </div>
            {entitlement.isInGracePeriod && entitlement.graceUntil && (
              <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Grace period active until{" "}
                {new Date(entitlement.graceUntil).toLocaleDateString("en-IN")}.
              </p>
            )}
            {currentSubscription &&
              (currentSubscription.status === "active" ||
                currentSubscription.status === "grace_period") &&
              !currentSubscription.cancel_at_period_end && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleCancel}
                  className="text-xs text-muted-foreground hover:text-destructive underline mt-1"
                >
                  Cancel auto-renewal at period end
                </button>
              )}
            {currentSubscription?.cancel_at_period_end && (
              <p className="text-xs text-muted-foreground">
                Cancellation scheduled for period end.
              </p>
            )}
          </div>

          <div className="bg-card border border-border rounded-xl p-5 space-y-2">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Concurrent Active Allowance
            </div>
            <div className="text-xl font-semibold text-foreground">
              {entitlement.activeListingsUsed} / {entitlement.activeListingLimit} used
            </div>
            <p className="text-xs text-muted-foreground">
              Counts published and pending-review listings. Drafts, archived, and sold listings do not consume active capacity.
            </p>
            {entitlement.isOverLimit && (
              <p className="text-xs text-destructive font-medium flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Over-limit state: archive excess active listings or renew to publish new ones.
              </p>
            )}
          </div>

          <div className="bg-card border border-border rounded-xl p-5 space-y-2">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Lifetime Free First Listing
            </div>
            <div className="text-xl font-semibold text-foreground capitalize">
              {entitlement.freeEntitlementStatus}
            </div>
            <p className="text-xs text-muted-foreground">
              One-time lifetime grant. Editing, archiving, or marking a listing as sold never resets this entitlement.
            </p>
          </div>
        </div>
      )}

      {/* Subscription Plans */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Available Seller Plans</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {plans.map((plan) => {
            const isCurrent = entitlement?.planSlug === plan.slug;
            return (
              <div
                key={plan.id}
                className={`bg-card border rounded-2xl p-6 flex flex-col justify-between ${
                  isCurrent ? "border-primary ring-1 ring-primary/30" : "border-border"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-foreground">{plan.name}</h3>
                    {isCurrent && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                        Current
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-bold text-foreground">
                    {plan.price_inr === 0
                      ? "₹0"
                      : `₹${Number(plan.price_inr).toLocaleString("en-IN")}`}
                    <span className="text-xs font-normal text-muted-foreground ml-1">
                      / {plan.billing_interval}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{plan.description}</p>
                  <ul className="space-y-2 pt-2 text-sm text-foreground">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                      <span>
                        Up to <strong>{plan.active_listing_limit}</strong> concurrent active{" "}
                        {plan.active_listing_limit === 1 ? "listing" : "listings"}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                      <span>
                        <strong>{plan.featured_credits}</strong> featured promotion{" "}
                        {plan.featured_credits === 1 ? "credit" : "credits"}
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="pt-6">
                  {plan.price_inr === 0 ? (
                    <div className="text-xs text-muted-foreground text-center py-2 border border-border rounded-lg">
                      Default tier (requires free entitlement for first listing)
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isPending || isCurrent}
                      onClick={() => handleUpgrade(plan.slug)}
                      className="w-full py-2.5 px-4 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
                    >
                      {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                      {isCurrent ? "Active Plan" : `Upgrade to ${plan.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Authoritative Promotions */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-gold" />
              Authoritative Property Promotions
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Promotions boost placement for a fixed duration and expire automatically. They never fabricate verification badges.
            </p>
          </div>
          {eligibleProperties.length > 0 && (
            <select
              value={selectedPropertyId}
              onChange={(e) => setSelectedPropertyId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-border bg-card text-sm text-foreground"
            >
              {eligibleProperties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.status})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {promotionProducts.map((prod) => (
            <div
              key={prod.id}
              className="bg-card border border-border rounded-xl p-5 flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                    {prod.promotion_type}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {prod.duration_days} days
                  </span>
                </div>
                <h3 className="text-base font-semibold text-foreground mt-1">
                  {prod.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">{prod.description}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-border">
                <span className="text-lg font-bold text-foreground">
                  ₹{Number(prod.price_inr).toLocaleString("en-IN")}
                </span>
                <button
                  type="button"
                  disabled={isPending || eligibleProperties.length === 0}
                  onClick={() => handlePromote(prod.id)}
                  className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground text-xs font-semibold transition-colors"
                >
                  Promote Listing
                </button>
              </div>
            </div>
          ))}
        </div>

        {promotions.length > 0 && (
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border text-sm font-semibold text-foreground">
              Your Promotion History
            </div>
            <div className="divide-y divide-border">
              {promotions.map((promo) => (
                <div
                  key={promo.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <div className="font-medium text-foreground">
                      {promo.property?.title ?? promo.property_id}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Type: {promo.promotion_type} · Expires{" "}
                      {new Date(promo.expires_at).toLocaleDateString("en-IN")}
                    </div>
                  </div>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-medium capitalize ${
                      promo.status === "active"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {promo.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
