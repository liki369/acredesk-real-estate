"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Proprietary Footer & Legal Navigation System.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Scale, Compass, Shield, LifeBuoy } from "lucide-react";

const MARKETPLACE_LINKS = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore Properties" },
  { href: "/dashboard/listings/new", label: "Sell Property" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/pricing", label: "Pricing & Plans" },
  { href: "/about", label: "About AcreDesk" },
  { href: "/saved", label: "Saved Properties" },
  { href: "/contact", label: "Contact Desk" },
] as const;

const LEGAL_CORE_LINKS = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/legal/cookies", label: "Cookie Policy" },
  { href: "/legal/listing-guidelines", label: "Listing Guidelines" },
  { href: "/legal/verification-policy", label: "Verification Policy" },
  { href: "/legal/intellectual-property", label: "Intellectual Property" },
  { href: "/legal/anti-scraping", label: "Anti-Scraping Policy" },
  { href: "/legal/accessibility", label: "Accessibility Statement" },
] as const;

const RIGHTS_AND_COMMERCE_LINKS = [
  { href: "/legal/buyer-advisory", label: "Buyer Advisory" },
  { href: "/legal/seller-responsibilities", label: "Seller Responsibilities" },
  { href: "/legal/anti-fraud", label: "Anti-Fraud & Safety" },
  { href: "/legal/rera-compliance", label: "RERA & Compliance" },
  { href: "/legal/refund-policy", label: "Payment & Refund Policy" },
  { href: "/legal/subscription-terms", label: "Subscription Terms" },
  { href: "/legal/promotions-policy", label: "Promoted Listings Policy" },
  { href: "/legal/grievance-redressal", label: "Grievance Redressal" },
] as const;

export function Footer() {
  const pathname = usePathname();
  const isConsole =
    pathname?.startsWith("/dashboard") ||
    pathname?.startsWith("/admin/dashboard") ||
    pathname?.startsWith("/admin/inventory");

  if (isConsole) {
    return null;
  }

  return (
    <footer className="w-full border-t border-border bg-card text-foreground transition-colors mt-auto pb-20 md:pb-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 mb-12">
          {/* Brand & Mission */}
          <div className="lg:col-span-4 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5 group select-none">
              <div className="w-8 h-8 bg-[#14251D] dark:bg-[#D8B66A] rounded-md flex items-center justify-center relative transition-transform group-hover:scale-105">
                <div className="w-4 h-4 border-[2px] border-[#F5F1E8] dark:border-[#101714] rounded-[2px] absolute top-1.5 left-1.5 border-r-0 border-b-0" />
                <div className="w-4 h-4 border-[2px] border-[#F5F1E8] dark:border-[#101714] rounded-[2px] absolute bottom-1.5 right-1.5 border-l-0 border-t-0" />
                <div className="w-1.5 h-1.5 bg-[#D8B66A] dark:bg-[#101714] absolute rounded-[1px]" />
              </div>
              <div className="font-semibold text-xl tracking-tight text-foreground">
                Acre<span className="text-[#14251D] dark:text-[#D8B66A]">Desk</span>
                <span className="text-[10px] align-super text-muted-foreground ml-1 font-mono font-normal">
                  TM
                </span>
              </div>
            </Link>

            <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
              Every plot and property, held on one desk. An editorial real estate marketplace
              connecting property buyers and sellers across India with transparent listing records.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
              <Link
                href="/legal/verification-policy"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-secondary text-secondary-foreground font-medium hover:bg-accent transition-colors"
              >
                <Shield className="w-3.5 h-3.5 text-[#14251D] dark:text-[#D8B66A]" />
                <span>Verification Standards</span>
              </Link>
              <Link
                href="/legal/grievance-redressal"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-secondary text-secondary-foreground font-medium hover:bg-accent transition-colors"
              >
                <LifeBuoy className="w-3.5 h-3.5 text-[#14251D] dark:text-[#D8B66A]" />
                <span>User Rights Centre</span>
              </Link>
            </div>
          </div>

          {/* Marketplace Navigation */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#14251D] dark:text-[#D8B66A]" />
              Marketplace
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {MARKETPLACE_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-foreground transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal & Platform Policies (Pages 1–8) */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-[#14251D] dark:text-[#D8B66A]" />
              Legal &amp; Policies
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {LEGAL_CORE_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-foreground transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* User Rights, Compliance & Commerce (Pages 9–16) */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#14251D] dark:text-[#D8B66A]" />
              User Rights &amp; Compliance
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {RIGHTS_AND_COMMERCE_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-foreground transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Legal Disclaimer & Formal Copyright */}
        <div className="border-t border-border pt-8 space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">
              &copy; 2026 AcreDesk&trade;. All Rights Reserved.
            </p>
            <p className="text-[11px] text-muted-foreground">
              AcreDesk&trade; and the monogram mark are proprietary trademarks.
            </p>
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Property details, pricing, and availability are provided by listing owners and
            representatives. Verification badges appear only where specific checks have been
            completed and recorded; buyers are advised to conduct independent legal and physical
            due diligence prior to any transaction. Unauthorized copying, crawling, automated
            scraping, or reproduction of platform data is strictly prohibited.
          </p>
        </div>
      </div>
    </footer>
  );
}
