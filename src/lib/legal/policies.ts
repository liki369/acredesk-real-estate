/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Central Policy Content Registry for AcreDesk Legal & User Rights Centre.
 * Matches actual platform behavior and avoids unverified regulatory claims.
 */

export const PLATFORM_DISCLAIMER =
  "AcreDesk is an online property discovery and listing marketplace. AcreDesk is not a party to any real estate transaction, does not hold escrow or earnest funds, does not provide legal or title opinions, and does not guarantee property title, ownership, valuation, or regulatory status. Buyers and sellers are solely responsible for independent legal, physical, and financial due diligence.";

export interface PolicySection {
  heading: string;
  body: string[];
  bullets?: string[];
}

export interface LegalPolicyDefinition {
  slug: string;
  title: string;
  eyebrow: string;
  effectiveDate: string;
  summary: string;
  sections: PolicySection[];
}

export const LEGAL_POLICIES: Record<string, LegalPolicyDefinition> = {
  cookies: {
    slug: "cookies",
    title: "Cookie & Local Storage Policy",
    eyebrow: "Privacy & Session Storage",
    effectiveDate: "December 2026",
    summary:
      "How AcreDesk uses essential authentication cookies, theme preferences, and browser storage for shortlists and comparisons.",
    sections: [
      {
        heading: "1. Essential Authentication Cookies",
        body: [
          "AcreDesk uses strictly necessary session cookies managed through Supabase Auth to keep signed-in members authenticated across /dashboard and /admin routes and to protect server actions from unauthorized access.",
        ],
      },
      {
        heading: "2. Functional Browser Storage (acredesk_saved & acredesk_compare)",
        body: [
          "For guest convenience, AcreDesk stores your shortlisted property IDs in localStorage under `acredesk_saved` and comparison selections (up to 4 properties) under `acredesk_compare`.",
          "When you sign in and visit your dashboard, these local selections can be synced to your account in `property_favorites` and `property_comparisons`.",
        ],
        bullets: [
          "Theme preference (light Warm Ivory / dark Deep Charcoal) is stored locally.",
          "AcreDesk does not sell browsing telemetry to third-party ad networks.",
        ],
      },
    ],
  },
  "listing-guidelines": {
    slug: "listing-guidelines",
    title: "Listing Guidelines & Content Standards",
    eyebrow: "Marketplace Rules",
    effectiveDate: "December 2026",
    summary:
      "Eligibility, sales-only launch scope, media requirements, and moderation rules for publishing properties on AcreDesk.",
    sections: [
      {
        heading: "1. Sales-Only Launch Scope (INR)",
        body: [
          "At launch, AcreDesk supports property sales only (`transaction_type = 'sale'`) priced in Indian Rupees (INR / ₹). Rental listings are disabled and may not be submitted until rental workflows are formally launched.",
        ],
      },
      {
        heading: "2. Accurate Specifications & Authentic Media",
        body: [
          "Sellers must provide truthful pricing, accurate location details, genuine photographs, and honest property specifications.",
        ],
        bullets: [
          "Images must meet platform format (JPEG, PNG, WebP), dimension, and size (max 5 MB) requirements.",
          "Private ownership documents uploaded for moderation are stored in private storage and never displayed publicly.",
          "Duplicate, misleading, or off-platform spam listings may be rejected or suspended.",
        ],
      },
      {
        heading: "3. Free First Listing & Concurrent Capacity",
        body: [
          "Eligible members receive one lifetime free first-listing entitlement, consumed upon first non-draft submission. Archiving, editing, or marking a listing as sold does not reset the lifetime free entitlement.",
        ],
      },
    ],
  },
  "verification-policy": {
    slug: "verification-policy",
    title: "Verification Policy & Boundaries",
    eyebrow: "Trust & Transparency",
    effectiveDate: "December 2026",
    summary:
      "What AcreDesk's granular verification checks cover — and what they explicitly do not guarantee.",
    sections: [
      {
        heading: "1. Granular Verification Checks",
        body: [
          "AcreDesk records check-level review statuses in `property_verification_records` across specific review areas such as ownership document review, location pin check, photo authenticity, RERA reference check, and physical inspection where applicable.",
        ],
        bullets: [
          "Only checks explicitly marked `verified` by an authorized reviewer appear on public listing pages.",
          "Private supporting documents and internal moderation notes are strictly excluded from public views.",
        ],
      },
      {
        heading: "2. No Title Guarantee or Legal Opinion",
        body: [
          "Platform verification checks are preliminary administrative reviews of submitted materials and do not constitute title insurance, a legal title search, government certification, or a guarantee of encumbrance-free ownership.",
        ],
      },
    ],
  },
  "intellectual-property": {
    slug: "intellectual-property",
    title: "Intellectual Property Policy",
    eyebrow: "Copyright & Trademarks",
    effectiveDate: "December 2026",
    summary:
      "Ownership of AcreDesk platform assets, user-submitted listing media licenses, and infringement reporting.",
    sections: [
      {
        heading: "1. Platform Ownership",
        body: [
          "© 2026 AcreDesk™. All Rights Reserved. The AcreDesk name, monogram mark, editorial design system, source code, and database architecture are proprietary to AcreDesk.",
        ],
      },
      {
        heading: "2. Seller Content & License",
        body: [
          "Sellers retain ownership of photographs and descriptions they upload, and represent that they hold all necessary rights to publish them. By submitting a listing, you grant AcreDesk a non-exclusive license to display and format that content on the marketplace.",
        ],
      },
    ],
  },
  "anti-scraping": {
    slug: "anti-scraping",
    title: "Anti-Scraping & Automated Access Policy",
    eyebrow: "Platform Security",
    effectiveDate: "December 2026",
    summary:
      "Restrictions on automated crawling, data harvesting, and unauthorized AI dataset ingestion.",
    sections: [
      {
        heading: "1. Prohibited Automated Extraction",
        body: [
          "Automated scraping, bulk harvesting of property listings, bypassing rate limits, or extracting seller contact details without authorization is strictly prohibited.",
        ],
        bullets: [
          "Standard search engine indexing is governed by `/robots.txt`, which disallows `/dashboard/`, `/admin/`, and `/api/`.",
          "Automated AI training crawlers are disallowed via `robots.txt` directives.",
        ],
      },
    ],
  },
  accessibility: {
    slug: "accessibility",
    title: "Accessibility Statement",
    eyebrow: "Inclusive Design",
    effectiveDate: "December 2026",
    summary:
      "AcreDesk's ongoing commitment to keyboard navigation, readable contrast, and mobile usability.",
    sections: [
      {
        heading: "1. Design & Navigation Standards",
        body: [
          "AcreDesk is built with semantic HTML landmarks, keyboard-accessible interactive controls, high-contrast Warm Ivory and Deep Charcoal themes, and responsive mobile layouts.",
          "If you encounter an accessibility barrier on any page, please report it through the Contact Desk so we can address it promptly.",
        ],
      },
    ],
  },
  "buyer-advisory": {
    slug: "buyer-advisory",
    title: "Buyer Advisory & Due Diligence Guidelines",
    eyebrow: "Buyer Protection",
    effectiveDate: "December 2026",
    summary:
      "Essential precautions for property buyers evaluating listings, scheduling site visits, and conducting independent legal verification.",
    sections: [
      {
        heading: "1. Independent Legal & Title Verification",
        body: [
          "Before paying any booking amount, token advance, or consideration, buyers should engage an independent property lawyer to inspect original title deeds, encumbrance certificates, tax receipts, and local authority approvals.",
        ],
      },
      {
        heading: "2. Safe Site Visits & Payments",
        body: [
          "Verify the identity and authority of the seller or authorized representative during physical site visits. Never transfer funds to unverified personal accounts based solely on online chat messages.",
        ],
      },
    ],
  },
  "seller-responsibilities": {
    slug: "seller-responsibilities",
    title: "Seller Responsibilities & Guidelines",
    eyebrow: "Seller Standards",
    effectiveDate: "December 2026",
    summary:
      "Obligations for property owners, builders, and brokers listing properties for sale on AcreDesk.",
    sections: [
      {
        heading: "1. Authority to Sell & Truthful Disclosures",
        body: [
          "You must be the legal owner or hold valid written authorization from the owner to list a property for sale on AcreDesk.",
        ],
        bullets: [
          "Disclose accurate area measurements, pricing in INR, and known encumbrances or pending approvals.",
          "Promptly mark listings as `sold` or `archived` once a property is no longer available.",
          "Respond professionally to buyer enquiries and respect privacy settings.",
        ],
      },
    ],
  },
  "anti-fraud": {
    slug: "anti-fraud",
    title: "Anti-Fraud, Reporting & Safety Policy",
    eyebrow: "Marketplace Integrity",
    effectiveDate: "December 2026",
    summary:
      "How AcreDesk handles suspicious listing reports, moderation reviews, and account enforcement.",
    sections: [
      {
        heading: "1. Reporting Suspicious Listings",
        body: [
          "Any visitor or member can report a listing for suspected fraud, already-sold status, wrong pricing, spam, or offensive content using the Report action on property detail pages.",
        ],
      },
      {
        heading: "2. Moderation & Enforcement",
        body: [
          "Reported listings are queued for administrator review (`property_reports`) with actions logged in `admin_audit_logs`. AcreDesk may suspend listings or restrict accounts that violate platform integrity rules.",
        ],
      },
    ],
  },
  "rera-compliance": {
    slug: "rera-compliance",
    title: "RERA & Regulatory Disclosure Policy",
    eyebrow: "Regulatory Disclosures",
    effectiveDate: "December 2026",
    summary:
      "Seller RERA registration disclosure expectations and clear limits on AcreDesk's role.",
    sections: [
      {
        heading: "1. Seller Disclosure Responsibility",
        body: [
          "Where applicable under the Real Estate (Regulation and Development) Act, 2016 (RERA) and state rules, sellers and agents are solely responsible for providing accurate RERA registration numbers and maintaining valid project/agent registrations.",
        ],
      },
      {
        heading: "2. No Platform Regulatory Certification",
        body: [
          "AcreDesk displays seller-provided RERA numbers and any admin-recorded `rera_check` summary for transparency, but AcreDesk does not warrant statutory RERA compliance or act as a regulatory authority. Buyers must verify RERA details directly on the relevant state RERA portal.",
        ],
      },
    ],
  },
  "refund-policy": {
    slug: "refund-policy",
    title: "Payment & Refund Policy",
    eyebrow: "Billing & Commerce",
    effectiveDate: "December 2026",
    summary:
      "Billing currency (INR), payment gateway status, and refund review rules for subscriptions and promotions.",
    sections: [
      {
        heading: "1. Currency & Payment Processing Status",
        body: [
          "All paid plans and promotions on AcreDesk are priced in Indian Rupees (INR / ₹). Live payment checkout remains disabled when payment gateway credentials are not configured.",
        ],
      },
      {
        heading: "2. Refunds & Disputes",
        body: [
          "Duplicate charges or verified technical billing errors are eligible for refund review via `/contact` or the Grievance Desk. Subscription fees for active billing periods or consumed promotion windows are generally non-refundable unless required by applicable law.",
        ],
      },
    ],
  },
  "subscription-terms": {
    slug: "subscription-terms",
    title: "Subscription Terms & Plan Limits",
    eyebrow: "Seller Plans",
    effectiveDate: "December 2026",
    summary:
      "How Free, Seller Plus, and Seller Pro concurrent active listing limits, grace periods, and over-limit states work.",
    sections: [
      {
        heading: "1. Concurrent Active Listing Allowances",
        body: [
          "Plans govern how many concurrent active listings (`pending_review` or `published`) you can maintain at once: Free (1 active slot with lifetime free entitlement), Seller Plus (5 active slots, ₹999/month), and Seller Pro (25 active slots, ₹2,999/month).",
          "Drafts, archived listings, and sold listings do not consume concurrent active capacity.",
        ],
      },
      {
        heading: "2. Expiry, Grace Period & Data Preservation",
        body: [
          "If a paid subscription expires or is cancelled, all existing listings, images, enquiries, and verification records are preserved. After any applicable grace period, accounts exceeding the downgraded active limit enter an over-limit state that blocks new submissions until excess active listings are archived or the plan is renewed.",
        ],
      },
    ],
  },
  "promotions-policy": {
    slug: "promotions-policy",
    title: "Promoted Listings & Spotlight Policy",
    eyebrow: "Sponsored Placement",
    effectiveDate: "December 2026",
    summary:
      "Rules governing Featured, Priority, and Spotlight listing placements and transparent labeling.",
    sections: [
      {
        heading: "1. Authoritative Promotion Windows",
        body: [
          "Promoted placements are governed strictly by active `property_promotions` records with defined start and expiry timestamps. Expired promotions automatically revert to standard ordering.",
        ],
      },
      {
        heading: "2. Transparent Labeling & Moderation",
        body: [
          "Promoted listings are clearly badged (e.g., Featured, Priority, Spotlight) and remain subject to all listing guidelines and moderation checks. Promotion does not imply title verification.",
        ],
      },
    ],
  },
  "grievance-redressal": {
    slug: "grievance-redressal",
    title: "Grievance Redressal, Data Rights & Dispute Policy",
    eyebrow: "User Rights & Support",
    effectiveDate: "December 2026",
    summary:
      "How to submit complaints, request data access or deletion, and resolve platform disputes.",
    sections: [
      {
        heading: "1. Data Access, Correction & Account Requests",
        body: [
          "Members can update profile visibility settings, notification preferences, and personal details directly in `/dashboard/profile`, `/dashboard/notifications`, and `/dashboard/settings`.",
          "To request data export, correction, or account deletion assistance, contact the AcreDesk Grievance Desk via `/contact`.",
        ],
      },
      {
        heading: "2. Grievance & Dispute Resolution",
        body: [
          "Complaints regarding listings, moderation decisions, billing, or privacy can be submitted through `/contact`. AcreDesk aims to acknowledge complaints promptly and investigate in good faith.",
          "Disputes between buyers and sellers regarding underlying property transactions must be resolved directly between the transacting parties.",
        ],
      },
    ],
  },
};

/**
 * Maps alternate policy slugs requested in Phase 15 task specs to their canonical policy definitions
 * so both Footer/Phase-4 routes and alternate slugs resolve cleanly without duplication.
 */
export const POLICY_ALIAS_MAP: Record<string, string> = {
  "listing-policy": "listing-guidelines",
  "buyer-guidelines": "buyer-advisory",
  "seller-guidelines": "seller-responsibilities",
  "ip-policy": "intellectual-property",
  "dispute-policy": "anti-fraud",
  "data-rights": "grievance-redressal",
  grievance: "grievance-redressal",
};

export function getPolicyBySlug(slug: string): LegalPolicyDefinition | null {
  const canonical = POLICY_ALIAS_MAP[slug] ?? slug;
  return LEGAL_POLICIES[canonical] ?? null;
}

export const CANONICAL_LEGAL_SLUGS = Object.keys(LEGAL_POLICIES);
export const ALL_LEGAL_SLUGS = [
  ...Object.keys(LEGAL_POLICIES),
  ...Object.keys(POLICY_ALIAS_MAP),
];
