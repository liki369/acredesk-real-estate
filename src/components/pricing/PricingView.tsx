/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Editorial Pricing View consuming SubscriptionPlan[] in INR.
 */

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  Info,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import type { SubscriptionPlan } from "@/types/marketplace";

export interface PricingViewProps {
  plans: SubscriptionPlan[];
}

function formatINR(amount: number): string {
  if (amount <= 0) return "₹0";
  return `₹${amount.toLocaleString("en-IN")}`;
}

function intervalLabel(interval: SubscriptionPlan["billing_interval"]): string {
  if (interval === "lifetime") return "One-time lifetime free slot";
  if (interval === "yearly") return "per year";
  return "per month";
}

export function PricingView({ plans }: PricingViewProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="flex-1">
        {/* Header */}
        <section className="border-b border-border bg-[#14251D] text-[#F5F1E8]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-5">
            <div className="flex items-center gap-2 text-xs text-[#A6B5A3]">
              <Link href="/" className="hover:text-[#F5F1E8] transition-colors">
                Home
              </Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-[#F5F1E8] font-medium">Pricing &amp; Plans</span>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D8B66A]/40 bg-[#101714]/40 text-[#D8B66A] text-xs font-semibold uppercase tracking-wider">
              <Tag className="w-3.5 h-3.5" />
              <span>INR (&#8377;) Marketplace Plans</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-5xl font-medium tracking-tight leading-tight">
              Simple, transparent pricing for every seller.
            </h1>

            <p className="text-sm sm:text-base text-[#A6B5A3] max-w-2xl leading-relaxed">
              Browsing, saving, comparing, and sending buyer enquiries are always free. Sellers
              receive a one-time Free First Listing entitlement and can upgrade anytime for higher
              concurrent active capacity.
            </p>
          </div>
        </section>

        {/* Plan Cards */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => {
              const isPopular = plan.slug === "seller_plus";
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-6 sm:p-8 flex flex-col justify-between space-y-6 bg-card ${
                    isPopular
                      ? "border-[#14251D] dark:border-[#D8B66A] shadow-lg"
                      : "border-border"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-editorial text-2xl font-medium text-foreground">
                        {plan.name}
                      </h2>
                      {isPopular && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#D8B66A] text-[#101714] text-[11px] font-semibold">
                          Recommended
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-bold text-foreground">
                        {formatINR(plan.price_inr)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {intervalLabel(plan.billing_interval)}
                      </span>
                    </div>

                    {plan.description && (
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {plan.description}
                      </p>
                    )}

                    <ul className="pt-4 border-t border-border space-y-2.5 text-sm text-foreground">
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                        <span>
                          <strong>{plan.active_listing_limit}</strong> concurrent active{" "}
                          {plan.active_listing_limit === 1 ? "listing" : "listings"} (pending
                          review or published)
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                        <span>
                          {plan.featured_credits > 0
                            ? `${plan.featured_credits} featured promotion ${plan.featured_credits === 1 ? "credit" : "credits"} included monthly`
                            : "Optional Featured / Priority / Spotlight boosts"}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                        <span>
                          {plan.slug === "free"
                            ? "Requires your 1-time lifetime Free First Listing grant"
                            : "Drafts, archived & sold listings do not consume slots"}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <Link
                    href={plan.slug === "free" ? "/dashboard/listings/new" : "/dashboard"}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-semibold transition-colors ${
                      isPopular
                        ? "bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] hover:opacity-90"
                        : "border border-border bg-background text-foreground hover:bg-muted"
                    }`}
                  >
                    <span>
                      {plan.slug === "free" ? "Start Free Listing" : `Choose ${plan.name}`}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Entitlement vs Concurrent Allowance & Expiry */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Info className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A]" />
                <h3>Lifetime Free Entitlement vs. Concurrent Allowance</h3>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Each eligible new member receives a single lifetime Free First Listing grant. It is
                consumed once when your first non-draft property is submitted for review. Editing,
                archiving, marking that property sold, or deleting it does not reset the free grant.
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Paid plans (Seller Plus and Seller Pro) govern how many{" "}
                <strong className="text-foreground">concurrent active</strong> listings (in pending
                review or published status) you can maintain simultaneously.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Clock className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A]" />
                <h3>Subscription Expiry, Grace Period &amp; Over-Limit Protection</h3>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                If a paid subscription expires or is cancelled, AcreDesk never deletes your existing
                listings, photos, buyer enquiries, or verification records. A grace period allows
                you to renew smoothly.
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                After the grace period ends, if active listings exceed your downgraded allowance,
                your account enters an over-limit state that pauses new submissions and
                re-publishing until you renew or archive excess active listings.
              </p>
            </div>
          </div>

          {/* Promotions Overview */}
          <div className="rounded-2xl border border-border bg-secondary/40 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#14251D] dark:text-[#D8B66A]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Promoted Listings</span>
              </div>
              <h3 className="font-editorial text-xl font-medium text-foreground">
                Featured, Priority &amp; Spotlight Placements
              </h3>
              <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
                Boost published listings with time-bound promotion records. Promotion badges appear
                strictly while a promotion window is active and expire automatically at the end of
                their term.
              </p>
            </div>
            <Link
              href="/legal/promotions-policy"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14251D] dark:text-[#D8B66A] hover:underline shrink-0"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Promotions Policy</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
