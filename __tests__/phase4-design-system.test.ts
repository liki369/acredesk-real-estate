import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let mockPathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement("a", { href, ...props }, children),
}));
vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    className,
  }: {
    src: string;
    alt: string;
    className?: string;
  }) => React.createElement("img", { src, alt, className }),
}));

import { Footer } from "@/components/Footer";
import {
  PropertyCard,
  extractPropertyArea,
  extractPropertyBedrooms,
  formatINRPrice,
  formatPropertyLocation,
  getActivePromotionBadgeLabel,
  hasVerifiedCheck,
} from "@/components/PropertyCard";
import { toPublicPropertyDTO, type PublicPropertyDTO, type RawPropertyRecord } from "@/types/marketplace";

const rootDir = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

describe("Phase 4: Design System Tokens & Layout", () => {
  it("defines the full editorial palette and light/dark tokens in src/app/globals.css", () => {
    const css = readProjectFile("src/app/globals.css");

    expect(css).toContain("#14251D"); // Forest Green
    expect(css).toContain("#101714"); // Deep Charcoal
    expect(css).toContain("#F5F1E8"); // Warm Ivory
    expect(css).toContain("#D8B66A"); // Champagne Gold
    expect(css).toContain("#A6B5A3"); // Sage
    expect(css).toContain("#69756E"); // Slate
    expect(css).toContain("#FFFFFF"); // White

    expect(css).toContain(":root");
    expect(css).toContain(".dark");
    expect(css).toContain("--font-sans");
    expect(css).toContain("--font-editorial");
    expect(css).toContain("--font-serif");
  });

  it("configures editorial typography and Warm Ivory light default in src/app/layout.tsx", () => {
    const layout = readProjectFile("src/app/layout.tsx");

    expect(layout).toContain("--font-editorial-serif");
    expect(layout).toContain('defaultTheme="light"');
    expect(layout).toContain("ThemeProvider");
    expect(layout).toContain("Footer");
    expect(layout).toContain("MobileBottomNav");
  });
});

describe("Phase 4: Shared Navigation & Footer", () => {
  it("removes fabricated Verified Title Diligence claim from Footer and includes 16 legal links + 2026 copyright", () => {
    const footer = readProjectFile("src/components/Footer.tsx");

    expect(footer).not.toContain("Verified Title Diligence");
    expect(footer).toContain("2026 AcreDesk");
    expect(footer).toContain("All Rights Reserved.");

    const expectedLegalRoutes = [
      "/terms",
      "/privacy",
      "/legal/cookies",
      "/legal/listing-guidelines",
      "/legal/verification-policy",
      "/legal/buyer-advisory",
      "/legal/seller-responsibilities",
      "/legal/anti-fraud",
      "/legal/rera-compliance",
      "/legal/refund-policy",
      "/legal/subscription-terms",
      "/legal/promotions-policy",
      "/legal/intellectual-property",
      "/legal/anti-scraping",
      "/legal/grievance-redressal",
      "/legal/accessibility",
    ];

    for (const route of expectedLegalRoutes) {
      expect(footer).toContain(route);
    }
  });

  it("includes required marketplace navigation and auth controls in Navbar", () => {
    const navbar = readProjectFile("src/components/Navbar.tsx");

    expect(navbar).toContain('href: "/"');
    expect(navbar).toContain('href: "/explore"');
    expect(navbar).toContain('href: "/dashboard/listings/new"');
    expect(navbar).toContain('href: "/how-it-works"');
    expect(navbar).toContain('href: "/pricing"');
    expect(navbar).toContain('href: "/about"');
    expect(navbar).toContain("Sign In");
    expect(navbar).toContain("Get Started");
    expect(navbar).toContain("Dashboard");
    expect(navbar).toContain("Logout");
  });

  it("includes required mobile bottom navigation tabs in MobileBottomNav", () => {
    const bottomNav = readProjectFile("src/components/MobileBottomNav.tsx");

    expect(bottomNav).toContain('href="/"');
    expect(bottomNav).toContain('href="/explore"');
    expect(bottomNav).toContain('href="/dashboard/listings/new"');
    expect(bottomNav).toContain('href="/saved"');
    expect(bottomNav).toContain('href="/dashboard"');
    expect(bottomNav).toContain("Home");
    expect(bottomNav).toContain("Explore");
    expect(bottomNav).toContain("Sell");
    expect(bottomNav).toContain("Saved");
    expect(bottomNav).toContain("Account");
  });
});

describe("Phase 4: PropertyCard Formatting & Badge Invariants", () => {
  it("formats INR prices accurately across Crores, Lakhs, thousands, and invalid inputs", () => {
    expect(formatINRPrice(10_000_000)).toBe("₹1 Cr");
    expect(formatINRPrice(15_500_000)).toBe("₹1.55 Cr");
    expect(formatINRPrice(4_500_000)).toBe("₹45 L");
    expect(formatINRPrice(4_550_000)).toBe("₹45.5 L");
    expect(formatINRPrice(85_000)).toBe("₹85,000");
    expect(formatINRPrice(0)).toBe("Price on Request");
    expect(formatINRPrice(-500)).toBe("Price on Request");
    expect(formatINRPrice(Number.NaN)).toBe("Price on Request");
  });

  it("formats property location cleanly with locality, city, and fallbacks", () => {
    expect(
      formatPropertyLocation({ locality: "Whitefield", city: "Bengaluru", state: "Karnataka" })
    ).toBe("Whitefield, Bengaluru");
    expect(
      formatPropertyLocation({ locality: null, city: "Hyderabad", state: "Telangana" })
    ).toBe("Hyderabad");
    expect(
      formatPropertyLocation({ locality: "", city: "", state: "Goa" })
    ).toBe("Goa");
    expect(
      formatPropertyLocation({ locality: null, city: "", state: null })
    ).toBe("India");
  });

  it("extracts area and bedrooms from specs safely", () => {
    expect(extractPropertyArea({ area_sqft: 2400 })).toBe("2,400 sq.ft");
    expect(extractPropertyArea({ plot_area: 1800, area_unit: "sq.yd" })).toBe("1,800 sq.yd");
    expect(extractPropertyArea({ area: "1.5 Acres" })).toBe("1.5 Acres");
    expect(extractPropertyArea({})).toBeNull();
    expect(extractPropertyArea(null)).toBeNull();

    expect(extractPropertyBedrooms({ bedrooms: 3 })).toBe(3);
    expect(extractPropertyBedrooms({ bhk: "4" })).toBe(4);
    expect(extractPropertyBedrooms({ bedrooms: 0 })).toBeNull();
    expect(extractPropertyBedrooms(undefined)).toBeNull();
  });

  it("shows promotion badge ONLY when active within starts_at..expires_at", () => {
    const now = new Date("2026-06-01T12:00:00Z");

    expect(getActivePromotionBadgeLabel(null, now)).toBeNull();
    expect(
      getActivePromotionBadgeLabel(
        {
          promotion_type: "featured",
          starts_at: "2026-05-01T00:00:00Z",
          expires_at: "2026-06-15T00:00:00Z",
        },
        now
      )
    ).toBe("Featured");
    expect(
      getActivePromotionBadgeLabel(
        {
          promotion_type: "spotlight",
          starts_at: "2026-05-01T00:00:00Z",
          expires_at: "2026-06-15T00:00:00Z",
        },
        now
      )
    ).toBe("Spotlight");
    expect(
      getActivePromotionBadgeLabel(
        {
          promotion_type: "priority",
          starts_at: "2026-05-01T00:00:00Z",
          expires_at: "2026-05-31T23:59:59Z",
        },
        now
      )
    ).toBeNull();
    expect(
      getActivePromotionBadgeLabel(
        {
          promotion_type: "featured",
          starts_at: "2026-06-02T00:00:00Z",
          expires_at: "2026-06-15T00:00:00Z",
        },
        now
      )
    ).toBeNull();
  });

  it("shows verified badge ONLY when verification_checks contains a verified record", () => {
    expect(hasVerifiedCheck([])).toBe(false);
    expect(hasVerifiedCheck(null)).toBe(false);
    expect(hasVerifiedCheck(undefined)).toBe(false);
    expect(
      hasVerifiedCheck([
        {
          check_type: "ownership_doc",
          status: "pending",
          public_summary: null,
          verified_at: null,
        },
        {
          check_type: "location_pin",
          status: "needs_info",
          public_summary: null,
          verified_at: null,
        },
      ])
    ).toBe(false);

    expect(
      hasVerifiedCheck([
        {
          check_type: "ownership_doc",
          status: "verified",
          public_summary: "Ownership document matched",
          verified_at: "2026-06-01T10:00:00Z",
        },
      ])
    ).toBe(true);
  });

  it("enforces PublicPropertyDTO projection into PropertyCard helpers without leaking private fields", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    const raw: RawPropertyRecord = {
      id: "prop-1",
      title: "Corner Residential Plot in Indiranagar",
      type: "plot",
      category: "plot",
      transaction_type: "sale",
      price: 25_000_000,
      address: "12th Main, HAL 2nd Stage",
      locality: "Indiranagar",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      media_urls: ["https://example.com/plot.jpg"],
      status: "published",
      dealer_id: "dealer-1",
      specs: { area_sqft: 2400 },
      created_at: "2026-05-20T00:00:00Z",
      updated_at: "2026-05-21T00:00:00Z",
      document_paths: ["private/deed.pdf"],
      internal_notes: "Confidential reviewer note",
      reviewer_id: "admin-1",
      promotions: [
        {
          promotion_type: "priority",
          status: "active",
          starts_at: "2026-05-25T00:00:00Z",
          expires_at: "2026-06-10T00:00:00Z",
        },
      ],
      verification_records: [
        {
          check_type: "ownership_doc",
          status: "pending",
          internal_notes: "Waiting for stamp page",
        },
      ],
    };

    const dto = toPublicPropertyDTO(raw, now);
    expect(dto).not.toBeNull();
    expect(dto!).not.toHaveProperty("document_paths");
    expect(dto!).not.toHaveProperty("internal_notes");
    expect(dto!).not.toHaveProperty("reviewer_id");

    expect(formatINRPrice(dto!.price)).toBe("₹2.5 Cr");
    expect(getActivePromotionBadgeLabel(dto!.active_promotion, now)).toBe("Priority");
    expect(hasVerifiedCheck(dto!.verification_checks)).toBe(false);
  });
});

describe("Phase 4: Rendered Component Markup (PropertyCard & Footer)", () => {
  const baseDto: PublicPropertyDTO = {
    id: "prop-render-1",
    title: "Heritage Courtyard Villa",
    type: "villa",
    category: "villa",
    transaction_type: "sale",
    price: 18_500_000,
    address: "14 Lavelle Road",
    locality: "Lavelle Road",
    city: "Bengaluru",
    state: "Karnataka",
    country: "India",
    lat: null,
    lng: null,
    media_urls: ["https://example.com/villa.jpg"],
    status: "published",
    specs: { area_sqft: 3200, bedrooms: 4 },
    created_at: "2026-05-01T00:00:00Z",
    updated_at: "2026-05-02T00:00:00Z",
    active_promotion: null,
    verification_checks: [],
    seller: null,
  };

  it("renders PropertyCard with image, INR price, location, specs, and omits Verified/Promotion badges when unbacked", () => {
    const html = renderToStaticMarkup(React.createElement(PropertyCard, { property: baseDto }));

    expect(html).toContain("Heritage Courtyard Villa");
    expect(html).toContain("₹1.85 Cr");
    expect(html).toContain("Lavelle Road, Bengaluru");
    expect(html).toContain("3,200 sq.ft");
    expect(html).toContain("4 Bedrooms");
    expect(html).toContain('src="https://example.com/villa.jpg"');
    expect(html).not.toContain("Verified");
    expect(html).not.toContain("Featured");
    expect(html).not.toContain("Priority");
    expect(html).not.toContain("Spotlight");
    expect(html).not.toContain("Save property");
    expect(html).not.toContain("Compare property");
  });

  it("renders PropertyCard Verified badge only when verified check exists, active promotion badge, image fallback, and Save/Compare buttons", () => {
    const verifiedPromotedDto: PublicPropertyDTO = {
      ...baseDto,
      media_urls: ["   ", ""],
      active_promotion: {
        promotion_type: "spotlight",
        starts_at: "2020-01-01T00:00:00Z",
        expires_at: "2099-01-01T00:00:00Z",
      },
      verification_checks: [
        {
          check_type: "ownership_doc",
          status: "verified",
          public_summary: "Title deed verified",
          verified_at: "2026-05-10T00:00:00Z",
        },
      ],
    };

    const html = renderToStaticMarkup(
      React.createElement(PropertyCard, {
        property: verifiedPromotedDto,
        isSaved: true,
        isCompared: false,
        onToggleSave: () => {},
        onToggleCompare: () => {},
      })
    );

    expect(html).toContain("No photo available");
    expect(html).toContain("Verified");
    expect(html).toContain("Spotlight");
    expect(html).toContain('aria-label="Remove from saved properties"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-label="Add to comparison"');
    expect(html).toContain('aria-pressed="false"');
  });

  it("renders Footer on public routes without fabricated Verified Title Diligence claim and hides on /dashboard", () => {
    mockPathname = "/";
    const publicHtml = renderToStaticMarkup(React.createElement(Footer));

    expect(publicHtml).toContain("2026 AcreDesk");
    expect(publicHtml).toContain("All Rights Reserved.");
    expect(publicHtml).not.toContain("Verified Title Diligence");
    expect(publicHtml).toContain('href="/legal/verification-policy"');
    expect(publicHtml).toContain('href="/legal/grievance-redressal"');

    mockPathname = "/dashboard";
    const dashboardHtml = renderToStaticMarkup(React.createElement(Footer));
    expect(dashboardHtml).toBe("");
    mockPathname = "/";
  });
});
