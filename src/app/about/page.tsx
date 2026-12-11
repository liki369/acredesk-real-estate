/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public About AcreDesk Page (/about).
 */

import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  ChevronRight,
  Compass,
  FileCheck2,
  Lock,
  Scale,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://acredesk-real-estate.vercel.app";

export const metadata: Metadata = {
  title: "About AcreDesk | India Real Estate Sales Marketplace",
  description:
    "Learn about AcreDesk's mission to connect property buyers and sellers across India with transparent listing records, privacy-first data contracts, and honest verification standards.",
  alternates: { canonical: `${SITE_URL}/about` },
  openGraph: {
    title: "About AcreDesk | India Real Estate Sales Marketplace",
    description:
      "Connect with property buyers and sellers across India with transparent listing records.",
    url: `${SITE_URL}/about`,
    type: "website",
  },
};

const PRINCIPLES = [
  {
    icon: Lock,
    title: "Strict Public Data Boundaries",
    description:
      "Every public route consumes a sanitized data projection. Private ownership documents, internal moderation notes, and non-opted-in contact details are never exposed.",
  },
  {
    icon: FileCheck2,
    title: "Evidence-Backed Verification",
    description:
      "Verification badges appear only when specific checks—such as location pin, photo authenticity, or document review—are completed and recorded.",
  },
  {
    icon: Scale,
    title: "Honest Marketplace Role",
    description:
      "AcreDesk provides discovery, structured listing management, and direct enquiry tools. Buyers and sellers retain full responsibility for independent legal and physical due diligence.",
  },
  {
    icon: Users,
    title: "Unified Buyer & Seller Desk",
    description:
      "One member account supports saving properties, sending enquiries, listing your own property for sale, and tracking responses in one place.",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="flex-1">
        {/* Editorial Hero */}
        <section className="border-b border-border bg-[#14251D] text-[#F5F1E8]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-5">
            <div className="flex items-center gap-2 text-xs text-[#A6B5A3]">
              <Link href="/" className="hover:text-[#F5F1E8] transition-colors">
                Home
              </Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-[#F5F1E8] font-medium">About AcreDesk</span>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D8B66A]/40 bg-[#101714]/40 text-[#D8B66A] text-xs font-semibold uppercase tracking-wider">
              <Building2 className="w-3.5 h-3.5" />
              <span>Every plot and property, held on one desk</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-5xl font-medium tracking-tight leading-tight">
              A calmer, more transparent marketplace for property sales in India.
            </h1>

            <p className="text-sm sm:text-base text-[#A6B5A3] max-w-2xl leading-relaxed">
              AcreDesk is built for property owners, buyers, and boutique representatives who value
              accurate records, privacy-respecting communication, and clear expectations over
              inflated claims.
            </p>
          </div>
        </section>

        {/* Mission & Scope */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 py-14 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
            <div className="space-y-4">
              <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-foreground">
                Why we built AcreDesk
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Real estate discovery often suffers from duplicate listings, unverified claims, and
                opaque contact sharing. AcreDesk focuses exclusively on property sales across India
                in INR (&#8377;)—from independent houses, villas, and apartments to residential
                plots, agricultural land, and commercial assets.
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Instead of fabricating social proof or making blanket title guarantees, we publish
                only real, approved listings and record individual verification checks transparently.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#14251D] dark:text-[#D8B66A]">
                <ShieldCheck className="w-4 h-4" />
                <span>Who AcreDesk Serves</span>
              </div>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <Compass className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-foreground">Property Buyers:</strong> Search sales
                    inventory, compare specifications, and enquire directly with sellers.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Building2 className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-foreground">Individual Owners:</strong> Publish your
                    first listing at &#8377;0 with your lifetime Free First Listing entitlement.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Users className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-foreground">Boutique Agents &amp; Brokerages:</strong>{" "}
                    Manage multiple concurrent listings and enquiries with Seller Plus and Seller
                    Pro plans.
                  </span>
                </li>
              </ul>
            </div>
          </div>

          {/* Core Principles */}
          <div className="space-y-6 pt-4">
            <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-foreground">
              Operating Principles
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {PRINCIPLES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-border bg-card p-6 space-y-2.5"
                  >
                    <Icon className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
                    <h3 className="text-base font-semibold text-foreground">{item.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CTA Band */}
          <div className="rounded-2xl border border-border bg-secondary/50 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-editorial text-xl font-medium text-foreground">
                Ready to explore or list a property?
              </h3>
              <p className="text-sm text-muted-foreground">
                Browse live sales listings or review our step-by-step buyer and seller workflows.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/explore"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] hover:opacity-90 transition-opacity"
              >
                <span>Explore Properties</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-border bg-card text-foreground hover:bg-muted transition-colors"
              >
                <span>How It Works</span>
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
