/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Legal & User Rights Centre Index (/legal).
 */

import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  FileText,
  LifeBuoy,
  Lock,
  Scale,
  Shield,
  ShieldCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://acredesk-real-estate.vercel.app";

export const metadata: Metadata = {
  title: "Legal & User Rights Centre | AcreDesk™",
  description:
    "Access AcreDesk's Terms of Service, Privacy Policy, verification standards, buyer advisory, seller responsibilities, and grievance redressal resources.",
  alternates: { canonical: `${SITE_URL}/legal` },
  openGraph: {
    title: "Legal & User Rights Centre | AcreDesk™",
    description:
      "Access AcreDesk's Terms of Service, Privacy Policy, verification standards, and user rights policies.",
    url: `${SITE_URL}/legal`,
    type: "website",
  },
};

const CORE_LIVE_PAGES = [
  {
    href: "/terms",
    title: "Terms of Service",
    description: "Platform usage terms, account responsibilities, and intellectual property rights.",
    status: "Live",
  },
  {
    href: "/privacy",
    title: "Privacy Policy",
    description:
      "How personal data, private documents, and opted-in contact visibility are protected.",
    status: "Live",
  },
  {
    href: "/contact",
    title: "Contact & Grievance Desk",
    description: "Reach the AcreDesk team for support, listing reports, or compliance enquiries.",
    status: "Live",
  },
] as const;

const POLICY_DIRECTORY = [
  { href: "/legal/cookies", label: "Cookie Policy" },
  { href: "/legal/listing-guidelines", label: "Listing Guidelines" },
  { href: "/legal/verification-policy", label: "Verification Policy" },
  { href: "/legal/intellectual-property", label: "Intellectual Property" },
  { href: "/legal/anti-scraping", label: "Anti-Scraping Policy" },
  { href: "/legal/accessibility", label: "Accessibility Statement" },
  { href: "/legal/buyer-advisory", label: "Buyer Advisory" },
  { href: "/legal/seller-responsibilities", label: "Seller Responsibilities" },
  { href: "/legal/anti-fraud", label: "Anti-Fraud & Safety" },
  { href: "/legal/rera-compliance", label: "RERA & Compliance" },
  { href: "/legal/refund-policy", label: "Payment & Refund Policy" },
  { href: "/legal/subscription-terms", label: "Subscription Terms" },
  { href: "/legal/promotions-policy", label: "Promoted Listings Policy" },
  { href: "/legal/grievance-redressal", label: "Grievance Redressal" },
] as const;

export default function LegalCentrePage() {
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
              <span className="text-[#F5F1E8] font-medium">Legal &amp; User Rights Centre</span>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D8B66A]/40 bg-[#101714]/40 text-[#D8B66A] text-xs font-semibold uppercase tracking-wider">
              <Scale className="w-3.5 h-3.5" />
              <span>Governance &amp; Transparency</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-5xl font-medium tracking-tight leading-tight">
              Legal &amp; User Rights Centre
            </h1>

            <p className="text-sm sm:text-base text-[#A6B5A3] max-w-2xl leading-relaxed">
              Central directory for AcreDesk&apos;s platform agreements, privacy protections,
              verification boundaries, and buyer/seller responsibilities.
            </p>
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 sm:px-6 py-14 space-y-12">
          {/* Core Live Documents */}
          <div className="space-y-4">
            <h2 className="font-editorial text-2xl font-medium text-foreground">
              Core Platform Agreements
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {CORE_LIVE_PAGES.map((doc) => (
                <Link
                  key={doc.href}
                  href={doc.href}
                  className="group rounded-2xl border border-border bg-card p-6 space-y-3 hover:border-[#14251D]/50 dark:hover:border-[#D8B66A]/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <FileText className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
                    <span className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground text-[11px] font-semibold">
                      {doc.status}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-foreground group-hover:underline">
                    {doc.title}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{doc.description}</p>
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#14251D] dark:text-[#D8B66A]">
                    <span>Read document</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Specialized Policy Directory */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="font-editorial text-2xl font-medium text-foreground">
                  Marketplace Policies &amp; Advisories
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Dedicated policy pages for compliance, verification, subscriptions, and user
                  rights.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Shield className="w-3.5 h-3.5 text-[#14251D] dark:text-[#D8B66A]" />
                <span>14 specialized policy routes</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {POLICY_DIRECTORY.map((policy) => (
                <Link
                  key={policy.href}
                  href={policy.href}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium text-foreground hover:bg-muted/60 transition-colors"
                >
                  <span>{policy.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                </Link>
              ))}
            </div>
          </div>

          {/* Key Disclaimers Summary */}
          <div className="rounded-2xl border border-border bg-secondary/40 p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
              <span>Important Marketplace Disclosures</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-muted-foreground leading-relaxed">
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                <p>
                  <strong className="text-foreground">Privacy &amp; Document Isolation:</strong>{" "}
                  Ownership documents uploaded for review are stored in private access-controlled
                  buckets and are never exposed on public property routes.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <LifeBuoy className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0 mt-0.5" />
                <p>
                  <strong className="text-foreground">Independent Due Diligence:</strong>{" "}
                  Verification badges indicate only specific recorded checks. Buyers should obtain
                  independent legal and RERA counsel before any transaction.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
