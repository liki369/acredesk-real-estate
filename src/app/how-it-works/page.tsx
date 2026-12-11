/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public How It Works Page (/how-it-works).
 */

import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  Compass,
  FileCheck2,
  HelpCircle,
  Layers,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://acredesk-real-estate.vercel.app";

export const metadata: Metadata = {
  title: "How AcreDesk Works | Buyer & Seller Guide",
  description:
    "Step-by-step guide to buying and selling properties on AcreDesk, including free first listing entitlements, moderation review, and verification scope.",
  alternates: { canonical: `${SITE_URL}/how-it-works` },
  openGraph: {
    title: "How AcreDesk Works | Buyer & Seller Guide",
    description:
      "Step-by-step guide to buying and selling properties on AcreDesk.",
    url: `${SITE_URL}/how-it-works`,
    type: "website",
  },
};

const BUYER_JOURNEY = [
  {
    step: "01",
    title: "Search Published Sales Inventory",
    detail:
      "Use Explore filters for city, locality, property category, and INR price range. AcreDesk is focused on property sales at launch.",
  },
  {
    step: "02",
    title: "Review Specs & Verification Records",
    detail:
      "Inspect photos, area dimensions, and any specific verification checks recorded on the property detail page.",
  },
  {
    step: "03",
    title: "Save & Compare Candidates",
    detail:
      "Bookmark listings to your Saved Properties list and compare key attributes side by side.",
  },
  {
    step: "04",
    title: "Submit an Enquiry or Site Visit Request",
    detail:
      "Contact the seller directly through the structured enquiry form with your preferred visit timing.",
  },
  {
    step: "05",
    title: "Communicate via Your Dashboard",
    detail:
      "Track seller replies, site-visit statuses, and saved searches from your unified member dashboard.",
  },
  {
    step: "06",
    title: "Conduct Independent Due Diligence",
    detail:
      "Before making payments or signing agreements, independently verify title deeds, RERA registration, encumbrances, and physical boundaries.",
  },
] as const;

const SELLER_JOURNEY = [
  {
    step: "01",
    title: "Register & Complete Your Profile",
    detail:
      "Create one unified member account and configure which contact fields (phone, email, WhatsApp, city) are visible publicly.",
  },
  {
    step: "02",
    title: "Check Entitlement or Subscription Capacity",
    detail:
      "Eligible new members receive a one-time lifetime Free First Listing entitlement. Additional concurrent active listings require Seller Plus or Seller Pro.",
  },
  {
    step: "03",
    title: "Complete the Guided Sales Wizard",
    detail:
      "Provide accurate property category, INR pricing, address, locality, and category-specific dimensions.",
  },
  {
    step: "04",
    title: "Upload Authentic Photos & Supporting Docs",
    detail:
      "Upload property photos for buyers and optional ownership documents into private, access-controlled storage.",
  },
  {
    step: "05",
    title: "Moderation & Verification Review",
    detail:
      "Non-draft submissions enter pending review so moderators can check guideline compliance and record any verification checks.",
  },
  {
    step: "06",
    title: "Go Live on AcreDesk",
    detail:
      "Approved listings become visible on Explore and Recently Added using sanitized public DTO projections.",
  },
  {
    step: "07",
    title: "Respond to Buyer Enquiries",
    detail:
      "Manage incoming buyer messages and site-visit requests directly in your Seller Dashboard.",
  },
  {
    step: "08",
    title: "Promote, Archive, or Mark Sold",
    detail:
      "Optionally purchase a promotion window, archive a listing anytime, or mark it sold when the deal closes.",
  },
] as const;

export default function HowItWorksPage() {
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
              <span className="text-[#F5F1E8] font-medium">How It Works</span>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D8B66A]/40 bg-[#101714]/40 text-[#D8B66A] text-xs font-semibold uppercase tracking-wider">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Buyer &amp; Seller Guide</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-5xl font-medium tracking-tight leading-tight">
              How AcreDesk Works
            </h1>

            <p className="text-sm sm:text-base text-[#A6B5A3] max-w-2xl leading-relaxed">
              A clear breakdown of how buyers discover properties, how sellers publish listings, and
              how entitlements, moderation, and verification operate.
            </p>
          </div>
        </section>

        {/* Buyer & Seller Journeys */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Buyer */}
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] text-[11px] font-semibold uppercase tracking-wider">
                    For Buyers
                  </span>
                  <h2 className="font-editorial text-2xl font-medium text-foreground mt-2">
                    6-Step Buying Journey
                  </h2>
                </div>
                <Compass className="w-6 h-6 text-[#14251D] dark:text-[#D8B66A]" />
              </div>

              <ol className="space-y-5">
                {BUYER_JOURNEY.map((item) => (
                  <li key={item.step} className="flex items-start gap-3.5">
                    <span className="w-7 h-7 rounded-lg bg-secondary text-secondary-foreground font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="pt-2">
                <Link
                  href="/explore"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] hover:opacity-90 transition-opacity"
                >
                  <span>Explore Properties</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Seller */}
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] text-[11px] font-semibold uppercase tracking-wider">
                    For Sellers
                  </span>
                  <h2 className="font-editorial text-2xl font-medium text-foreground mt-2">
                    8-Step Selling Journey
                  </h2>
                </div>
                <Layers className="w-6 h-6 text-[#14251D] dark:text-[#D8B66A]" />
              </div>

              <ol className="space-y-4">
                {SELLER_JOURNEY.map((item) => (
                  <li key={item.step} className="flex items-start gap-3.5">
                    <span className="w-7 h-7 rounded-lg bg-secondary text-secondary-foreground font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="pt-2">
                <Link
                  href="/dashboard/listings/new"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-border bg-background text-foreground hover:bg-muted transition-colors"
                >
                  <span>List Your Property</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Entitlement & Verification Explainer */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-border bg-card p-6 space-y-2.5">
              <Tag className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
              <h3 className="text-base font-semibold text-foreground">
                One-Time Free Entitlement
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Your Free First Listing grant is consumed when you submit your first non-draft
                property. Archiving or marking it sold does not unlock a second free lifetime slot.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 space-y-2.5">
              <ShieldCheck className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
              <h3 className="text-base font-semibold text-foreground">
                Moderation Before Publication
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Listings undergo review before going live so buyers see structured, readable
                information rather than spam or duplicate entries.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 space-y-2.5">
              <FileCheck2 className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
              <h3 className="text-base font-semibold text-foreground">
                Granular Verification Scope
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Verification checks reflect specific completed reviews only. Buyers should always
                perform independent legal and physical due diligence.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
