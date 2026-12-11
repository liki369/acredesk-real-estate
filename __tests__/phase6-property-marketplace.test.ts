import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/explore",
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
vi.mock("next/dynamic", () => ({
  default: () => {
    const MockDynamicMap = () => React.createElement("div", { "data-testid": "mock-map" });
    return MockDynamicMap;
  },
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
  getPublicPropertyById,
  getPublicSellerStorefrontByUsername,
  recordPropertyView,
  searchPublicProperties,
  type PublicQueryClient,
  type ViewTrackingClient,
} from "@/lib/queries/properties";
import { sanitizePublicSpecs } from "@/types/marketplace";
import { ExploreClient } from "@/components/explore/ExploreClient";
import { PropertyDetailView } from "@/components/properties/PropertyDetailView";
import { SellerStorefrontView } from "@/components/seller/SellerStorefrontView";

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

const NOW = new Date("2026-06-15T12:00:00Z");

const SAMPLE_DB_PROPERTIES = [
  {
    id: "prop-1",
    title: "Indiranagar Heritage House",
    type: "house",
    category: "house",
    transaction_type: "sale",
    price: 25_000_000,
    address: "12th Main Road",
    locality: "Indiranagar",
    city: "Bengaluru",
    state: "Karnataka",
    country: "India",
    lat_lng: "POINT(77.6412 12.9784)",
    media_urls: ["https://example.com/1.jpg"],
    status: "published",
    dealer_id: "dealer-1",
    specs: { area_sqft: 2800, bedrooms: 4, bathrooms: 4, description: "Spacious corner house" },
    created_at: "2026-06-10T00:00:00Z",
    updated_at: "2026-06-11T00:00:00Z",
    document_paths: ["private/title-deed.pdf"],
    internal_notes: "Moderation internal note",
    reviewer_id: "admin-1",
  },
  {
    id: "prop-2",
    title: "Koregaon Park Plot",
    type: "land",
    category: "residential_plot",
    transaction_type: "sale",
    price: 12_000_000,
    address: "Lane 5",
    locality: "Koregaon Park",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    lat_lng: null,
    media_urls: ["https://example.com/2.jpg"],
    status: "published",
    dealer_id: "dealer-1",
    specs: { area_sqft: 3500 },
    created_at: "2026-06-12T00:00:00Z",
    updated_at: "2026-06-12T00:00:00Z",
  },
  {
    id: "prop-rent",
    title: "Rental Apartment Excluded",
    type: "house",
    category: "apartment",
    transaction_type: "rent",
    price: 45_000,
    address: "Bandra West",
    locality: "Bandra",
    city: "Mumbai",
    status: "published",
    dealer_id: "dealer-1",
    specs: { area_sqft: 1200, bedrooms: 2 },
    created_at: "2026-06-14T00:00:00Z",
    updated_at: "2026-06-14T00:00:00Z",
  },
  {
    id: "prop-draft",
    title: "Draft Villa Excluded",
    type: "villa",
    category: "villa",
    transaction_type: "sale",
    price: 40_000_000,
    address: "Whitefield",
    city: "Bengaluru",
    status: "draft",
    dealer_id: "dealer-1",
    specs: { area_sqft: 4200, bedrooms: 5 },
    created_at: "2026-06-14T00:00:00Z",
    updated_at: "2026-06-14T00:00:00Z",
  },
  {
    id: "prop-sold",
    title: "Sold Commercial Suite",
    type: "commercial",
    category: "commercial",
    transaction_type: "sale",
    price: 18_000_000,
    address: "MG Road",
    locality: "Central",
    city: "Bengaluru",
    state: "Karnataka",
    status: "sold",
    dealer_id: "dealer-1",
    media_urls: ["https://example.com/sold.jpg"],
    specs: { area_sqft: 1800 },
    created_at: "2026-04-01T00:00:00Z",
    updated_at: "2026-05-15T00:00:00Z",
  },
];

function createMarketplaceMockClient(visibilityOverride?: Record<string, boolean>): PublicQueryClient {
  return createMockSupabaseClient(async ({ table, filters }) => {
    if (table === "properties") {
      let rows = [...SAMPLE_DB_PROPERTIES];
      if (filters.id) {
        rows = rows.filter((r) => r.id === filters.id);
      }
      if (filters.status) {
        rows = rows.filter((r) => r.status === filters.status);
      }
      if (Array.isArray(filters["in:status"])) {
        rows = rows.filter((r) => (filters["in:status"] as string[]).includes(r.status));
      }
      if (filters.transaction_type) {
        rows = rows.filter((r) => r.transaction_type === filters.transaction_type);
      }
      if (filters.dealer_id) {
        rows = rows.filter((r) => r.dealer_id === filters.dealer_id);
      }
      return { data: rows, error: null };
    }

    if (table === "property_promotions") {
      return {
        data: [
          {
            property_id: "prop-1",
            promotion_type: "spotlight",
            status: "active",
            starts_at: "2026-06-01T00:00:00Z",
            expires_at: "2027-06-30T00:00:00Z",
          },
        ],
        error: null,
      };
    }

    if (table === "property_verification_records") {
      return {
        data: [
          {
            property_id: "prop-1",
            check_type: "ownership_doc",
            status: "verified",
            public_summary: "Sale deed copy reviewed by moderation",
            verified_at: "2026-06-11T00:00:00Z",
            reviewer_id: "admin-1",
            internal_notes: "Secret review notes",
            document_paths: ["private/deed.pdf"],
          },
          {
            property_id: "prop-1",
            check_type: "location_pin",
            status: "verified",
            public_summary: "Pin matches Indiranagar locality",
            verified_at: "2026-06-11T00:00:00Z",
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
            display_name: "Ananya Estates",
            bio: "Boutique residential & land advisory in Bengaluru.",
            avatar_url: null,
            city: "Bengaluru",
            state: "Karnataka",
            phone_public: "+919876543210",
            email_public: "ananya@estates.in",
            whatsapp_number: "+919876543210",
            company_name: "Ananya Estates LLP",
            rera_number: "PRM/KA/RERA/1251/446",
            is_verified_seller: true,
            created_at: "2025-11-01T00:00:00Z",
            visibility_settings: visibilityOverride ?? {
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
}

describe("Phase 6: Public Marketplace Query Layer", () => {
  it("enforces sales-only scope, PublicPropertyDTO exclusions, filtering, sorting, and pagination", async () => {
    const client = createMarketplaceMockClient();

    // Even if caller passes transaction_type: 'rent', rental listings must be excluded
    const allRes = await searchPublicProperties({
      client,
      now: NOW,
      transaction_type: "rent",
    });

    expect(allRes.total).toBe(2);
    expect(allRes.items.map((i) => i.id)).toEqual(["prop-2", "prop-1"]);
    expect(allRes.items.every((i) => i.transaction_type === "sale")).toBe(true);
    expect(allRes.availableCities).toEqual(["Bengaluru", "Pune"]);

    for (const dto of allRes.items) {
      expect(dto).not.toHaveProperty("document_paths");
      expect(dto).not.toHaveProperty("internal_notes");
      expect(dto).not.toHaveProperty("reviewer_id");
      expect(dto).not.toHaveProperty("dealer_id");
    }

    // Filter by city, bedrooms, premiumOnly, verifiedOnly
    const filtered = await searchPublicProperties({
      client,
      now: NOW,
      city: "Bengaluru",
      bedrooms: 4,
      premiumOnly: true,
      verifiedOnly: true,
    });
    expect(filtered.total).toBe(1);
    expect(filtered.items[0].id).toBe("prop-1");

    // Sort by price_asc
    const sortedPriceAsc = await searchPublicProperties({
      client,
      now: NOW,
      sort: "price_asc",
    });
    expect(sortedPriceAsc.items.map((i) => i.id)).toEqual(["prop-2", "prop-1"]);

    // Sort by area_desc
    const sortedAreaDesc = await searchPublicProperties({
      client,
      now: NOW,
      sort: "area_desc",
    });
    expect(sortedAreaDesc.items.map((i) => i.id)).toEqual(["prop-2", "prop-1"]);

    // Sort by featured
    const sortedFeatured = await searchPublicProperties({
      client,
      now: NOW,
      sort: "featured",
    });
    expect(sortedFeatured.items[0].id).toBe("prop-1");

    // Pagination
    const page2 = await searchPublicProperties({
      client,
      now: NOW,
      page: 2,
      pageSize: 1,
      sort: "price_asc",
    });
    expect(page2.total).toBe(2);
    expect(page2.totalPages).toBe(2);
    expect(page2.page).toBe(2);
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0].id).toBe("prop-1");
  });

  it("getPublicPropertyById returns sanitized DTO for published sale and null for draft/rent/missing", async () => {
    const client = createMarketplaceMockClient();

    const valid = await getPublicPropertyById("prop-1", { client, now: NOW });
    expect(valid).not.toBeNull();
    expect(valid?.id).toBe("prop-1");
    expect(valid?.active_promotion?.promotion_type).toBe("spotlight");
    expect(valid?.verification_checks).toHaveLength(2);
    expect(valid).not.toHaveProperty("document_paths");
    expect(valid).not.toHaveProperty("internal_notes");
    expect(valid).not.toHaveProperty("reviewer_id");

    expect(await getPublicPropertyById("prop-draft", { client, now: NOW })).toBeNull();
    expect(await getPublicPropertyById("prop-rent", { client, now: NOW })).toBeNull();
    expect(await getPublicPropertyById("non-existent", { client, now: NOW })).toBeNull();
  });

  it("getPublicSellerStorefrontByUsername strictly respects visibility_settings and separates active/sold", async () => {
    const privateClient = createMarketplaceMockClient({
      show_phone: false,
      show_email: false,
      show_whatsapp: false,
      show_location: false,
    });

    const storefront = await getPublicSellerStorefrontByUsername("ananya-estates", {
      client: privateClient,
      now: NOW,
    });

    expect(storefront).not.toBeNull();
    expect(storefront?.seller.display_name).toBe("Ananya Estates");
    expect(storefront?.seller).not.toHaveProperty("id");
    expect(storefront?.seller.phone_public).toBeNull();
    expect(storefront?.seller.email_public).toBeNull();
    expect(storefront?.seller.whatsapp_number).toBeNull();
    expect(storefront?.seller.city).toBeNull();
    expect(storefront?.seller.state).toBeNull();

    expect(storefront?.activeListings.map((l) => l.id)).toEqual(["prop-2", "prop-1"]);
    expect(storefront?.soldHistory.map((s) => s.id)).toEqual(["prop-sold"]);
    expect(storefront?.stats).toEqual({
      activeCount: 2,
      soldCount: 1,
      verifiedListingsCount: 1,
    });
  });

  it("recordPropertyView handles success, duplicate bucket, and missing table gracefully", async () => {
    const okClient: ViewTrackingClient = {
      from: () => ({
        insert: async () => ({ error: null }),
      }),
    };
    const dupClient: ViewTrackingClient = {
      from: () => ({
        insert: async () => ({ error: { code: "23505", message: "duplicate key" } }),
      }),
    };
    const missingTableClient: ViewTrackingClient = {
      from: () => ({
        insert: async () => ({ error: { code: "42P01", message: "relation does not exist" } }),
      }),
    };

    expect(await recordPropertyView("prop-1", "hash-1", { client: okClient, now: NOW })).toEqual({
      recorded: true,
    });
    expect(await recordPropertyView("prop-1", "hash-1", { client: dupClient, now: NOW })).toEqual({
      recorded: false,
    });
    expect(
      await recordPropertyView("prop-1", "hash-1", { client: missingTableClient, now: NOW })
    ).toEqual({ recorded: false });
  });
});

describe("Phase 6: Marketplace SSR Rendering", () => {
  it("renders ExploreClient with sales-only controls, view switcher, and honest empty state", async () => {
    const emptyRes = await searchPublicProperties({
      client: createMockSupabaseClient(async () => ({ data: [], error: null })),
    });

    const emptyHtml = renderToStaticMarkup(
      React.createElement(ExploreClient, {
        result: emptyRes,
        initialFilters: { view: "grid" },
      })
    );
    expect(emptyHtml).toContain("Explore Properties");
    expect(emptyHtml).toContain("Property Sales (INR)");
    expect(emptyHtml).toContain("Rentals disabled");
    expect(emptyHtml).toContain("No published properties are live yet");
    expect(emptyHtml).toContain("Grid");
    expect(emptyHtml).toContain("List");
    expect(emptyHtml).toContain("Map");
  });

  it("renders PropertyDetailView with 4 verification pillars, due-diligence disclaimer, and privacy", async () => {
    const client = createMarketplaceMockClient();
    const dto = await getPublicPropertyById("prop-1", { client, now: NOW });
    expect(dto).not.toBeNull();

    const html = renderToStaticMarkup(
      React.createElement(PropertyDetailView, { property: dto! })
    );

    expect(html).toContain("Indiranagar Heritage House");
    expect(html).toContain("₹2.5 Cr");
    expect(html).toContain("Spotlight");
    expect(html).toContain("Identity");
    expect(html).toContain("Ownership Document");
    expect(html).toContain("Listing Information");
    expect(html).toContain("Property Inspection");
    expect(html).toContain("No Legal Title Guarantee");
    expect(html).toContain("Send Enquiry");
    expect(html).toContain("Request Site Visit");
    expect(html).toContain("Report");
    // show_email is true, show_phone/whatsapp are false
    expect(html).toContain("ananya@estates.in");
    expect(html).not.toContain("+919876543210");
    expect(html).toContain('href="/seller/ananya-estates"');
  });

  it("renders SellerStorefrontView with active listings, sold history, and hidden private contact", async () => {
    const client = createMarketplaceMockClient({
      show_phone: false,
      show_email: false,
      show_whatsapp: false,
      show_location: true,
    });
    const storefront = await getPublicSellerStorefrontByUsername("ananya-estates", {
      client,
      now: NOW,
    });
    expect(storefront).not.toBeNull();

    const html = renderToStaticMarkup(
      React.createElement(SellerStorefrontView, { storefront: storefront! })
    );

    expect(html).toContain("Ananya Estates");
    expect(html).toContain("Verified Seller");
    expect(html).toContain("Active Properties for Sale");
    expect(html).toContain("Sold History");
    expect(html).toContain("Sold Commercial Suite");
    expect(html).toContain("Direct contact details are private");
    expect(html).not.toContain("+919876543210");
    expect(html).not.toContain("ananya@estates.in");
  });

  it("sanitizePublicSpecs strips private keys from PublicPropertyDTO.specs", () => {
    const cleaned = sanitizePublicSpecs({
      bedrooms: 3,
      document_paths: ["secret/deed.pdf"],
      internal_notes: "Moderation warning",
      reviewer_id: "admin-123",
      seller_private_phone: "+919999999999",
      seller_private_email: "private@example.com",
      private_notes: "Hidden note",
    });

    expect(cleaned).toEqual({ bedrooms: 3 });
    expect(cleaned).not.toHaveProperty("document_paths");
    expect(cleaned).not.toHaveProperty("internal_notes");
    expect(cleaned).not.toHaveProperty("reviewer_id");
    expect(cleaned).not.toHaveProperty("seller_private_phone");
    expect(cleaned).not.toHaveProperty("seller_private_email");
    expect(cleaned).not.toHaveProperty("private_notes");
  });
});
