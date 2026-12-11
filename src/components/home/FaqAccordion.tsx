"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Accessible Interactive FAQ Accordion covering buyer, seller,
 * subscription, verification, privacy, and reporting topics.
 */

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const LANDING_FAQ_ITEMS: FaqItem[] = [
  {
    id: "buyer-search-enquiry",
    question: "How do I search and enquire about properties as a buyer?",
    answer:
      "Browse published properties for sale using the Explore page filters for location, category, and INR budget. On any listing, you can review available specs and verification records, save or compare properties, and send a direct enquiry or site-visit request to the seller through your AcreDesk account.",
  },
  {
    id: "sales-only-scope",
    question: "Are listings on AcreDesk for property sales only?",
    answer:
      "Yes. At launch, AcreDesk is focused exclusively on property sales across India—covering houses, villas, apartments, residential plots, agricultural land, and commercial properties. Rental workflows are disabled until dedicated rental support is introduced.",
  },
  {
    id: "free-first-listing",
    question: "How does the Free First Listing entitlement work?",
    answer:
      "Every eligible new member receives a one-time lifetime Free First Listing entitlement. It is consumed when you submit your first non-draft property for review and allows you to keep 1 active listing live on the Free plan at ₹0. Editing, archiving, marking a property as sold, or deleting it does not reset or grant a second free lifetime listing.",
  },
  {
    id: "entitlement-vs-allowance",
    question: "What is the difference between the lifetime free entitlement and concurrent active allowance?",
    answer:
      "The lifetime free entitlement is a one-time grant for your first property submission without a paid plan. Your concurrent active listing allowance (1 on Free, 5 on Seller Plus, 25 on Seller Pro) controls how many listings can be in pending review or published status at the same time. Drafts, archived, and sold properties do not count against concurrent active capacity.",
  },
  {
    id: "subscription-expiry",
    question: "What happens if my Seller Plus or Seller Pro subscription expires?",
    answer:
      "Your existing listings, photos, enquiries, and verification records are never deleted on expiry. After a grace period, if your active listings exceed your downgraded plan's concurrent allowance, your account enters an over-limit state that pauses new submissions and re-publishing until you renew or archive excess active listings.",
  },
  {
    id: "verification-scope",
    question: "What does a Verified badge mean, and what does it not guarantee?",
    answer:
      "A Verified badge appears only when specific checks—such as location pin, photo authenticity, RERA number, or submitted ownership document review—have been completed and recorded by our team. It does not constitute legal title insurance, an ownership guarantee, or a substitute for independent legal and physical due diligence by the buyer.",
  },
  {
    id: "privacy-and-documents",
    question: "How are my private ownership documents and contact details protected?",
    answer:
      "Private ownership documents, internal moderation notes, and reviewer identifiers are strictly excluded from all public property queries. Your phone number, email, WhatsApp, and profile location are only displayed publicly if you explicitly opt in via your profile visibility settings.",
  },
  {
    id: "promotions-and-featured",
    question: "How do Featured, Priority, and Spotlight promotions work?",
    answer:
      "Sellers can boost published listings using active promotion windows (Featured, Priority, or Spotlight). Featured placements on the landing page and search results are driven strictly by active, non-expired promotion records rather than arbitrary flags.",
  },
  {
    id: "manage-listing-lifecycle",
    question: "Can I edit, archive, or mark my property listing as sold?",
    answer:
      "Yes. From your Seller Dashboard you can edit listing details, preview how buyers see your property, archive listings you want to pause, or mark a property as sold once a transaction concludes.",
  },
  {
    id: "reporting-listings",
    question: "How do I report a suspicious, misleading, or duplicate listing?",
    answer:
      "Every listing and our Legal & User Rights Centre provides a reporting pathway to flag inaccurate pricing, misleading photos, unauthorized representation, or suspected fraud. Reports are logged for moderator review and action.",
  },
];

export function FaqAccordion({ items = LANDING_FAQ_ITEMS }: { items?: FaqItem[] }) {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  return (
    <div className="divide-y divide-border rounded-2xl border border-border bg-card overflow-hidden">
      {items.map((item) => {
        const isOpen = openId === item.id;
        const panelId = `faq-panel-${item.id}`;
        const buttonId = `faq-button-${item.id}`;

        return (
          <div key={item.id} className="transition-colors">
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 text-left hover:bg-muted/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <span className="font-medium text-sm sm:text-base text-foreground leading-snug">
                  {item.question}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-muted-foreground transition-transform duration-200 ${
                    isOpen ? "rotate-180 text-[#14251D] dark:text-[#D8B66A]" : ""
                  }`}
                />
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className={isOpen ? "px-5 sm:px-6 pb-5 pt-0.5" : "hidden"}
            >
              <p className="text-sm text-muted-foreground leading-relaxed">{item.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
