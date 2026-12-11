import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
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
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
    },
  }),
}));

import {
  DEFAULT_SUBSCRIPTION_PLANS,
  getActiveSubscriptionPlans,
  getFeaturedPublicProperties,
  getPublicProperties,
  getRecentPublicProperties,
  type PublicQueryClient,
} from "@/lib/queries/properties";
import { LandingPageView } from "@/components/home/LandingPageView";
import { LANDING_FAQ_ITEMS } from "@/components/home/FaqAccordion";
import { PricingView } from "@/components/pricing/PricingView";
import AboutPage from "@/app/about/page";
import HowItWorksPage from "@/app/how-it-works/page";
import LegalCentrePage from "@/app/legal/page";

type MockTableHandler = (state: {
  table: string;
  columns: string;
  filters: Record<string, unknown>;
}) => Promise<{ data: unknown[] | null; error: { code?: string; message?: string } | null }>;

function createMockSupabaseClient(handler: MockTableHandler): PublicQueryClient {
  return {
    from(table: string) {
      return {
        select(columns: string) {
          const filters: Record<string, unknown> = {};
          const chain = {
            eq(col: string, val: unknown) {
              filters[col] = val;
              return chain;
            },
            in(col: string, vals: unknown[]) {
              filters[`in:${col}`] = vals;
              return chain;
            },
            order() {
              return chain;
            },
            limit() {
              return chain;
            },
            then<TResult1 = unknown, TResult2 = never>(
              onfulfilled?:
                | ((value: {
                    data: unknown[] | null;
                    error: { code?: string; message?: string } | null;
                  }) => TResult1 | PromiseLike<TResult1>)
                | null,
              onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
            ) {
              return handler({ table, columns, filters }).then(onfulfilled, onrejected);
            },
          };
          return chain;
        },
      };
    },
  };
}

describe("Phase 5: Public Query Layer (src/lib/queries/properties.ts)", () => {
  it("returns [] cleanly when 0 properties exist without fabricating records", async () => {
    const emptyClient = createMockSupabaseClient(async () => ({ data: [], error: null }));

    const [all, featured, recent] = await Promise.all([
      getPublicProperties({ client: emptyClient }),
      getFeaturedPublicProperties(6, { client: emptyClient }),
      getRecentPublicProperties(6, { client: emptyClient }),
    ]);

    expect(all).toEqual([]);
    expect(featured).toEqual([]);
    expect(recent).toEqual([]);
  });

  it("enforces PublicPropertyDTO & sanitizeSellerProfile and excludes non-published/rent/private fields", async () => {
    const now = new Date("2026-06-15T12:00:00Z");

    const client = createMockSupabaseClient(async ({ table }) => {
      if (table === "properties") {
        return {
          data: [
            {
              id: "pub-sale-1",
              title: "Teakwood Courtyard House",
              type: "house",
              category: "house",
              transaction_type: "sale",
              price: 14_500_000,
              address: "18 MG Road",
              locality: "Indiranagar",
              city: "Bengaluru",
              state: "Karnataka",
              country: "India",
              lat_lng: "POINT(77.6412 12.9784)",
              media_urls: ["https://example.com/house.jpg"],
              status: "published",
              dealer_id: "dealer-1",
              specs: { area_sqft: 2400, bedrooms: 4 },
              created_at: "2026-06-01T00:00:00Z",
              updated_at: "2026-06-02T00:00:00Z",
              document_paths: ["private/deed.pdf"],
              internal_notes: "Secret admin note",
              reviewer_id: "admin-99",
            },
            {
              id: "draft-1",
              title: "Unpublished Draft",
              type: "plot",
              category: "plot",
              transaction_type: "sale",
              price: 5_000_000,
              address: "Hidden",
              city: "Pune",
              status: "draft",
              dealer_id: "dealer-1",
              created_at: "2026-06-01T00:00:00Z",
              updated_at: "2026-06-01T00:00:00Z",
            },
            {
              id: "rent-1",
              title: "Rental Listing Should Be Excluded",
              type: "house",
              category: "house",
              transaction_type: "rent",
              price: 55_000,
              address: "Hidden Rent",
              city: "Mumbai",
              status: "published",
              dealer_id: "dealer-1",
              created_at: "2026-06-01T00:00:00Z",
              updated_at: "2026-06-01T00:00:00Z",
            },
          ],
          error: null,
        };
      }

      if (table === "property_promotions") {
        return {
          data: [
            {
              property_id: "pub-sale-1",
              promotion_type: "featured",
              status: "active",
              starts_at: "2026-06-01T00:00:00Z",
              expires_at: "2026-06-30T00:00:00Z",
            },
          ],
          error: null,
        };
      }

      if (table === "property_verification_records") {
        return {
          data: [
            {
              property_id: "pub-sale-1",
              check_type: "location_pin",
              status: "verified",
              public_summary: "Location pin matched",
              verified_at: "2026-06-02T00:00:00Z",
            },
          ],
          error: null,
        };
      }

      if (table === "profiles") {
        return {
          data: [
            {
              id: "dealer-1",
              username: "ananya-estates",
              display_name: "Ananya Rao",
              city: "Bengaluru",
              state: "Karnataka",
              phone_public: "+919999999999",
              email_public: "ananya@example.com",
              whatsapp_number: "+919999999999",
              is_verified_seller: true,
              visibility_settings: {
                show_phone: false,
                show_email: true,
                show_whatsapp: false,
                show_location: true,
              },
            },
          ],
          error: null,
        };
      }

      return { data: [], error: null };
    });

    const results = await getPublicProperties({ client, now });
    expect(results).toHaveLength(1);

    const dto = results[0];
    expect(dto.id).toBe("pub-sale-1");
    expect(dto.transaction_type).toBe("sale");
    expect(dto).not.toHaveProperty("document_paths");
    expect(dto).not.toHaveProperty("internal_notes");
    expect(dto).not.toHaveProperty("reviewer_id");
    expect(dto.active_promotion?.promotion_type).toBe("featured");
    expect(dto.verification_checks).toHaveLength(1);
    expect(dto.seller?.display_name).toBe("Ananya Rao");
    expect(dto.seller?.email_public).toBe("ananya@example.com");
    expect(dto.seller?.phone_public).toBeNull();
    expect(dto.seller?.whatsapp_number).toBeNull();

    const featured = await getFeaturedPublicProperties(6, { client, now });
    expect(featured).toHaveLength(1);
    expect(featured[0].id).toBe("pub-sale-1");
  });

  it("gracefully falls back when Phase 3 migrations have not yet been applied", async () => {
    const preMigrationClient = createMockSupabaseClient(async ({ table, columns }) => {
      if (table === "properties" && columns.includes("transaction_type")) {
        return {
          data: null,
          error: { code: "42703", message: "column properties.category does not exist" },
        };
      }
      if (table === "properties") {
        return {
          data: [
            {
              id: "legacy-prop-1",
              title: "Legacy Published Plot",
              type: "land",
              price: 8_500_000,
              address: "Sarjapur Road",
              city: "Bengaluru",
              lat_lng: "POINT(77.70 12.90)",
              media_urls: [],
              status: "published",
              dealer_id: "dealer-legacy",
              specs: { area_sqft: 1800 },
              created_at: "2026-05-01T00:00:00Z",
              updated_at: "2026-05-01T00:00:00Z",
            },
          ],
          error: null,
        };
      }
      return {
        data: null,
        error: { code: "42P01", message: `relation "${table}" does not exist` },
      };
    });

    const recent = await getRecentPublicProperties(6, { client: preMigrationClient });
    expect(recent).toHaveLength(1);
    expect(recent[0].id).toBe("legacy-prop-1");
    expect(recent[0].transaction_type).toBe("sale");
    expect(recent[0].active_promotion).toBeNull();
    expect(recent[0].seller).toBeNull();

    const featured = await getFeaturedPublicProperties(6, { client: preMigrationClient });
    expect(featured).toEqual([]);

    const plans = await getActiveSubscriptionPlans(preMigrationClient);
    expect(plans).toEqual(DEFAULT_SUBSCRIPTION_PLANS);
    expect(plans.map((p) => p.slug)).toEqual(["free", "seller_plus", "seller_pro"]);
  });
});

describe("Phase 5: Public Pages SSR Rendering", () => {
  it("renders LandingPageView with all 11 editorial sections and honest empty states", () => {
    const html = renderToStaticMarkup(
      React.createElement(LandingPageView, {
        featuredProperties: [],
        recentProperties: [],
        plans: DEFAULT_SUBSCRIPTION_PLANS,
      })
    );

    // Hero
    expect(html).toContain("Find a place. List your property. Make your next move.");
    expect(html).toContain(
      "Discover properties, connect with owners and bring your own real estate assets to a marketplace designed around you."
    );
    expect(html).toContain('href="/explore"');
    expect(html).toContain('href="/dashboard/listings/new"');
    expect(html).toContain('action="/explore"');

    // 8 Categories
    const categories = [
      "Houses",
      "Villas",
      "Apartments",
      "Residential Plots",
      "Agricultural Land",
      "Commercial Properties",
      "Commercial Plots",
      "Other Categories",
    ];
    for (const cat of categories) {
      expect(html).toContain(cat);
    }

    // Honest empty states (no fake listings)
    expect(html).toContain("No active featured promotions right now");
    expect(html).toContain("No published properties available yet");

    // Buyer (6 steps) & Seller (8 steps)
    expect(html).toContain("6 Steps to Discover");
    expect(html).toContain("8 Steps to List");

    // Why AcreDesk & Trust
    expect(html).toContain("Why AcreDesk");
    expect(html).toContain("Trust &amp; Transparency");
    expect(html).toContain("Listing Moderation");
    expect(html).toContain("Buyer Due Diligence");

    // Pricing Preview
    expect(html).toContain("Pricing Preview");
    expect(html).toContain("Free");
    expect(html).toContain("Seller Plus");
    expect(html).toContain("Seller Pro");
    expect(html).toContain("₹999");
    expect(html).toContain("₹2,999");
    expect(html).toContain('href="/pricing"');

    // FAQ (10 topics)
    expect(LANDING_FAQ_ITEMS).toHaveLength(10);
    expect(html).toContain("Frequently Asked Questions");
    expect(html).toContain(LANDING_FAQ_ITEMS[0].question);
  });

  it("renders /about, /how-it-works, /pricing, and /legal cleanly via SSR", () => {
    const aboutHtml = renderToStaticMarkup(React.createElement(AboutPage));
    expect(aboutHtml).toContain("Every plot and property, held on one desk");
    expect(aboutHtml).toContain("Operating Principles");

    const howHtml = renderToStaticMarkup(React.createElement(HowItWorksPage));
    expect(howHtml).toContain("6-Step Buying Journey");
    expect(howHtml).toContain("8-Step Selling Journey");
    expect(howHtml).toContain("One-Time Free Entitlement");

    const pricingHtml = renderToStaticMarkup(
      React.createElement(PricingView, { plans: DEFAULT_SUBSCRIPTION_PLANS })
    );
    expect(pricingHtml).toContain("₹0");
    expect(pricingHtml).toContain("₹999");
    expect(pricingHtml).toContain("₹2,999");
    expect(pricingHtml).toContain("Lifetime Free Entitlement vs. Concurrent Allowance");
    expect(pricingHtml).toContain("Subscription Expiry, Grace Period");

    const legalHtml = renderToStaticMarkup(React.createElement(LegalCentrePage));
    expect(legalHtml).toContain("Legal &amp; User Rights Centre");
    expect(legalHtml).toContain('href="/terms"');
    expect(legalHtml).toContain('href="/privacy"');
    expect(legalHtml).toContain('href="/contact"');
    expect(legalHtml).toContain('href="/legal/verification-policy"');
    expect(legalHtml).toContain('href="/legal/grievance-redressal"');
  });
});
