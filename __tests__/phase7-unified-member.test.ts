import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetUser,
  mockUpdateUser,
  mockSignInWithPassword,
  mockSignUp,
  mockFrom,
  mockAdminFrom,
  mockRevalidatePath,
  mockRedirect,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockSignInWithPassword: vi.fn(),
  mockSignUp: vi.fn(),
  mockFrom: vi.fn(),
  mockAdminFrom: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn() }),
  redirect: mockRedirect,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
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

vi.mock("@/components/ThemeToggle", () => ({
  ThemeToggle: () => React.createElement("button", { type: "button" }, "Theme"),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
    },
    from: mockFrom,
  })),
  createAdminClient: vi.fn(async () => ({
    from: mockAdminFrom,
  })),
}));

import {
  getMemberDashboardOverview,
  type DashboardQueryClient,
} from "@/lib/queries/dashboard";
import { updateMyProfile, updatePasswordFromSettings } from "@/app/actions/profile";
import { loginUser } from "@/app/actions/auth";
import { getPublicSellerStorefrontByUsername } from "@/lib/queries/properties";
import DashboardLayout, { MEMBER_NAVIGATION } from "@/components/DashboardLayout";

type MockHandler = (state: {
  table: string;
  columns: string;
  filters: Record<string, unknown>;
}) => Promise<{ data: unknown[] | null; error: { code?: string; message?: string } | null }>;

function createDashboardMockClient(handler: MockHandler): DashboardQueryClient {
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
            neq(col: string, val: unknown) {
              filters[`neq:${col}`] = val;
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

describe("Phase 7: Unified Member Experience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getMemberDashboardOverview", () => {
    it("computes real user-scoped metrics (never hardcoded 24/12/3)", async () => {
      const client = createDashboardMockClient(async ({ table, filters }) => {
        if (table === "properties") {
          expect(filters.dealer_id).toBe("user-1");
          return {
            data: [
              { id: "p-1", status: "published" },
              { id: "p-2", status: "draft" },
              { id: "p-3", status: "pending_review" },
              { id: "p-4", status: "sold" },
            ],
            error: null,
          };
        }
        if (table === "property_inquiries") {
          if (filters.seller_id === "user-1") {
            return { data: [{ id: "inq-1" }, { id: "inq-2" }], error: null };
          }
          if (filters.buyer_id === "user-1") {
            return { data: [{ id: "inq-3" }], error: null };
          }
        }
        if (table === "inquiry_messages") {
          return {
            data: [
              { id: "m-1", sender_id: "buyer-9", is_read: false },
              { id: "m-2", sender_id: "user-1", is_read: false }, // own message should not count as unread
            ],
            error: null,
          };
        }
        if (table === "property_favorites") {
          return { data: [{ id: "fav-1" }, { id: "fav-2" }], error: null };
        }
        if (table === "property_views") {
          return {
            data: [{ id: "v-1" }, { id: "v-2" }, { id: "v-3" }, { id: "v-4" }],
            error: null,
          };
        }
        if (table === "user_subscriptions") {
          return {
            data: [{ id: "sub-1", plan_id: "plan-plus", status: "active" }],
            error: null,
          };
        }
        if (table === "subscription_plans") {
          return {
            data: [
              {
                id: "plan-plus",
                name: "Seller Plus",
                slug: "seller_plus",
                active_listing_limit: 5,
              },
            ],
            error: null,
          };
        }
        if (table === "listing_entitlements") {
          return {
            data: [{ status: "consumed", consumed_at: "2026-06-01T00:00:00Z" }],
            error: null,
          };
        }
        if (table === "profiles") {
          return {
            data: [{ display_name: "Ananya Sharma", username: "ananya-sharma" }],
            error: null,
          };
        }
        return { data: [], error: null };
      });

      const overview = await getMemberDashboardOverview("user-1", { client });

      expect(overview.listings).toEqual({
        published: 1,
        draft: 1,
        pendingReview: 1,
        sold: 1,
        total: 4,
      });
      expect(overview.enquiries).toEqual({
        received: 2,
        sent: 1,
        total: 3,
        unread: 1,
      });
      expect(overview.savedPropertiesCount).toBe(2);
      expect(overview.deduplicatedViews).toBe(4);
      expect(overview.subscription).toEqual({
        planName: "Seller Plus",
        planSlug: "seller_plus",
        status: "active",
        activeListingLimit: 5,
        activeListingsUsed: 2, // published (1) + pendingReview (1)
        remainingConcurrentAllowance: 3,
      });
      expect(overview.freeEntitlement).toEqual({
        status: "consumed",
        consumedAt: "2026-06-01T00:00:00Z",
      });
      expect(overview.profile).toEqual({
        displayName: "Ananya Sharma",
        username: "ananya-sharma",
        isComplete: true,
      });
    });

    it("returns zeroed metrics and handles pre-migration missing tables gracefully", async () => {
      const client = createDashboardMockClient(async ({ table }) => {
        if (table === "properties") {
          return { data: [{ id: "p-1", status: "published" }], error: null };
        }
        return {
          data: null,
          error: { code: "42P01", message: `relation "public.${table}" does not exist` },
        };
      });

      const overview = await getMemberDashboardOverview("user-new", { client });

      expect(overview.listings.published).toBe(1);
      expect(overview.enquiries).toEqual({ received: 0, sent: 0, total: 0, unread: 0 });
      expect(overview.savedPropertiesCount).toBe(0);
      expect(overview.deduplicatedViews).toBeNull();
      expect(overview.subscription).toEqual({
        planName: "Free",
        planSlug: "free",
        status: "free_default",
        activeListingLimit: 1,
        activeListingsUsed: 1,
        remainingConcurrentAllowance: 0,
      });
      expect(overview.freeEntitlement.status).toBe("none");
      expect(overview.profile.isComplete).toBe(false);
    });
  });

  describe("Profile & Settings Server Actions", () => {
    it("updateMyProfile rejects unauthenticated users", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

      const res = await updateMyProfile({
        display_name: "Test User",
        username: "test-user",
        visibility_settings: {
          show_phone: false,
          show_email: false,
          show_whatsapp: false,
          show_location: true,
          show_sold_history: true,
        },
      });

      expect(res.error).toMatch(/Unauthorized/i);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("updateMyProfile enforces Zod validation for username and reserved names", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });

      const badFormat = await updateMyProfile({
        display_name: "Ananya",
        username: "Invalid_Name!",
        visibility_settings: {
          show_phone: false,
          show_email: false,
          show_whatsapp: false,
          show_location: true,
          show_sold_history: true,
        },
      });
      expect(badFormat.error).toMatch(/3–30 characters/i);

      const tooShortOne = await updateMyProfile({
        display_name: "Ananya",
        username: "a",
        visibility_settings: {
          show_phone: false,
          show_email: false,
          show_whatsapp: false,
          show_location: true,
          show_sold_history: true,
        },
      });
      expect(tooShortOne.error).toMatch(/3–30 characters/i);

      const tooShortTwo = await updateMyProfile({
        display_name: "Ananya",
        username: "ab",
        visibility_settings: {
          show_phone: false,
          show_email: false,
          show_whatsapp: false,
          show_location: true,
          show_sold_history: true,
        },
      });
      expect(tooShortTwo.error).toMatch(/3–30 characters/i);

      const reserved = await updateMyProfile({
        display_name: "Ananya",
        username: "admin",
        visibility_settings: {
          show_phone: false,
          show_email: false,
          show_whatsapp: false,
          show_location: true,
          show_sold_history: true,
        },
      });
      expect(reserved.error).toMatch(/reserved/i);
    });

    it("updateMyProfile rejects duplicate usernames owned by another user", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            neq: () => ({
              maybeSingle: async () => ({ data: { id: "other-user" }, error: null }),
            }),
          }),
        }),
      });

      const res = await updateMyProfile({
        display_name: "Ananya",
        username: "taken-handle",
        visibility_settings: {
          show_phone: false,
          show_email: false,
          show_whatsapp: false,
          show_location: true,
          show_sold_history: true,
        },
      });

      expect(res.error).toMatch(/already taken/i);
    });

    it("updateMyProfile scopes upsert to user.id and never writes role", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "user-1", email: "member@acredesk.in" } },
        error: null,
      });

      const capturedPayloads: Record<string, unknown>[] = [];
      let scopedIdFilter: unknown = null;

      mockFrom.mockImplementation(() => ({
        select: () => ({
          eq: () => ({
            neq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
        upsert: (payload: Record<string, unknown>) => {
          capturedPayloads.push(payload);
          return {
            eq: (_col: string, val: unknown) => {
              scopedIdFilter = val;
              return {
                select: () => ({
                  single: async () => ({
                    data: { ...payload, is_verified_seller: false },
                    error: null,
                  }),
                }),
              };
            },
          };
        },
      }));

      // Attempt to smuggle role: "superadmin" in input
      const res = await updateMyProfile({
        display_name: "Ananya Estates",
        username: "ananya-estates",
        city: "Bengaluru",
        state: "Karnataka",
        visibility_settings: {
          show_phone: false,
          show_email: true,
          show_whatsapp: false,
          show_location: true,
          show_sold_history: true,
        },
        ...({ role: "superadmin" } as Record<string, unknown>),
      });

      expect(res.success).toBe(true);
      expect(scopedIdFilter).toBe("user-1");
      expect(capturedPayloads).toHaveLength(1);
      expect(capturedPayloads[0]).not.toHaveProperty("role");
      expect(capturedPayloads[0].id).toBe("user-1");
      expect(capturedPayloads[0].username).toBe("ananya-estates");
    });

    it("updatePasswordFromSettings enforces auth, confirmation match, and calls updateUser", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
      const unauth = await updatePasswordFromSettings({
        newPassword: "newpassword123",
        confirmPassword: "newpassword123",
      });
      expect(unauth.error).toMatch(/Unauthorized/i);

      mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
      const mismatch = await updatePasswordFromSettings({
        newPassword: "newpassword123",
        confirmPassword: "differentpassword",
      });
      expect(mismatch.error).toMatch(/do not match/i);

      mockUpdateUser.mockResolvedValue({ error: null });
      const ok = await updatePasswordFromSettings({
        newPassword: "newpassword123",
        confirmPassword: "newpassword123",
      });
      expect(ok.success).toBe(true);
      expect(mockUpdateUser).toHaveBeenCalledWith({ password: "newpassword123" });
    });
  });

  describe("Member Auth Redirects", () => {
    it("loginUser redirects to /dashboard by default and blocks unsafe next paths", async () => {
      mockAdminFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { role: "dealer" }, error: null }),
          }),
        }),
      });
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: "user-1" } },
        error: null,
      });

      const fdDefault = new FormData();
      fdDefault.set("email", "member@example.com");
      fdDefault.set("password", "password123");
      await expect(loginUser(null, fdDefault)).rejects.toThrow("NEXT_REDIRECT:/dashboard");

      const fdEvil = new FormData();
      fdEvil.set("email", "member@example.com");
      fdEvil.set("password", "password123");
      fdEvil.set("next", "//evil.com");
      await expect(loginUser(null, fdEvil)).rejects.toThrow("NEXT_REDIRECT:/dashboard");

      const fdAdmin = new FormData();
      fdAdmin.set("email", "member@example.com");
      fdAdmin.set("password", "password123");
      fdAdmin.set("next", "/admin/dashboard");
      await expect(loginUser(null, fdAdmin)).rejects.toThrow("NEXT_REDIRECT:/dashboard");

      const fdValid = new FormData();
      fdValid.set("email", "member@example.com");
      fdValid.set("password", "password123");
      fdValid.set("next", "/dashboard/profile");
      await expect(loginUser(null, fdValid)).rejects.toThrow("NEXT_REDIRECT:/dashboard/profile");
    });
  });

  describe("DashboardLayout Navigation", () => {
    it("renders all 13 member navigation items and removes legacy Dealer Portal framing", () => {
      expect(MEMBER_NAVIGATION).toHaveLength(13);

      const html = renderToStaticMarkup(
        React.createElement(
          DashboardLayout,
          null,
          React.createElement("div", null, "Dashboard Content")
        )
      );

      expect(html).toContain("Member Portal");
      expect(html).not.toContain("Dealer Portal");

      const expectedItems = [
        { name: "Overview", href: "/dashboard" },
        { name: "My Profile", href: "/dashboard/profile" },
        { name: "My Listings", href: "/dashboard/inventory" },
        { name: "Add Property", href: "/dashboard/listings/new" },
        { name: "Enquiries Received", href: "/dashboard/enquiries-received" },
        { name: "My Enquiries", href: "/dashboard/enquiries" },
        { name: "Saved Properties", href: "/dashboard/saved" },
        { name: "Saved Searches", href: "/dashboard/saved-searches" },
        { name: "Compare Properties", href: "/dashboard/compare" },
        { name: "Subscription", href: "/dashboard/subscription" },
        { name: "Payments", href: "/dashboard/payments" },
        { name: "Notifications", href: "/dashboard/notifications" },
        { name: "Settings", href: "/dashboard/settings" },
      ];

      for (const item of expectedItems) {
        expect(html).toContain(item.name);
        expect(html).toContain(`href="${item.href}"`);
      }
    });
  });

  describe("Storefront Sold History Visibility", () => {
    it("hides soldHistory and zeroes soldCount when show_sold_history is false", async () => {
      const client = createDashboardMockClient(async ({ table }) => {
        if (table === "profiles") {
          return {
            data: [
              {
                id: "seller-1",
                username: "private-seller",
                display_name: "Private Seller",
                is_verified_seller: true,
                visibility_settings: {
                  show_phone: false,
                  show_email: false,
                  show_whatsapp: false,
                  show_location: true,
                  show_sold_history: false,
                },
                created_at: "2026-01-01T00:00:00Z",
              },
            ],
            error: null,
          };
        }
        if (table === "properties") {
          return {
            data: [
              {
                id: "prop-sold-1",
                title: "Sold Villa",
                type: "Villa",
                category: "villa",
                transaction_type: "sale",
                price: 15000000,
                address: "Whitefield",
                city: "Bengaluru",
                state: "Karnataka",
                country: "India",
                lat_lng: null,
                media_urls: [],
                status: "sold",
                dealer_id: "seller-1",
                specs: {},
                created_at: "2026-01-02T00:00:00Z",
                updated_at: "2026-02-01T00:00:00Z",
              },
            ],
            error: null,
          };
        }
        return { data: [], error: null };
      });

      const storefront = await getPublicSellerStorefrontByUsername("private-seller", {
        client: client as unknown as NonNullable<
          Parameters<typeof getPublicSellerStorefrontByUsername>[1]
        >["client"],
      });

      expect(storefront).not.toBeNull();
      expect(storefront?.soldHistory).toEqual([]);
      expect(storefront?.stats.soldCount).toBe(0);
    });
  });
});
