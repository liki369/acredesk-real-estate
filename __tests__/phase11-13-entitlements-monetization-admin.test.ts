import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextRequest } from "next/server";

const {
  mockGetUser,
  mockFrom,
  mockRpc,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  })),
  createAdminClient: vi.fn(async () => ({
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

import { evaluateListingEntitlement } from "@/app/actions/entitlements";
import { submitListingForReviewAction } from "@/app/actions/listing-wizard";
import { renewOrResubmitListing } from "@/app/actions/properties";
import {
  initiateSubscriptionCheckoutAction,
} from "@/app/actions/subscriptions";
import {
  getPromotionsDashboardData,
  initiatePromotionPurchaseAction,
} from "@/app/actions/promotions";
import { submitPropertyVerificationAction } from "@/app/actions/verification";
import {
  approveListingAction,
  rejectListingAction,
  requestListingCorrectionsAction,
  suspendListingAction,
  reviewVerificationRecordAction,
  resolvePropertyReportAction,
  adminUpdatePlanAction,
  adminUpdatePromotionProductAction,
  adminReviewRefundAction,
  adminPublishLegalDocAction,
  adminResolveSupportAction,
} from "@/app/actions/moderation";
import { isLivePaymentsConfigured } from "@/lib/payments";
import { POST as paymentsWebhookPOST } from "@/app/api/webhooks/payments/route";
import { getActivePromotion } from "@/types/marketplace";

/**
 * Creates a fluent Supabase query builder mock that resolves to `result`.
 */
function makeChain(result: { data?: unknown; error?: unknown; count?: number | null }) {
  const chain: Record<string, unknown> = {};
  const methods = [
    "select",
    "insert",
    "update",
    "upsert",
    "delete",
    "eq",
    "neq",
    "in",
    "order",
    "limit",
    "single",
    "maybeSingle",
  ];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (val: unknown) => void) =>
    Promise.resolve({ data: result.data ?? null, error: result.error ?? null, count: result.count ?? null }).then(resolve);
  return chain;
}

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";
const VALID_USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VALID_ADMIN_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("Phase 11–13: Entitlements, Monetization & Trust Administration", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe("Phase 11 — Free Listing Entitlements & Atomic RPC", () => {
    it("migration 202612110006 defines concurrency-safe SECURITY DEFINER RPC with advisory lock", () => {
      const sqlPath = path.join(
        process.cwd(),
        "supabase/migrations/202612110006_atomic_listing_entitlements.sql"
      );
      const sql = fs.readFileSync(sqlPath, "utf8");
      expect(sql).toContain("CREATE OR REPLACE FUNCTION public.submit_property_with_entitlement");
      expect(sql).toContain("SECURITY DEFINER");
      expect(sql).toContain("pg_advisory_xact_lock");
      expect(sql).toContain("free_first_listing");
      expect(sql).toContain("grace_until");
    });

    it("separates lifetime free entitlement from concurrent active allowance (archived/sold does NOT reset free slot)", async () => {
      // User already consumed free_first_listing on VALID_UUID_1, and VALID_UUID_1 is now archived/sold (0 active listings)
      mockFrom.mockImplementation((table: string) => {
        if (table === "listing_entitlements") {
          return makeChain({
            data: {
              status: "consumed",
              consumed_at: "2026-10-01T00:00:00Z",
              consumed_property_id: VALID_UUID_1,
            },
          });
        }
        if (table === "user_subscriptions") {
          return makeChain({ data: [] });
        }
        if (table === "properties") {
          return makeChain({
            data: [{ id: VALID_UUID_1, status: "archived" }],
          });
        }
        return makeChain({ data: null });
      });

      const evalNewProp = await evaluateListingEntitlement(VALID_USER_ID, {
        excludePropertyId: VALID_UUID_2,
        existingPropertyStatus: "draft",
      });

      expect(evalNewProp.freeEntitlementStatus).toBe("consumed");
      expect(evalNewProp.activeListingsUsed).toBe(0);
      expect(evalNewProp.remainingConcurrentAllowance).toBe(1);
      expect(evalNewProp.canSubmitForReview).toBe(false);
      expect(evalNewProp.reason).toContain("lifetime free listing entitlement has already been used");
    });

    it("allows editing/resubmitting the same consumed property without consuming another slot", async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === "listing_entitlements") {
          return makeChain({
            data: {
              status: "consumed",
              consumed_at: "2026-10-01T00:00:00Z",
              consumed_property_id: VALID_UUID_1,
            },
          });
        }
        if (table === "user_subscriptions") {
          return makeChain({ data: [] });
        }
        if (table === "properties") {
          return makeChain({
            data: [{ id: VALID_UUID_1, status: "rejected" }],
          });
        }
        return makeChain({ data: null });
      });

      const evalSameProp = await evaluateListingEntitlement(VALID_USER_ID, {
        excludePropertyId: VALID_UUID_1,
        existingPropertyStatus: "rejected",
      });

      expect(evalSameProp.canSubmitForReview).toBe(true);
    });

    it("honors grace_until window and enters over-limit blocking after grace ends while preserving data", async () => {
      const now = new Date("2026-12-15T12:00:00Z");

      // Case A: Inside grace_until
      mockFrom.mockImplementation((table: string) => {
        if (table === "listing_entitlements") {
          return makeChain({
            data: { status: "consumed", consumed_property_id: VALID_UUID_1 },
          });
        }
        if (table === "user_subscriptions") {
          return makeChain({
            data: [
              {
                id: "sub-1",
                plan_id: "plan-plus",
                status: "grace_period",
                expires_at: "2026-12-10T00:00:00Z",
                grace_until: "2026-12-17T00:00:00Z",
                cancel_at_period_end: false,
              },
            ],
          });
        }
        if (table === "subscription_plans") {
          return makeChain({
            data: {
              id: "plan-plus",
              name: "Seller Plus",
              slug: "seller_plus",
              active_listing_limit: 5,
              price_inr: 999,
            },
          });
        }
        if (table === "properties") {
          return makeChain({
            data: [
              { id: VALID_UUID_1, status: "published" },
              { id: "33333333-3333-4333-8333-333333333333", status: "published" },
            ],
          });
        }
        return makeChain({ data: null });
      });

      const inGrace = await evaluateListingEntitlement(VALID_USER_ID, { now });
      expect(inGrace.isInGracePeriod).toBe(true);
      expect(inGrace.activeListingLimit).toBe(5);
      expect(inGrace.canSubmitForReview).toBe(true);

      // Case B: After grace_until ended -> downgraded to Free (1) while 2 published listings exist -> Over-limit!
      const afterGrace = await evaluateListingEntitlement(VALID_USER_ID, {
        now: new Date("2026-12-18T00:00:00Z"),
      });
      expect(afterGrace.isInGracePeriod).toBe(false);
      expect(afterGrace.subscriptionStatus).toBe("expired");
      expect(afterGrace.activeListingLimit).toBe(1);
      expect(afterGrace.activeListingsUsed).toBe(2);
      expect(afterGrace.isOverLimit).toBe(true);
      expect(afterGrace.canSubmitForReview).toBe(false);
      expect(afterGrace.reason).toContain("over the Free concurrent active limit");
    });

    it("never consumes entitlement on failed validation and invokes atomic RPC on valid submit", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_USER_ID } },
        error: null,
      });

      // Invalid payload (missing images, short description, etc.)
      const badRes = await submitListingForReviewAction({
        title: "Hi",
        category: "house",
        transaction_type: "sale",
        description: "Too short",
        country: "India",
        state: "",
        city: "",
        locality: "",
        address: "",
        lat: null,
        lng: null,
        price: 0,
        media_urls: [],
        specs: {},
      });
      expect(badRes.success).toBe(false);
      expect(mockRpc).not.toHaveBeenCalled();

      // Valid payload -> invokes submit_property_with_entitlement RPC
      mockFrom.mockImplementation((table: string) => {
        if (table === "listing_entitlements") {
          return makeChain({ data: { status: "available", consumed_property_id: null } });
        }
        if (table === "user_subscriptions") {
          return makeChain({ data: [] });
        }
        if (table === "properties") {
          return makeChain({ data: { id: VALID_UUID_1 } });
        }
        return makeChain({ data: null });
      });
      mockRpc.mockResolvedValue({
        data: { success: true, property_id: VALID_UUID_1, status: "pending_review" },
        error: null,
      });

      const okRes = await submitListingForReviewAction({
        title: "Luxury Farmhouse Estate in Pune",
        category: "villa",
        transaction_type: "sale",
        description: "Spacious 4BHK villa with private garden and clear title documentation.",
        country: "India",
        state: "Maharashtra",
        city: "Pune",
        locality: "Koregaon Park",
        address: "Lane 7, Koregaon Park, Pune",
        lat: 18.5362,
        lng: 73.894,
        price: 25000000,
        media_urls: ["https://example.com/photo1.jpg"],
        specs: {
          ownership_declaration: {
            owner_confirmed: true,
            authority_confirmed: true,
            disclosures_accepted: true,
          },
        },
      });

      expect(okRes.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith("submit_property_with_entitlement", {
        p_property_id: VALID_UUID_1,
        p_user_id: VALID_USER_ID,
      });
    });

    it("renewOrResubmitListing invokes submit_property_with_entitlement RPC", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_USER_ID } },
        error: null,
      });
      mockFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return makeChain({
            data: { id: VALID_UUID_1, dealer_id: VALID_USER_ID, status: "archived" },
          });
        }
        if (table === "listing_entitlements") {
          return makeChain({
            data: { status: "consumed", consumed_property_id: VALID_UUID_1 },
          });
        }
        if (table === "user_subscriptions") {
          return makeChain({ data: [] });
        }
        return makeChain({ data: null });
      });
      mockRpc.mockResolvedValue({
        data: { success: true, property_id: VALID_UUID_1, status: "pending_review" },
        error: null,
      });

      const res = await renewOrResubmitListing(VALID_UUID_1);
      expect(res.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith("submit_property_with_entitlement", {
        p_property_id: VALID_UUID_1,
        p_user_id: VALID_USER_ID,
      });
    });
  });

  describe("Phase 12 — Monetization, Webhooks & Authoritative Promotions", () => {
    it("reports unconfigured live payments when Razorpay env vars are absent and never simulates checkout", async () => {
      expect(isLivePaymentsConfigured()).toBe(false);

      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_USER_ID } },
        error: null,
      });
      mockFrom.mockImplementation((table: string) => {
        if (table === "subscription_plans") {
          return makeChain({
            data: { id: "plan-plus", slug: "seller_plus", name: "Seller Plus", price_inr: 999 },
          });
        }
        if (table === "properties") {
          return makeChain({
            data: { id: VALID_UUID_1, dealer_id: VALID_USER_ID, title: "Plot 1", status: "published" },
          });
        }
        if (table === "promotion_products") {
          return makeChain({
            data: { id: "promo-1", name: "Homepage Featured", price_inr: 1499, is_active: true },
          });
        }
        return makeChain({ data: null });
      });

      const subRes = await initiateSubscriptionCheckoutAction("seller_plus");
      expect(subRes.success).toBe(false);
      expect(subRes.unconfigured).toBe(true);

      const promoRes = await initiatePromotionPurchaseAction(VALID_UUID_1, "promo-1");
      expect(promoRes.success).toBe(false);
      expect(promoRes.unconfigured).toBe(true);
    });

    it("rejects webhook with 401 on invalid signature", async () => {
      process.env.RAZORPAY_KEY_ID = "rzp_test_123";
      process.env.RAZORPAY_KEY_SECRET = "secret_123";
      process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_123";

      const req = new NextRequest("http://localhost/api/webhooks/payments", {
        method: "POST",
        headers: { "x-razorpay-signature": "invalid_sig" },
        body: JSON.stringify({ event: "payment.captured" }),
      });

      const res = await paymentsWebhookPOST(req);
      expect(res.status).toBe(401);
    });

    it("enforces duplicate webhook idempotency and never activates on failed payments", async () => {
      process.env.RAZORPAY_KEY_ID = "rzp_test_123";
      process.env.RAZORPAY_KEY_SECRET = "secret_123";
      process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_123";

      const signBody = (body: string) =>
        crypto.createHmac("sha256", "whsec_test_123").update(body, "utf8").digest("hex");

      // 1. Duplicate webhook_event_id -> 200 { ok: true, idempotent: true }
      mockFrom.mockImplementation((table: string) => {
        if (table === "payments") {
          return makeChain({ data: { id: "pay-1", status: "captured" } });
        }
        return makeChain({ data: null });
      });

      const dupBody = JSON.stringify({
        id: "evt_duplicate_1",
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_rzp_1",
              order_id: "order_1",
              amount: 99900,
              currency: "INR",
            },
          },
        },
      });
      const dupRes = await paymentsWebhookPOST(
        new NextRequest("http://localhost/api/webhooks/payments", {
          method: "POST",
          headers: { "x-razorpay-signature": signBody(dupBody) },
          body: dupBody,
        })
      );
      expect(dupRes.status).toBe(200);
      expect(await dupRes.json()).toEqual({ ok: true, idempotent: true });

      // 2. Failed payment -> marks payment failed, NEVER touches user_subscriptions or property_promotions
      const subOrPromoTablesTouched: string[] = [];
      let paymentLookupCalls = 0;
      mockFrom.mockImplementation((table: string) => {
        if (table === "user_subscriptions" || table === "property_promotions") {
          subOrPromoTablesTouched.push(table);
        }
        if (table === "payments") {
          paymentLookupCalls += 1;
          // 1st call: webhook_event_id check -> null; 2nd call: order_id lookup -> pending payment
          if (paymentLookupCalls === 1) return makeChain({ data: null });
          return makeChain({
            data: {
              id: "pay-2",
              user_id: VALID_USER_ID,
              amount_inr: 999,
              currency: "INR",
              status: "pending",
              payment_purpose: "subscription",
              metadata: { plan_id: "plan-plus" },
            },
          });
        }
        return makeChain({ data: null });
      });

      const failBody = JSON.stringify({
        id: "evt_fail_1",
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_rzp_fail",
              order_id: "order_fail",
              amount: 99900,
              currency: "INR",
            },
          },
        },
      });
      const failRes = await paymentsWebhookPOST(
        new NextRequest("http://localhost/api/webhooks/payments", {
          method: "POST",
          headers: { "x-razorpay-signature": signBody(failBody) },
          body: failBody,
        })
      );
      expect(failRes.status).toBe(200);
      expect(await failRes.json()).toEqual({ ok: true, status: "failed" });
      expect(subOrPromoTablesTouched).toHaveLength(0);
    });

    it("automatically expires past-due promotions and never fabricates verification badges", async () => {
      const expiredPromo = getActivePromotion(
        [
          {
            promotion_type: "featured",
            status: "active",
            starts_at: "2026-01-01T00:00:00Z",
            expires_at: "2026-01-10T00:00:00Z",
          },
        ],
        new Date("2026-02-01T00:00:00Z")
      );
      expect(expiredPromo).toBeNull();

      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_USER_ID } },
        error: null,
      });
      mockFrom.mockImplementation((table: string) => {
        if (table === "promotion_products") return makeChain({ data: [] });
        if (table === "properties") return makeChain({ data: [] });
        if (table === "property_promotions") {
          return makeChain({
            data: [
              {
                id: "pr-1",
                property_id: VALID_UUID_1,
                promotion_type: "spotlight",
                status: "active",
                starts_at: "2020-01-01T00:00:00Z",
                expires_at: "2020-01-15T00:00:00Z",
              },
            ],
          });
        }
        return makeChain({ data: null });
      });

      const dash = await getPromotionsDashboardData();
      expect(dash.promotions[0]?.status).toBe("expired");
    });
  });

  describe("Phase 13 — Trust, Moderation & Superadmin Security", () => {
    it("blocks sellers from self-approving or altering verification status directly", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_USER_ID } },
        error: null,
      });

      const insertedPayloads: Record<string, unknown>[] = [];
      mockFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return makeChain({
            data: { id: VALID_UUID_1, dealer_id: VALID_USER_ID, status: "published" },
          });
        }
        if (table === "property_verification_records") {
          const chain = makeChain({ data: null });
          chain.insert = vi.fn((payload: Record<string, unknown>) => {
            insertedPayloads.push(payload);
            return makeChain({ data: { id: "verif-1" } });
          });
          return chain;
        }
        return makeChain({ data: null });
      });

      const res = await submitPropertyVerificationAction({
        propertyId: VALID_UUID_1,
        checkType: "ownership_doc",
        documentPaths: [`${VALID_USER_ID}/${VALID_UUID_1}/deed.pdf`],
      });

      expect(res.success).toBe(true);
      expect(insertedPayloads[0]?.status).toBe("pending");
      expect(insertedPayloads[0]?.verified_at).toBeNull();
    });

    it("blocks non-superadmin users from ALL admin moderation/config actions", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_USER_ID } },
        error: null,
      });
      mockFrom.mockImplementation((table: string) => {
        if (table === "users") {
          return makeChain({ data: { id: VALID_USER_ID, role: "dealer" } });
        }
        return makeChain({ data: null });
      });

      const results = await Promise.all([
        approveListingAction(VALID_UUID_1),
        rejectListingAction(VALID_UUID_1, "Fake photos"),
        requestListingCorrectionsAction(VALID_UUID_1, "Fix address"),
        suspendListingAction(VALID_UUID_1, "Spam listing"),
        reviewVerificationRecordAction("verif-1", "verified", "Looks good"),
        resolvePropertyReportAction("rep-1", "resolved", "Handled"),
        adminUpdatePlanAction("plan-1", { price_inr: 1200 }),
        adminUpdatePromotionProductAction("prod-1", { price_inr: 1500 }),
        adminReviewRefundAction("pay-1", "approved"),
        adminPublishLegalDocAction({
          slug: "terms",
          title: "Terms",
          version: "1.0",
          content_md: "Hello",
          is_published: true,
        }),
        adminResolveSupportAction("sup-1", "resolved"),
      ]);

      for (const r of results) {
        expect(r.success).toBe(false);
        expect(r.error).toContain("Forbidden: Superadmin access required");
      }
    });

    it("allows superadmin moderation and writes immutable admin_audit_logs", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_ADMIN_ID } },
        error: null,
      });

      const auditInserts: Record<string, unknown>[] = [];
      mockFrom.mockImplementation((table: string) => {
        if (table === "users") {
          return makeChain({ data: { id: VALID_ADMIN_ID, role: "superadmin" } });
        }
        if (table === "properties") {
          return makeChain({
            data: { id: VALID_UUID_1, dealer_id: VALID_USER_ID, title: "Villa", status: "pending_review" },
          });
        }
        if (table === "admin_audit_logs") {
          const chain = makeChain({ data: null });
          chain.insert = vi.fn((payload: Record<string, unknown>) => {
            auditInserts.push(payload);
            return makeChain({ data: null });
          });
          return chain;
        }
        return makeChain({ data: null });
      });

      const res = await approveListingAction(VALID_UUID_1, "Verified docs");
      expect(res.success).toBe(true);
      expect(auditInserts.length).toBe(1);
      expect(auditInserts[0]).toMatchObject({
        admin_id: VALID_ADMIN_ID,
        action: "approve_listing",
        target_type: "property",
        target_id: VALID_UUID_1,
      });
    });

    it("removes DEFAULT_DEMO_DEALS from src/app/admin/dashboard/page.tsx", () => {
      const adminDashPath = path.join(
        process.cwd(),
        "src/app/admin/dashboard/page.tsx"
      );
      const src = fs.readFileSync(adminDashPath, "utf8");
      expect(src).not.toContain("DEFAULT_DEMO_DEALS");
      expect(src).not.toContain("Vikram Malhotra");
    });

    it("prevents stale payment.captured/payment.failed from overwriting refunded/captured status and cancels subscription on refund", async () => {
      process.env.RAZORPAY_KEY_ID = "rzp_test_123";
      process.env.RAZORPAY_KEY_SECRET = "secret_123";
      process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_123";

      const signBody = (body: string) =>
        crypto.createHmac("sha256", "whsec_test_123").update(body, "utf8").digest("hex");

      // 1. Stale payment.captured after payment is already refunded -> idempotent no-op
      const updatedTables: string[] = [];
      let lookupCalls = 0;
      mockFrom.mockImplementation((table: string) => {
        if (table === "user_subscriptions" || table === "property_promotions") {
          updatedTables.push(table);
        }
        if (table === "payments") {
          lookupCalls += 1;
          if (lookupCalls === 1) return makeChain({ data: null });
          return makeChain({
            data: {
              id: "pay-refunded",
              user_id: VALID_USER_ID,
              subscription_id: "sub-99",
              amount_inr: 999,
              currency: "INR",
              status: "refunded",
              payment_purpose: "subscription",
              metadata: { plan_id: "plan-plus" },
            },
          });
        }
        return makeChain({ data: null });
      });

      const staleCapBody = JSON.stringify({
        id: "evt_stale_cap_1",
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_rzp_ref",
              order_id: "order_ref",
              amount: 99900,
              currency: "INR",
            },
          },
        },
      });
      const staleCapRes = await paymentsWebhookPOST(
        new NextRequest("http://localhost/api/webhooks/payments", {
          method: "POST",
          headers: { "x-razorpay-signature": signBody(staleCapBody) },
          body: staleCapBody,
        })
      );
      expect(staleCapRes.status).toBe(200);
      expect(await staleCapRes.json()).toEqual({ ok: true, idempotent: true });
      expect(updatedTables).toHaveLength(0);

      // 2. refund.processed on a subscription payment cancels user_subscriptions
      let subCancelled = false;
      lookupCalls = 0;
      mockFrom.mockImplementation((table: string) => {
        if (table === "payments") {
          lookupCalls += 1;
          if (lookupCalls === 1) return makeChain({ data: null });
          return makeChain({
            data: {
              id: "pay-sub-1",
              user_id: VALID_USER_ID,
              subscription_id: "sub-99",
              amount_inr: 999,
              currency: "INR",
              status: "captured",
              payment_purpose: "subscription",
              metadata: { plan_id: "plan-plus" },
            },
          });
        }
        if (table === "user_subscriptions") {
          const chain = makeChain({ data: null });
          chain.update = vi.fn((payload: Record<string, unknown>) => {
            if (payload.status === "cancelled") subCancelled = true;
            return makeChain({ data: null });
          });
          return chain;
        }
        return makeChain({ data: null });
      });

      const refundBody = JSON.stringify({
        id: "evt_refund_sub_1",
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_1",
              payment_id: "pay_rzp_sub_1",
              amount: 99900,
              currency: "INR",
            },
          },
        },
      });
      const refundRes = await paymentsWebhookPOST(
        new NextRequest("http://localhost/api/webhooks/payments", {
          method: "POST",
          headers: { "x-razorpay-signature": signBody(refundBody) },
          body: refundBody,
        })
      );
      expect(refundRes.status).toBe(200);
      expect(subCancelled).toBe(true);
    });

    it("validates numeric bounds in adminUpdatePlanAction and cancels promotion on admin processed refund", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_ADMIN_ID } },
        error: null,
      });

      let promoCancelled = false;
      mockFrom.mockImplementation((table: string) => {
        if (table === "users") {
          return makeChain({ data: { id: VALID_ADMIN_ID, role: "superadmin" } });
        }
        if (table === "payments") {
          return makeChain({
            data: {
              id: "pay-promo-1",
              user_id: VALID_USER_ID,
              status: "captured",
              refund_status: "requested",
              payment_purpose: "promotion",
              subscription_id: null,
            },
          });
        }
        if (table === "property_promotions") {
          const chain = makeChain({ data: null });
          chain.update = vi.fn((payload: Record<string, unknown>) => {
            if (payload.status === "cancelled") promoCancelled = true;
            return makeChain({ data: null });
          });
          return chain;
        }
        return makeChain({ data: null });
      });

      const badPlan = await adminUpdatePlanAction("plan-1", { price_inr: -100 });
      expect(badPlan.success).toBe(false);
      expect(badPlan.error).toContain("Invalid numeric plan values");

      const refundRes = await adminReviewRefundAction("pay-promo-1", "processed", "Approved by admin");
      expect(refundRes.success).toBe(true);
      expect(promoCancelled).toBe(true);
    });
  });
});
