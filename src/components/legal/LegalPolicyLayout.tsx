/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Shared Editorial Legal Policy Page Layout.
 */

import React from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Scale, ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PLATFORM_DISCLAIMER, type LegalPolicyDefinition } from "@/lib/legal/policies";

export function LegalPolicyLayout({ policy }: { policy: LegalPolicyDefinition }) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="flex-1">
        <section className="border-b border-border bg-[#14251D] text-[#F5F1E8]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-4">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs text-[#A6B5A3]"
            >
              <Link href="/" className="hover:text-[#F5F1E8] transition-colors">
                Home
              </Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <Link href="/legal" className="hover:text-[#F5F1E8] transition-colors">
                Legal Centre
              </Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-[#F5F1E8] font-medium">{policy.title}</span>
            </nav>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D8B66A]/40 bg-[#101714]/40 text-[#D8B66A] text-xs font-semibold uppercase tracking-wider">
              <Scale className="w-3.5 h-3.5" />
              <span>{policy.eyebrow}</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl font-medium tracking-tight leading-tight">
              {policy.title}
            </h1>

            <p className="text-sm sm:text-base text-[#A6B5A3] leading-relaxed max-w-2xl">
              {policy.summary}
            </p>

            <p className="text-xs text-[#A6B5A3]">Effective Date: {policy.effectiveDate}</p>
          </div>
        </section>

        <article className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 flex items-start gap-3 text-sm">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Discovery Platform &amp; No Title Guarantee Disclaimer
              </p>
              <p className="text-muted-foreground leading-relaxed">{PLATFORM_DISCLAIMER}</p>
            </div>
          </div>

          <div className="space-y-8">
            {policy.sections.map((section) => (
              <section
                key={section.heading}
                className="rounded-2xl border border-border bg-card p-6 space-y-3"
              >
                <h2 className="font-editorial text-xl font-medium text-foreground">
                  {section.heading}
                </h2>
                {section.body.map((paragraph, idx) => (
                  <p key={idx} className="text-sm text-muted-foreground leading-relaxed">
                    {paragraph}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="list-disc list-inside space-y-1.5 text-sm text-muted-foreground pt-1">
                    {section.bullets.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <div className="border-t border-border pt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
            <Link
              href="/legal"
              className="inline-flex items-center gap-2 text-[#14251D] dark:text-[#D8B66A] font-medium hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Legal &amp; User Rights Centre</span>
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] text-xs font-semibold"
            >
              Contact Grievance &amp; Support Desk
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}
