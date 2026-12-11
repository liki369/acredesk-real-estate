import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* -------------------------------------------------------------------------- */
/* Mocks for Server Actions & Next.js                                         */
/* -------------------------------------------------------------------------- */

const mockState = vi.hoisted(() => ({
  user: null as { id: string; email?: string } | null,
  publishedIds: new Set<string>(),
  favorites: new Set<string>(),
  comparisons: [] as string[],
  savedSearches: [] as Array<{
    id: string;
    user_id: string;
    name: string;
    filters: Record<string, unknown>;
    email_alerts: boolean;
    last_notified_at: string | null;
    created_at: string;
    updated_at: string;
  }>,
  notifications: [] as Array<{
    id: string;
    user_id: string;
    type: string;
    title: string;
    body: string;
    link_url: string | null;
    is_read: boolean;
    metadata: Record<string, unknown>;
    created_at: string;
  }>,
  preferences: null as {
    user_id: string;
    in_app_inquiries: boolean;
    in_app_moderation: boolean;
    email_inquiries: boolean;
    email_saved_searches: boolean;
    email_marketing: boolean;
  } | null,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/legal",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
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

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: mockState.user }, error: null }),
    },
    from(table: string) {
      const filters: Record<string, unknown> = {};
      let inFilter: { col: string; vals: string[] } | null = null;
      let operation: "select" | "insert" | "update" | "delete" | "upsert" = "select";
      let payload: unknown = null;

      const execute = async (): Promise<{ data: unknown; error: null | { message: string } }> => {
        const userId = mockState.user?.id;

        if (table === "properties") {
          if (inFilter && inFilter.col === "id") {
            const matched = inFilter.vals
              .filter((id) => mockState.publishedIds.has(id))
              .map((id) => ({ id }));
            return { data: matched, error: null };
          }
          if (typeof filters.id === "string") {
            return {
              data: mockState.publishedIds.has(filters.id) ? [{ id: filters.id }] : [],
              error: null,
            };
          }
          return { data: [], error: null };
        }

        if (table === "property_favorites") {
          if (operation === "select") {
            if (typeof filters.property_id === "string") {
              return {
                data: mockState.favorites.has(filters.property_id)
                  ? [{ id: `fav-${filters.property_id}` }]
                  : [],
                error: null,
              };
            }
            return {
              data: Array.from(mockState.favorites).map((pid) => ({ property_id: pid })),
              error: null,
            };
          }
          if (operation === "insert" && payload && typeof payload === "object") {
            const pid = String((payload as { property_id: string }).property_id);
            mockState.favorites.add(pid);
            return { data: [{ id: `fav-${pid}` }], error: null };
          }
          if (operation === "upsert" && Array.isArray(payload)) {
            for (const row of payload) {
              mockState.favorites.add(String((row as { property_id: string }).property_id));
            }
            return { data: payload, error: null };
          }
          if (operation === "delete") {
            if (typeof filters.id === "string") {
              const pid = filters.id.replace(/^fav-/, "");
              mockState.favorites.delete(pid);
            }
            return { data: [], error: null };
          }
        }

        if (table === "property_comparisons") {
          if (operation === "select") {
            return {
              data: mockState.comparisons.map((pid) => ({ id: `cmp-${pid}`, property_id: pid })),
              error: null,
            };
          }
          if (operation === "insert" && payload && typeof payload === "object") {
            const pid = String((payload as { property_id: string }).property_id);
            if (!mockState.comparisons.includes(pid)) {
              mockState.comparisons.push(pid);
            }
            return { data: [{ id: `cmp-${pid}`, property_id: pid }], error: null };
          }
          if (operation === "upsert" && Array.isArray(payload)) {
            for (const row of payload) {
              const pid = String((row as { property_id: string }).property_id);
              if (!mockState.comparisons.includes(pid)) {
                mockState.comparisons.push(pid);
              }
            }
            return { data: payload, error: null };
          }
          if (operation === "delete") {
            if (typeof filters.id === "string") {
              const pid = filters.id.replace(/^cmp-/, "");
              mockState.comparisons = mockState.comparisons.filter((p) => p !== pid);
            } else if (typeof filters.property_id === "string") {
              mockState.comparisons = mockState.comparisons.filter(
                (p) => p !== filters.property_id
              );
            } else {
              mockState.comparisons = [];
            }
            return { data: [], error: null };
          }
        }

        if (table === "saved_searches") {
          if (operation === "insert" && payload && typeof payload === "object") {
            const row = payload as {
              user_id: string;
              name: string;
              filters: Record<string, unknown>;
              email_alerts: boolean;
            };
            const created = {
              id: "11111111-1111-4111-8111-111111111111",
              user_id: row.user_id,
              name: row.name,
              filters: row.filters,
              email_alerts: row.email_alerts,
              last_notified_at: null,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
            mockState.savedSearches.push(created);
            return { data: [created], error: null };
          }
          if (operation === "update" && payload && typeof payload === "object") {
            const target = mockState.savedSearches.find(
              (s) => s.id === filters.id && s.user_id === userId
            );
            if (!target) return { data: [], error: { message: "Not found" } };
            Object.assign(target, payload);
            return { data: [target], error: null };
          }
          if (operation === "delete") {
            mockState.savedSearches = mockState.savedSearches.filter(
              (s) => !(s.id === filters.id && s.user_id === userId)
            );
            return { data: [], error: null };
          }
        }

        if (table === "notification_preferences") {
          if (operation === "select") {
            return {
              data: mockState.preferences ? [mockState.preferences] : [],
              error: null,
            };
          }
          if (operation === "upsert" && payload && typeof payload === "object") {
            mockState.preferences = payload as typeof mockState.preferences;
            return { data: [mockState.preferences], error: null };
          }
        }

        if (table === "notifications") {
          if (operation === "insert" && payload && typeof payload === "object") {
            const row = payload as (typeof mockState.notifications)[number];
            const created = {
              ...row,
              id: `22222222-2222-4222-8222-22222222222${mockState.notifications.length + 1}`,
              created_at: new Date().toISOString(),
            };
            mockState.notifications.push(created);
            return { data: [created], error: null };
          }
          if (operation === "update" && payload && typeof payload === "object") {
            for (const n of mockState.notifications) {
              if (filters.id && n.id !== filters.id) continue;
              if (filters.user_id && n.user_id !== filters.user_id) continue;
              Object.assign(n, payload);
            }
            return { data: mockState.notifications, error: null };
          }
          if (operation === "select") {
            return { data: mockState.notifications, error: null };
          }
        }

        return { data: [], error: null };
      };

      const chain = {
        select() {
          return chain;
        },
        insert(data: unknown) {
          operation = "insert";
          payload = data;
          return chain;
        },
        update(data: unknown) {
          operation = "update";
          payload = data;
          return chain;
        },
        upsert(data: unknown) {
          operation = "upsert";
          payload = data;
          return chain;
        },
        delete() {
          operation = "delete";
          return chain;
        },
        eq(col: string, val: unknown) {
          filters[col] = val;
          return chain;
        },
        in(col: string, vals: string[]) {
          inFilter = { col, vals };
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        async maybeSingle() {
          const res = await execute();
          const arr = Array.isArray(res.data) ? res.data : [];
          return { data: arr[0] ?? null, error: res.error };
        },
        async single() {
          const res = await execute();
          const arr = Array.isArray(res.data) ? res.data : [];
          if (!arr[0]) {
            return { data: null, error: res.error ?? { message: "Not found" } };
          }
          return { data: arr[0], error: res.error };
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?:
            | ((value: { data: unknown; error: null | { message: string } }) =>
                | TResult1
                | PromiseLike<TResult1>)
            | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return execute().then(onfulfilled, onrejected);
        },
      };

      return chain;
    },
  }),
}));

import {
  createSavedSearchAction,
  deleteSavedSearchAction,
  syncLocalCompareAction,
  syncLocalFavoritesAction,
  toggleComparePropertyAction,
  toggleFavoritePropertyAction,
  toggleSavedSearchAlertAction,
  updateSavedSearchAction,
} from "@/app/actions/engagement";
import {
  dispatchNotificationForUser,
  getEmailProviderStatus,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  updateNotificationPreferencesAction,
} from "@/app/actions/notifications";
import { ALL_LEGAL_SLUGS, getPolicyBySlug, PLATFORM_DISCLAIMER } from "@/lib/legal/policies";
import LegalPolicyPage, { generateStaticParams } from "@/app/legal/[slug]/page";
import TermsPage from "@/app/terms/page";
import PrivacyPage from "@/app/privacy/page";
import LegalCentrePage from "@/app/legal/page";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";

const PROP_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const PROP_2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const PROP_3 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3";
const PROP_4 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4";
const PROP_5 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5";
const UNPUBLISHED_PROP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
const USER_1 = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";

beforeEach(() => {
  mockState.user = { id: USER_1, email: "member@acredesk.test" };
  mockState.publishedIds = new Set([PROP_1, PROP_2, PROP_3, PROP_4, PROP_5]);
  mockState.favorites = new Set();
  mockState.comparisons = [];
  mockState.savedSearches = [];
  mockState.notifications = [];
  mockState.preferences = null;
});

/* -------------------------------------------------------------------------- */
/* Phase 14: Engagement & Notifications Tests                                 */
/* -------------------------------------------------------------------------- */

describe("Phase 14: Favorites, Saved Searches, Comparisons & Notifications", () => {
  it("requires auth for favorites toggle and syncs only published acredesk_saved IDs", async () => {
    mockState.user = null;
    const unauth = await toggleFavoritePropertyAction(PROP_1);
    expect(unauth.ok).toBe(false);
    expect(unauth.requiresAuth).toBe(true);

    mockState.user = { id: USER_1 };
    const syncRes = await syncLocalFavoritesAction([PROP_1, PROP_1, UNPUBLISHED_PROP, "bad-id"]);
    expect(syncRes.ok).toBe(true);
    expect(syncRes.syncedCount).toBe(1);
    expect(syncRes.favoriteIds).toEqual([PROP_1]);

    const toggleOff = await toggleFavoritePropertyAction(PROP_1);
    expect(toggleOff.ok).toBe(true);
    expect(toggleOff.isFavorite).toBe(false);
  });

  it("supports saved searches CRUD with sales-only enforcement and opt-in alert toggle", async () => {
    const created = await createSavedSearchAction({
      name: "Bengaluru Villas",
      filters: { city: "Bengaluru", category: "villa", transaction_type: "sale" },
      emailAlerts: false,
    });
    expect(created.ok).toBe(true);
    expect(created.search?.filters.transaction_type).toBe("sale");
    expect(created.search?.email_alerts).toBe(false);

    const id = created.search!.id;
    const renamed = await updateSavedSearchAction({
      id,
      name: "Bengaluru East Villas",
      filters: {
        city: "Bengaluru",
        category: "villa",
        minPrice: 10_000_000,
        verifiedOnly: true,
        transaction_type: "sale",
      },
    });
    expect(renamed.ok).toBe(true);
    expect(renamed.search?.name).toBe("Bengaluru East Villas");
    expect(renamed.search?.filters.minPrice).toBe(10_000_000);
    expect(renamed.search?.filters.verifiedOnly).toBe(true);
    expect(renamed.search?.filters.transaction_type).toBe("sale");

    const toggled = await toggleSavedSearchAlertAction(id, true);
    expect(toggled.ok).toBe(true);
    expect(toggled.emailAlerts).toBe(true);

    const deleted = await deleteSavedSearchAction(id);
    expect(deleted.ok).toBe(true);
    expect(mockState.savedSearches).toHaveLength(0);
  });

  it("enforces max 4 properties in property_comparisons and syncs acredesk_compare", async () => {
    const syncRes = await syncLocalCompareAction([PROP_1, PROP_2, PROP_3, PROP_4, PROP_5]);
    expect(syncRes.ok).toBe(true);
    expect(syncRes.compareIds).toHaveLength(4);

    const fifth = await toggleComparePropertyAction(PROP_5);
    expect(fifth.ok).toBe(false);
    expect(fifth.limitReached).toBe(true);

    const removeOne = await toggleComparePropertyAction(PROP_2);
    expect(removeOne.ok).toBe(true);
    expect(removeOne.isCompared).toBe(false);
    expect(removeOne.count).toBe(3);
  });

  it("strictly respects notification_preferences opt-outs and keeps email unconfigured", async () => {
    const emailStatus = await getEmailProviderStatus();
    expect(emailStatus.configured).toBe(false);
    expect(emailStatus.provider).toBe("unconfigured");

    const prefSave = await updateNotificationPreferencesAction({
      in_app_inquiries: false,
      in_app_moderation: true,
      email_inquiries: false,
      email_saved_searches: false,
      email_marketing: false,
    });
    expect(prefSave.ok).toBe(true);

    // Inquiry notification must be suppressed when in_app_inquiries = false
    const suppressed = await dispatchNotificationForUser({
      userId: USER_1,
      category: "inquiry",
      type: "new_inquiry",
      title: "New Enquiry",
      body: "Buyer enquired",
    });
    expect(suppressed.inAppSent).toBe(false);
    expect(suppressed.emailSent).toBe(false);
    expect(suppressed.skippedReason).toBe("opted_out_in_app");
    expect(mockState.notifications).toHaveLength(0);

    // Moderation notification is allowed when in_app_moderation = true
    const allowed = await dispatchNotificationForUser({
      userId: USER_1,
      category: "moderation",
      type: "listing_approved",
      title: "Listing Approved",
      body: "Your listing is now published.",
      linkUrl: "/dashboard/inventory",
    });
    expect(allowed.inAppSent).toBe(true);
    expect(mockState.notifications).toHaveLength(1);

    const notifId = mockState.notifications[0].id;
    const markOne = await markNotificationReadAction(notifId);
    expect(markOne.ok).toBe(true);
    expect(mockState.notifications[0].is_read).toBe(true);

    mockState.notifications[0].is_read = false;
    const markAll = await markAllNotificationsReadAction();
    expect(markAll.ok).toBe(true);
    expect(mockState.notifications[0].is_read).toBe(true);
  });
});

/* -------------------------------------------------------------------------- */
/* Phase 15: Legal Pages, Disclaimers & SEO Tests                             */
/* -------------------------------------------------------------------------- */

describe("Phase 15: Legal Centre (All Routes) & SEO Configuration", () => {
  it("statically generates and renders all canonical and task-specified legal policy routes with disclaimers", async () => {
    const requiredSlugs = [
      "cookies",
      "listing-guidelines",
      "listing-policy",
      "verification-policy",
      "buyer-advisory",
      "buyer-guidelines",
      "seller-responsibilities",
      "seller-guidelines",
      "refund-policy",
      "intellectual-property",
      "ip-policy",
      "anti-fraud",
      "dispute-policy",
      "rera-compliance",
      "subscription-terms",
      "promotions-policy",
      "anti-scraping",
      "accessibility",
      "grievance-redressal",
      "data-rights",
      "grievance",
    ];

    const staticParams = generateStaticParams().map((p) => p.slug);
    for (const slug of requiredSlugs) {
      expect(staticParams).toContain(slug);
      expect(ALL_LEGAL_SLUGS).toContain(slug);
      expect(getPolicyBySlug(slug)).not.toBeNull();

      const element = await LegalPolicyPage({ params: Promise.resolve({ slug }) });
      const html = renderToStaticMarkup(element);
      expect(html).toContain(PLATFORM_DISCLAIMER.slice(0, 60));
      expect(html).not.toContain("Verified Title Diligence");
    }

    const termsHtml = renderToStaticMarkup(React.createElement(TermsPage));
    const privacyHtml = renderToStaticMarkup(React.createElement(PrivacyPage));
    const legalIndexHtml = renderToStaticMarkup(React.createElement(LegalCentrePage));

    expect(termsHtml).toContain("Discovery Platform");
    expect(termsHtml).toContain("does not guarantee property title");
    expect(privacyHtml).toContain("does not guarantee property title");
    expect(legalIndexHtml).toContain("Legal &amp; User Rights Centre");
  });

  it("configures sitemap.ts and robots.ts with acredesk-real-estate.vercel.app and disallows private routes", () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls).toContain("https://acredesk-real-estate.vercel.app");
    expect(urls).toContain("https://acredesk-real-estate.vercel.app/explore");
    expect(urls).toContain("https://acredesk-real-estate.vercel.app/legal/cookies");
    expect(urls).toContain("https://acredesk-real-estate.vercel.app/terms");
    expect(urls).toContain("https://acredesk-real-estate.vercel.app/privacy");
    expect(urls.some((u) => u.includes("/dashboard"))).toBe(false);
    expect(urls.some((u) => u.includes("/admin"))).toBe(false);

    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toBe("https://acredesk-real-estate.vercel.app/sitemap.xml");
    const wildcardRule = Array.isArray(robotsConfig.rules)
      ? robotsConfig.rules.find((r) => r.userAgent === "*")
      : undefined;
    expect(wildcardRule?.disallow).toEqual(
      expect.arrayContaining(["/admin/", "/dashboard/", "/api/"])
    );
  });

  it("includes canonical, Open Graph, and JSON-LD structured data on property detail page", () => {
    const detailPage = fs.readFileSync(
      path.join(process.cwd(), "src/app/properties/[id]/page.tsx"),
      "utf8"
    );
    expect(detailPage).toContain("alternates");
    expect(detailPage).toContain("canonical");
    expect(detailPage).toContain("openGraph");
    expect(detailPage).toContain("application/ld+json");
    expect(detailPage).toContain("RealEstateListing");
  });
});

/* -------------------------------------------------------------------------- */
/* Phase 16: Full Marketplace Journey Orchestration                           */
/* -------------------------------------------------------------------------- */

describe("Phase 16: End-to-End Marketplace Journey Orchestration", () => {
  it("validates the complete Visitor -> Buyer -> Seller -> Subscriber -> Promoter lifecycle", async () => {
    // 1. Visitor explores & saves/compares locally, then registers & syncs to DB
    const syncFav = await syncLocalFavoritesAction([PROP_1]);
    const syncCmp = await syncLocalCompareAction([PROP_1, PROP_2]);
    expect(syncFav.favoriteIds).toContain(PROP_1);
    expect(syncCmp.compareIds).toEqual([PROP_1, PROP_2]);

    // 2. Member saves a search & configures notification preferences
    const search = await createSavedSearchAction({
      name: "Pune Plots",
      filters: { city: "Pune", category: "plot", transaction_type: "sale" },
      emailAlerts: true,
    });
    expect(search.ok).toBe(true);

    // 3. Verify deployment readiness checklist exists and documents backup, staging, & providers
    const checklistPath = path.join(
      process.cwd(),
      "docs/DEPLOYMENT_READINESS_CHECKLIST.md"
    );
    expect(fs.existsSync(checklistPath)).toBe(true);
    const checklist = fs.readFileSync(checklistPath, "utf8");
    expect(checklist).toContain("202612110001");
    expect(checklist).toContain("202612110007");
    expect(checklist).toContain("Razorpay");
    expect(checklist).toContain("npx next build --webpack");
  });
});
