/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Editorial Public Landing Page View.
 * Strictly consumes sanitized PublicPropertyDTO[] and SubscriptionPlan[].
 * Never fabricates property records, reviews, sellers, or testimonials.
 */

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  EyeOff,
  FileCheck2,
  Flag,
  HelpCircle,
  Layers,
  Lock,
  MessageSquare,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  UserCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PropertyCard } from "@/components/PropertyCard";
import { HeroSearchBar } from "@/components/home/HeroSearchBar";
import { FaqAccordion } from "@/components/home/FaqAccordion";
import type { PublicPropertyDTO, SubscriptionPlan } from "@/types/marketplace";

export interface LandingPageViewProps {
  featuredProperties: PublicPropertyDTO[];
  recentProperties: PublicPropertyDTO[];
  plans: SubscriptionPlan[];
}

export const PROPERTY_CATEGORIES = [
  {
    slug: "house",
    label: "Houses",
    subtitle: "Independent homes & residences",
    image:
      "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&q=80&w=900",
    alt: "Independent modern residential house with landscaped garden",
  },
  {
    slug: "villa",
    label: "Villas",
    subtitle: "Gated & bespoke luxury villas",
    image:
      "https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&q=80&w=900",
    alt: "Contemporary villa with courtyard and pool",
  },
  {
    slug: "apartment",
    label: "Apartments",
    subtitle: "Urban flats & penthouses",
    image:
      "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&q=80&w=900",
    alt: "Modern residential apartment building facade",
  },
  {
    slug: "residential_plot",
    label: "Residential Plots",
    subtitle: "Approved layouts & corner sites",
    image:
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=900",
    alt: "Open green residential land parcel at sunrise",
  },
  {
    slug: "agricultural_land",
    label: "Agricultural Land",
    subtitle: "Farmland, estates & acreage",
    image:
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&q=80&w=900",
    alt: "Expansive agricultural land and open countryside",
  },
  {
    slug: "commercial",
    label: "Commercial Properties",
    subtitle: "Offices, retail & warehouses",
    image:
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=900",
    alt: "Modern glass commercial office building",
  },
  {
    slug: "commercial_plot",
    label: "Commercial Plots",
    subtitle: "Highway & business corridor sites",
    image:
      "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&q=80&w=900",
    alt: "Developed urban corridor and commercial site surroundings",
  },
  {
    slug: "other",
    label: "Other Categories",
    subtitle: "Mixed-use & specialty assets",
    image:
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&q=80&w=900",
    alt: "Architectural mixed-use property exterior",
  },
] as const;

const BUYER_STEPS = [
  {
    step: "01",
    title: "Search Properties for Sale",
    description:
      "Filter published sales listings across India by city, locality, category, and INR budget.",
  },
  {
    step: "02",
    title: "Inspect Specs & Verification",
    description:
      "Review property dimensions, photos, and any specific verification checks recorded on the listing.",
  },
  {
    step: "03",
    title: "Save & Compare Options",
    description:
      "Shortlist properties in your Saved list and compare key attributes side by side.",
  },
  {
    step: "04",
    title: "Send Direct Enquiries",
    description:
      "Message sellers directly or request a site visit without sharing your details publicly.",
  },
  {
    step: "05",
    title: "Track Replies in Dashboard",
    description:
      "Follow conversation threads, site-visit updates, and saved searches from one unified desk.",
  },
  {
    step: "06",
    title: "Verify Independently & Close",
    description:
      "Conduct independent legal title, RERA, and physical inspections before finalizing any transaction.",
  },
] as const;

const SELLER_STEPS = [
  {
    step: "01",
    title: "Create Your Member Account",
    description:
      "Sign up once for unified buyer and seller access and set your public profile visibility.",
  },
  {
    step: "02",
    title: "Check Free Entitlement or Plan",
    description:
      "Use your one-time lifetime Free First Listing entitlement or choose Seller Plus / Pro for more capacity.",
  },
  {
    step: "03",
    title: "Enter Property Details",
    description:
      "Complete our guided sales listing wizard with accurate location, pricing in INR, and category specs.",
  },
  {
    step: "04",
    title: "Upload Photos & Private Docs",
    description:
      "Add authentic property photos and optional supporting documents stored in private, access-controlled storage.",
  },
  {
    step: "05",
    title: "Submit for Moderation Review",
    description:
      "Every non-draft submission enters review so listings meet marketplace accuracy and guideline standards.",
  },
  {
    step: "06",
    title: "Publish to Live Marketplace",
    description:
      "Once approved, your property appears in Explore and Recently Added with sanitized public fields.",
  },
  {
    step: "07",
    title: "Manage Buyer Enquiries",
    description:
      "Respond to buyer messages and schedule site visits from your Seller Dashboard.",
  },
  {
    step: "08",
    title: "Promote, Archive, or Mark Sold",
    description:
      "Boost visibility with active promotions, pause listings anytime, or mark assets as sold.",
  },
] as const;

const WHY_ACREDESK_PILLARS = [
  {
    icon: Lock,
    title: "Privacy-First Public Data Contract",
    description:
      "Public routes strictly project sanitized fields—private ownership documents, moderation notes, and non-opted-in contact details are never exposed.",
  },
  {
    icon: FileCheck2,
    title: "Honest, Granular Verification",
    description:
      "Verification badges appear only when specific checks (such as location pin or document review) are completed and recorded—never blanket claims.",
  },
  {
    icon: Tag,
    title: "Free First Lifetime Listing",
    description:
      "Eligible members can publish their first property for sale at ₹0, with clear separation between lifetime free grants and concurrent active allowances.",
  },
  {
    icon: MessageSquare,
    title: "Structured Buyer–Seller Enquiries",
    description:
      "Direct enquiry threads and site-visit requests keep buyer and seller communication organized inside the dashboard.",
  },
  {
    icon: Compass,
    title: "Purpose-Built for Property Sales",
    description:
      "Focused workflows for houses, villas, apartments, residential plots, agricultural land, and commercial assets across India.",
  },
  {
    icon: Flag,
    title: "Active Moderation & Reporting",
    description:
      "Moderation queues and user reporting pathways help surface inaccurate, duplicate, or misleading listings for review.",
  },
] as const;

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Listing Moderation",
    description:
      "Submitted listings are reviewed against platform guidelines before publication to reduce spam and obvious inaccuracies.",
  },
  {
    icon: UserCheck,
    title: "Seller Responsibilities",
    description:
      "Sellers must represent only properties they own or are authorized to market, with truthful pricing, area, and location details.",
  },
  {
    icon: CheckCircle2,
    title: "Data Accuracy",
    description:
      "Listings reflect information provided by sellers at the time of submission; prices and availability are subject to change.",
  },
  {
    icon: FileCheck2,
    title: "Verification Scope",
    description:
      "Recorded verification checks confirm specific submitted items only and do not constitute legal title insurance or an ownership guarantee.",
  },
  {
    icon: Scale,
    title: "Buyer Due Diligence",
    description:
      "Buyers should always conduct independent legal, RERA, encumbrance, and physical site verification prior to any commitment.",
  },
  {
    icon: ShieldAlert,
    title: "Community Reporting",
    description:
      "Anyone can flag suspicious, misrepresented, or unauthorized listings for moderator investigation and potential removal.",
  },
  {
    icon: EyeOff,
    title: "Privacy Protection",
    description:
      "Private documents and hidden seller contact details remain strictly off-limits to public APIs and search crawlers.",
  },
] as const;

function formatPlanPrice(plan: SubscriptionPlan): string {
  if (plan.price_inr <= 0) return "₹0";
  return `₹${plan.price_inr.toLocaleString("en-IN")}`;
}

function formatPlanInterval(plan: SubscriptionPlan): string {
  if (plan.billing_interval === "lifetime") return "One-time lifetime free slot";
  if (plan.billing_interval === "yearly") return "per year";
  return "per month";
}

export function LandingPageView({
  featuredProperties,
  recentProperties,
  plans,
}: LandingPageViewProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* 1. Navigation */}
      <Navbar />

      <main className="flex-1">
        {/* 2. Hero Section */}
        <section className="relative overflow-hidden border-b border-border bg-[#14251D] text-[#F5F1E8]">
          <div className="absolute inset-0">
            <img
              src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&q=85&w=1920"
              alt="Architectural residence set amidst manicured greenery"
              className="w-full h-full object-cover opacity-25"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#101714]/80 via-[#14251D]/85 to-[#14251D]" />
          </div>

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20 lg:py-24 text-center space-y-8">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-[#D8B66A]/40 bg-[#101714]/50 text-[#D8B66A] text-xs font-semibold tracking-wider uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>India Property Sales Marketplace</span>
            </div>

            <div className="max-w-4xl mx-auto space-y-4">
              <h1 className="font-editorial text-3xl sm:text-5xl lg:text-6xl font-medium tracking-tight leading-[1.12] text-[#F5F1E8]">
                Find a place. List your property. Make your next move.
              </h1>
              <p className="text-sm sm:text-base lg:text-lg text-[#A6B5A3] max-w-2xl mx-auto leading-relaxed">
                Discover properties, connect with owners and bring your own real estate assets to a
                marketplace designed around you.
              </p>
            </div>

            {/* Primary CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
              <Link
                href="/explore"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-[#D8B66A] text-[#101714] hover:bg-[#E2C57E] transition-colors shadow-sm"
              >
                <Search className="w-4 h-4" />
                <span>Explore Properties</span>
              </Link>
              <Link
                href="/dashboard/listings/new"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold border border-[#A6B5A3]/40 bg-[#101714]/40 text-[#F5F1E8] hover:bg-[#101714]/70 transition-colors"
              >
                <span>List Your Property</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Prominent Sales-Scoped Search Bar */}
            <div className="pt-2">
              <HeroSearchBar />
              <p className="text-xs text-[#A6B5A3] mt-3">
                Sales-focused marketplace in INR (&#8377;) &bull; Residential, Plots, Agricultural
                Land &amp; Commercial
              </p>
            </div>
          </div>
        </section>

        {/* 3. Property Categories */}
        <section
          aria-labelledby="categories-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#69756E] dark:text-[#A6B5A3]">
                Browse by Asset Class
              </p>
              <h2
                id="categories-heading"
                className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-foreground"
              >
                Property Categories
              </h2>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14251D] dark:text-[#D8B66A] hover:underline"
            >
              <span>View all sales listings</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {PROPERTY_CATEGORIES.map((cat) => (
              <Link
                key={cat.slug}
                href={`/explore?category=${cat.slug}`}
                className="group relative rounded-2xl border border-border bg-card overflow-hidden hover:border-[#14251D]/50 dark:hover:border-[#D8B66A]/50 transition-all hover:shadow-md"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
                  <img
                    src={cat.image}
                    alt={cat.alt}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#101714]/80 via-[#101714]/20 to-transparent" />
                  <div className="absolute bottom-3 left-3.5 right-3.5 text-[#F5F1E8]">
                    <h3 className="font-editorial text-lg font-medium leading-tight">
                      {cat.label}
                    </h3>
                    <p className="text-xs text-[#F5F1E8]/80 mt-0.5">{cat.subtitle}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 4. Featured Properties (Active Promotions) */}
        <section
          aria-labelledby="featured-heading"
          className="border-y border-border bg-secondary/40"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#14251D] dark:text-[#D8B66A]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Active Promoted Placements</span>
                </div>
                <h2
                  id="featured-heading"
                  className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-foreground"
                >
                  Featured Properties
                </h2>
                <p className="text-sm text-muted-foreground">
                  Published properties with an active Featured, Priority, or Spotlight promotion.
                </p>
              </div>
              <Link
                href="/explore?promoted=true"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14251D] dark:text-[#D8B66A] hover:underline"
              >
                <span>Explore featured</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {featuredProperties.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {featuredProperties.map((property) => (
                  <PropertyCard key={property.id} property={property} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-card p-8 sm:p-10 text-center space-y-3">
                <Sparkles className="w-8 h-8 mx-auto text-[#69756E] dark:text-[#A6B5A3]" />
                <h3 className="font-editorial text-xl font-medium text-foreground">
                  No active featured promotions right now
                </h3>
                <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                  Featured slots appear here only when sellers have an active promotion window.
                  Browse all published listings or promote your own property from the dashboard.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/explore"
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] hover:opacity-90 transition-opacity"
                  >
                    Browse Marketplace
                  </Link>
                  <Link
                    href="/dashboard/listings/new"
                    className="px-4 py-2 rounded-lg text-xs font-semibold border border-border bg-background text-foreground hover:bg-muted transition-colors"
                  >
                    List Your Property
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 5. Recently Added (Including Free Listings) */}
        <section
          aria-labelledby="recent-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#69756E] dark:text-[#A6B5A3]">
                Live Published Inventory
              </p>
              <h2
                id="recent-heading"
                className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-foreground"
              >
                Recently Added
              </h2>
              <p className="text-sm text-muted-foreground">
                The latest approved properties for sale across free and paid seller plans.
              </p>
            </div>
            <Link
              href="/explore?sort=newest"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14251D] dark:text-[#D8B66A] hover:underline"
            >
              <span>See all recent listings</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {recentProperties.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {recentProperties.map((property) => (
                <PropertyCard key={property.id} property={property} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-card p-8 sm:p-10 text-center space-y-3">
              <Building2 className="w-8 h-8 mx-auto text-[#69756E] dark:text-[#A6B5A3]" />
              <h3 className="font-editorial text-xl font-medium text-foreground">
                No published properties available yet
              </h3>
              <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                We only display real, approved listings from property owners and sellers. Be the
                first to publish a listing using your Free First Listing entitlement.
              </p>
              <div className="pt-2">
                <Link
                  href="/dashboard/listings/new"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] hover:opacity-90 transition-opacity"
                >
                  <span>List Your Property</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* 6. How AcreDesk Works (Buyer 6-step & Seller 8-step journeys) */}
        <section
          aria-labelledby="how-it-works-heading"
          className="border-y border-border bg-card/60"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#69756E] dark:text-[#A6B5A3]">
                  Clear End-to-End Workflows
                </p>
                <h2
                  id="how-it-works-heading"
                  className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-foreground"
                >
                  How AcreDesk Works
                </h2>
                <p className="text-sm text-muted-foreground">
                  One unified account supports both buying and selling—with transparent steps at
                  every stage.
                </p>
              </div>
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14251D] dark:text-[#D8B66A] hover:underline shrink-0"
              >
                <span>Full walkthrough</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Buyer Journey (6 steps) */}
              <div className="rounded-2xl border border-border bg-background p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between gap-2 border-b border-border pb-4">
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] text-[11px] font-semibold uppercase tracking-wider">
                      Buyer Journey
                    </span>
                    <h3 className="font-editorial text-xl font-medium text-foreground mt-2">
                      6 Steps to Discover &amp; Enquire
                    </h3>
                  </div>
                  <Compass className="w-6 h-6 text-[#14251D] dark:text-[#D8B66A]" />
                </div>

                <ol className="space-y-4">
                  {BUYER_STEPS.map((item) => (
                    <li key={item.step} className="flex items-start gap-3.5">
                      <span className="w-7 h-7 rounded-lg bg-secondary text-secondary-foreground font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {item.step}
                      </span>
                      <div>
                        <h4 className="text-sm font-semibold text-foreground">{item.title}</h4>
                        <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Seller Journey (8 steps) */}
              <div className="rounded-2xl border border-border bg-background p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between gap-2 border-b border-border pb-4">
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] text-[11px] font-semibold uppercase tracking-wider">
                      Seller Journey
                    </span>
                    <h3 className="font-editorial text-xl font-medium text-foreground mt-2">
                      8 Steps to List &amp; Connect
                    </h3>
                  </div>
                  <Layers className="w-6 h-6 text-[#14251D] dark:text-[#D8B66A]" />
                </div>

                <ol className="space-y-3.5">
                  {SELLER_STEPS.map((item) => (
                    <li key={item.step} className="flex items-start gap-3.5">
                      <span className="w-7 h-7 rounded-lg bg-secondary text-secondary-foreground font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {item.step}
                      </span>
                      <div>
                        <h4 className="text-sm font-semibold text-foreground">{item.title}</h4>
                        <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Why AcreDesk */}
        <section
          aria-labelledby="why-acredesk-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8"
        >
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#69756E] dark:text-[#A6B5A3]">
              Platform Capabilities
            </p>
            <h2
              id="why-acredesk-heading"
              className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-foreground"
            >
              Why AcreDesk
            </h2>
            <p className="text-sm text-muted-foreground">
              Built around structured data, honest verification boundaries, and direct buyer–seller
              communication—without inflated claims.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {WHY_ACREDESK_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-border bg-card p-6 space-y-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center text-[#14251D] dark:text-[#D8B66A]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground">{pillar.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 8. Pricing Preview */}
        <section
          aria-labelledby="pricing-preview-heading"
          className="border-y border-border bg-secondary/40"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#69756E] dark:text-[#A6B5A3]">
                  Transparent INR Plans
                </p>
                <h2
                  id="pricing-preview-heading"
                  className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-foreground"
                >
                  Pricing Preview
                </h2>
                <p className="text-sm text-muted-foreground">
                  Start with your one-time lifetime Free First Listing entitlement, or upgrade when
                  you need multiple concurrent active listings.
                </p>
              </div>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14251D] dark:text-[#D8B66A] hover:underline shrink-0"
              >
                <span>Compare full plan details</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {plans.map((plan) => {
                const isHighlighted = plan.slug === "seller_plus";
                return (
                  <div
                    key={plan.id}
                    className={`rounded-2xl border p-6 sm:p-7 flex flex-col justify-between space-y-6 bg-card ${
                      isHighlighted
                        ? "border-[#14251D] dark:border-[#D8B66A] shadow-md"
                        : "border-border"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-editorial text-2xl font-medium text-foreground">
                          {plan.name}
                        </h3>
                        {isHighlighted && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#D8B66A] text-[#101714] text-[11px] font-semibold">
                            Popular
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-bold text-foreground">
                          {formatPlanPrice(plan)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatPlanInterval(plan)}
                        </span>
                      </div>
                      {plan.description && (
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {plan.description}
                        </p>
                      )}
                      <ul className="pt-3 border-t border-border space-y-2 text-xs text-foreground">
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0" />
                          <span>
                            Up to <strong>{plan.active_listing_limit}</strong> concurrent active{" "}
                            {plan.active_listing_limit === 1 ? "listing" : "listings"}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0" />
                          <span>
                            {plan.featured_credits > 0
                              ? `${plan.featured_credits} featured promotion ${plan.featured_credits === 1 ? "credit" : "credits"} / month`
                              : "Optional paid promotions available"}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0" />
                          <span>
                            {plan.slug === "free"
                              ? "Uses your 1-time lifetime free listing grant"
                              : "Drafts, archived & sold listings never consume slots"}
                          </span>
                        </li>
                      </ul>
                    </div>

                    <Link
                      href="/pricing"
                      className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                        isHighlighted
                          ? "bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] hover:opacity-90"
                          : "border border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      <span>View {plan.name} Plan</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-border bg-card p-4 sm:p-5 text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">
                One-time Free Entitlement vs. Concurrent Active Allowance:
              </strong>{" "}
              Your Free First Listing entitlement is granted once per eligible member and consumed
              on your first non-draft submission. Archiving, editing, or marking that listing as
              sold does not reset the lifetime free grant. Paid plans expand your{" "}
              <em>concurrent active</em> listing capacity (listings in pending review or published
              status).
            </div>
          </div>
        </section>

        {/* 9. Trust & Transparency */}
        <section
          aria-labelledby="trust-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#69756E] dark:text-[#A6B5A3]">
                Marketplace Governance
              </p>
              <h2
                id="trust-heading"
                className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-foreground"
              >
                Trust &amp; Transparency
              </h2>
              <p className="text-sm text-muted-foreground">
                How we moderate listings, define verification boundaries, and protect user privacy.
              </p>
            </div>
            <Link
              href="/legal"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14251D] dark:text-[#D8B66A] hover:underline shrink-0"
            >
              <span>Visit Legal &amp; User Rights Centre</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TRUST_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-border bg-card p-5 space-y-2.5"
                >
                  <Icon className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
                  <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 10. FAQ */}
        <section
          aria-labelledby="faq-heading"
          className="border-t border-border bg-secondary/30"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8">
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#69756E] dark:text-[#A6B5A3]">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Answers &amp; Policies</span>
              </div>
              <h2
                id="faq-heading"
                className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight text-foreground"
              >
                Frequently Asked Questions
              </h2>
              <p className="text-sm text-muted-foreground">
                Key details on buying, selling, free entitlements, subscriptions, verification, and
                reporting.
              </p>
            </div>

            <FaqAccordion />
          </div>
        </section>
      </main>
    </div>
  );
}
