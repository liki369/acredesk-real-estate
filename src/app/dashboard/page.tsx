import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Building2,
  MessageSquare,
  Heart,
  Eye,
  PlusCircle,
  Search,
  Crown,
  Sparkles,
  UserCheck,
  ArrowRight,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMemberDashboardOverview } from "@/lib/queries/dashboard";

export const dynamic = "force-dynamic";

function formatEntitlementLabel(status: "available" | "consumed" | "revoked" | "none"): string {
  switch (status) {
    case "available":
      return "1 Free First Listing Available";
    case "consumed":
      return "Free First Listing Used";
    case "revoked":
      return "Entitlement Revoked";
    default:
      return "Not Yet Granted";
  }
}

export default async function MemberDashboardOverviewPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?error=AuthenticationRequired");
  }

  const overview = await getMemberDashboardOverview(user.id);
  const displayName = overview.profile.displayName || user.email?.split("@")[0] || "Member";
  const hasZeroActivity =
    overview.listings.total === 0 &&
    overview.enquiries.total === 0 &&
    overview.savedPropertiesCount === 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground mb-1">
            AcreDesk Member Overview
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
            Welcome, {displayName}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track your active property listings, buyer enquiries, shortlisted homes, and plan capacity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-card hover:bg-secondary text-foreground text-sm font-medium transition-colors"
          >
            <Search className="w-4 h-4 text-primary" />
            <span>Explore Properties</span>
          </Link>
          <Link
            href="/dashboard/listings/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-colors shadow-sm"
          >
            <PlusCircle className="w-4 h-4 text-gold" />
            <span>Add Property</span>
          </Link>
        </div>
      </div>

      {/* Profile Completion Prompt */}
      {!overview.profile.isComplete && (
        <div className="bg-card border border-gold/50 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-lg bg-gold/15 text-foreground shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-foreground text-sm">
                Complete your public member profile
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Set your display name, public username, and contact visibility preferences before publishing listings.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/profile"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shrink-0"
          >
            <span>Complete Profile</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Active Listings
            </span>
            <Building2 className="w-4 h-4 text-primary" />
          </div>
          <p className="font-serif text-3xl font-semibold text-foreground">
            {overview.listings.published}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            {overview.listings.draft} draft · {overview.listings.pendingReview} pending review
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Enquiries
            </span>
            <MessageSquare className="w-4 h-4 text-primary" />
          </div>
          <p className="font-serif text-3xl font-semibold text-foreground">
            {overview.enquiries.total}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            {overview.enquiries.received} received · {overview.enquiries.sent} sent ·{" "}
            {overview.enquiries.unread} unread
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Saved Properties
            </span>
            <Heart className="w-4 h-4 text-primary" />
          </div>
          <p className="font-serif text-3xl font-semibold text-foreground">
            {overview.savedPropertiesCount}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Shortlisted sales across India
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Listing Views
            </span>
            <Eye className="w-4 h-4 text-primary" />
          </div>
          <p className="font-serif text-3xl font-semibold text-foreground">
            {overview.deduplicatedViews !== null
              ? overview.deduplicatedViews.toLocaleString("en-IN")
              : "Unavailable"}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            {overview.deduplicatedViews !== null
              ? "Deduplicated session views"
              : "View analytics table not yet active"}
          </p>
        </div>
      </div>

      {/* Subscription & Entitlement Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                <Crown className="w-3.5 h-3.5 text-gold" />
                <span>Plan &amp; Concurrent Capacity</span>
              </div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                {overview.subscription.planName} Plan
              </h2>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary text-secondary-foreground capitalize">
              {overview.subscription.status === "free_default"
                ? "Active (Free)"
                : overview.subscription.status.replace("_", " ")}
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Remaining concurrent allowance</span>
              <span className="font-semibold text-foreground">
                {overview.subscription.remainingConcurrentAllowance} of{" "}
                {overview.subscription.activeListingLimit} slots
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (overview.subscription.activeListingsUsed /
                        Math.max(1, overview.subscription.activeListingLimit)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Published and pending-review listings count toward concurrent capacity. Drafts and sold listings do not.
            </p>
          </div>

          <div className="pt-2 border-t border-border flex items-center justify-between">
            <Link
              href="/dashboard/subscription"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <span>Manage Subscription</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/pricing"
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Compare Plans
            </Link>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                <Sparkles className="w-3.5 h-3.5 text-gold" />
                <span>Lifetime Free Listing Entitlement</span>
              </div>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                {formatEntitlementLabel(overview.freeEntitlement.status)}
              </h2>
            </div>
            {overview.freeEntitlement.status === "available" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <Clock className="w-5 h-5 text-muted-foreground shrink-0" />
            )}
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed">
            {overview.freeEntitlement.status === "available"
              ? "Your one-time lifetime free listing credit is ready. Submitting your first non-draft property for sale consumes this entitlement."
              : overview.freeEntitlement.status === "consumed"
              ? "Your one-time lifetime free listing entitlement has been consumed. Upgrade to Seller Plus or Seller Pro for additional concurrent slots."
              : "Eligible member accounts receive a single lifetime free listing entitlement for their first property submission."}
          </p>

          <div className="pt-2 border-t border-border flex items-center justify-between">
            <Link
              href="/dashboard/inventory"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <span>Go to My Listings</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            {overview.profile.username && (
              <Link
                href={`/seller/${overview.profile.username}`}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                View Public Storefront
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Clean Empty State for Zero-Activity Accounts */}
      {hasZeroActivity && (
        <div className="bg-card border border-dashed border-border rounded-2xl p-8 text-center space-y-6">
          <div className="max-w-lg mx-auto space-y-2">
            <h2 className="font-serif text-2xl font-semibold text-foreground">
              Your AcreDesk workspace is ready
            </h2>
            <p className="text-sm text-muted-foreground">
              You have no active listings, enquiries, or saved properties yet. Choose how you would like to get started.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto text-left">
            <Link
              href="/explore"
              className="p-5 rounded-xl border border-border bg-background hover:border-primary/50 transition-colors group"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Buyer Journey
                </span>
                <Search className="w-4 h-4 text-primary" />
              </div>
              <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors">
                Browse Verified Sales
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Filter houses, villas, plots, and commercial properties across Indian cities.
              </p>
            </Link>

            <Link
              href="/dashboard/listings/new"
              className="p-5 rounded-xl border border-border bg-background hover:border-primary/50 transition-colors group"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Seller Journey
                </span>
                <PlusCircle className="w-4 h-4 text-primary" />
              </div>
              <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors">
                Publish a Property
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Create a property listing and manage buyer enquiries directly from your dashboard.
              </p>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
