import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetUser,
  mockFrom,
  mockAdminFrom,
  mockStorageFrom,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockAdminFrom: vi.fn(),
  mockStorageFrom: vi.fn(),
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
    from: mockAdminFrom,
    storage: {
      from: mockStorageFrom,
    },
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

import {
  removePropertyFileAction,
  reorderPropertyMediaAction,
  saveListingDraftAction,
  submitListingForReviewAction,
  uploadPropertyFileAction,
} from "@/app/actions/listing-wizard";
import {
  archiveMyListing,
  deleteDraftListing,
  markListingAsSold,
  renewOrResubmitListing,
} from "@/app/actions/properties";
import { submitPropertyEnquiryAction } from "@/app/actions/marketplace";
import {
  listReceivedEnquiries,
  replyToReceivedEnquiry,
  scheduleSiteVisit,
  sendEnquiryMessage,
  updateEnquiryStatus,
  withdrawEnquiry,
} from "@/app/actions/inquiries";
import {
  buildScopedStoragePath,
  STORAGE_BUCKETS,
} from "@/lib/storage/validation";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const PROP_1 = "33333333-3333-4333-8333-333333333333";
const INQ_1 = "44444444-4444-4444-8444-444444444444";

function makePngBytes(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(32);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR chunk length (13) + "IHDR"
  buf.set([0x00, 0x00, 0x00, 0x0d], 8);
  buf.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return buf;
}

describe("Phases 8-10 — Listing Wizard, Management & Enquiries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // =========================================================================
  // Phase 8: Wizard Draft vs Submit & Sales-Only Scope
  // =========================================================================
  describe("Phase 8 — Property Listing Wizard", () => {
    it("rejects rental transaction_type on draft save and submit", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      const draftRes = await saveListingDraftAction({
        title: "Rental Villa",
        category: "villa",
        transaction_type: "rent",
      });
      expect(draftRes.success).toBe(false);
      expect(draftRes.error).toMatch(/disabled|sale/i);

      const submitRes = await submitListingForReviewAction({
        title: "Rental Villa",
        category: "villa",
        transaction_type: "rent",
        description: "A nice villa available for rent in Bengaluru.",
        country: "India",
        state: "Karnataka",
        city: "Bengaluru",
        locality: "Whitefield",
        address: "12 Main Road",
        lat: null,
        lng: null,
        price: 50000,
        media_urls: ["https://example.com/a.jpg"],
        specs: {
          ownership_declaration: {
            owner_confirmed: true,
            authority_confirmed: true,
            disclosures_accepted: true,
          },
        },
      });
      expect(submitRes.success).toBe(false);
      expect(submitRes.error).toMatch(/disabled|sale/i);
    });

    it("saving a draft creates a draft property without consuming listing_entitlements", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      const entitlementUpdates: unknown[] = [];
      const activityInserts: unknown[] = [];

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            insert: () => ({
              select: () => ({
                single: async () => ({
                  data: { id: PROP_1, updated_at: "2026-12-11T00:00:00Z" },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "listing_entitlements") {
          return {
            update: (payload: unknown) => {
              entitlementUpdates.push(payload);
              return { eq: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }) };
            },
          };
        }
        if (table === "property_activity_logs") {
          return {
            insert: async (payload: unknown) => {
              activityInserts.push(payload);
              return { error: null };
            },
          };
        }
        return {};
      });

      const res = await saveListingDraftAction({
        title: "4 BHK Draft Villa",
        category: "villa",
        transaction_type: "sale",
        city: "Bengaluru",
      });

      expect(res.success).toBe(true);
      expect(res.data?.propertyId).toBe(PROP_1);
      expect(entitlementUpdates).toHaveLength(0);
      expect(activityInserts).toHaveLength(1);
    });

    it("submitListingForReviewAction consumes free_first_listing only on non-draft submission", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      const entitlementUpdates: unknown[] = [];
      let propertyStatusSet: string | null = null;

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: (col: string) => {
                if (col === "id") {
                  return {
                    single: async () => ({
                      data: { id: PROP_1, dealer_id: USER_A },
                      error: null,
                    }),
                  };
                }
                return Promise.resolve({ data: [{ id: PROP_1, status: "draft" }], error: null });
              },
            }),
            update: (payload: Record<string, unknown>) => {
              propertyStatusSet = payload.status as string;
              return {
                eq: async () => ({ error: null }),
              };
            },
          };
        }
        if (table === "listing_entitlements") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: { status: "available", consumed_at: null },
                    error: null,
                  }),
                }),
              }),
            }),
            update: (payload: unknown) => {
              entitlementUpdates.push(payload);
              return {
                eq: () => ({
                  eq: () => ({
                    eq: async () => ({ error: null }),
                  }),
                }),
              };
            },
          };
        }
        if (table === "user_subscriptions") {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "property_activity_logs") {
          return { insert: async () => ({ error: null }) };
        }
        return {};
      });

      const res = await submitListingForReviewAction({
        propertyId: PROP_1,
        title: "4 BHK Luxury Villa in Whitefield",
        category: "villa",
        transaction_type: "sale",
        description: "Spacious independent villa with landscaped garden and clear title.",
        country: "India",
        state: "Karnataka",
        city: "Bengaluru",
        locality: "Whitefield",
        address: "42 Palm Avenue, Whitefield",
        lat: 12.9716,
        lng: 77.5946,
        price: 18500000,
        media_urls: ["https://cdn.example.com/villa.png"],
        specs: {
          ownership_declaration: {
            owner_confirmed: true,
            authority_confirmed: true,
            disclosures_accepted: true,
          },
        },
      });

      expect(res.success).toBe(true);
      expect(res.data?.status).toBe("pending_review");
      expect(propertyStatusSet).toBe("pending_review");
      expect(entitlementUpdates).toHaveLength(1);
    });
  });

  // =========================================================================
  // Phase 8: Hardened Upload Validation & Orphan Cleanup
  // =========================================================================
  describe("Phase 8 — Hardened Storage Upload & Orphan Cleanup", () => {
    it("rejects spoofed magic bytes and undersized image dimensions", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: PROP_1,
                    dealer_id: USER_A,
                    media_urls: [],
                    specs: {},
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      // 1. Spoofed file claiming image/png with plain ASCII bytes
      const spoofedFile = new File(["not-a-png"], "fake.png", {
        type: "image/png",
      });
      const fd1 = new FormData();
      fd1.set("propertyId", PROP_1);
      fd1.set("bucket", STORAGE_BUCKETS.MEDIA);
      fd1.set("file", spoofedFile);

      const res1 = await uploadPropertyFileAction(fd1);
      expect(res1.success).toBe(false);
      expect(res1.error).toMatch(/magic bytes|signature/i);

      // 2. Undersized PNG (200x200 < 600x400)
      const tinyPng = new File([makePngBytes(200, 200) as unknown as BlobPart], "tiny.png", {
        type: "image/png",
      });
      const fd2 = new FormData();
      fd2.set("propertyId", PROP_1);
      fd2.set("bucket", STORAGE_BUCKETS.MEDIA);
      fd2.set("file", tinyPng);

      const res2 = await uploadPropertyFileAction(fd2);
      expect(res2.success).toBe(false);
      expect(res2.error).toMatch(/dimensions/i);
    });

    it("enforces per-property 15-image quota and scoped {user_id}/{property_id} path", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      const scopedPath = buildScopedStoragePath({
        userId: USER_A,
        propertyId: PROP_1,
        detectedMimeType: "image/png",
      });
      expect(scopedPath.startsWith(`${USER_A}/${PROP_1}/`)).toBe(true);

      const fifteenUrls = Array.from({ length: 15 }, (_, i) => `https://cdn.test/${i}.png`);
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: PROP_1,
                    dealer_id: USER_A,
                    media_urls: fifteenUrls,
                    specs: {},
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const validPng = new File([makePngBytes(800, 600) as unknown as BlobPart], "photo.png", {
        type: "image/png",
      });
      const fd = new FormData();
      fd.set("propertyId", PROP_1);
      fd.set("bucket", STORAGE_BUCKETS.MEDIA);
      fd.set("file", validPng);

      const res = await uploadPropertyFileAction(fd);
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/15/);
    });

    it("cleans up orphaned storage files when removing media", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });
      const removeMock = vi.fn(async () => ({ error: null }));
      mockStorageFrom.mockReturnValue({ remove: removeMock });

      const mediaUrl = `https://xyz.supabase.co/storage/v1/object/public/property-media/${USER_A}/${PROP_1}/photo1.png`;

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: PROP_1,
                    dealer_id: USER_A,
                    media_urls: [mediaUrl],
                    specs: {},
                  },
                  error: null,
                }),
              }),
            }),
            update: () => ({
              eq: async () => ({ error: null }),
            }),
          };
        }
        return {};
      });

      const res = await removePropertyFileAction({
        propertyId: PROP_1,
        bucket: STORAGE_BUCKETS.MEDIA,
        filePathOrUrl: mediaUrl,
      });

      expect(res.success).toBe(true);
      expect(removeMock).toHaveBeenCalledWith([`${USER_A}/${PROP_1}/photo1.png`]);
    });
  });

  // =========================================================================
  // Phase 9: Owner-Only Listing Management
  // =========================================================================
  describe("Phase 9 — Owner-Scoped Listing Management", () => {
    it("blocks cross-user archive, mark-sold, and delete-draft", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_B } }, error: null });

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: PROP_1,
                    dealer_id: USER_A,
                    status: "draft",
                    media_urls: [],
                    specs: {},
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const archiveRes = await archiveMyListing(PROP_1);
      expect(archiveRes.success).toBe(false);
      expect(archiveRes.error).toMatch(/forbidden/i);

      const soldRes = await markListingAsSold(PROP_1);
      expect(soldRes.success).toBe(false);
      expect(soldRes.error).toMatch(/forbidden/i);

      const deleteRes = await deleteDraftListing(PROP_1);
      expect(deleteRes.success).toBe(false);
      expect(deleteRes.error).toMatch(/forbidden/i);
    });

    it("archiving sets status='archived' & archived_at, preserves entitlement, and logs activity", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      let updatedPayload: Record<string, unknown> = {};
      const activityLogs: unknown[] = [];
      let entitlementTouched = false;

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: { id: PROP_1, dealer_id: USER_A, status: "published" },
                  error: null,
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              updatedPayload = payload;
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        if (table === "property_activity_logs") {
          return {
            insert: async (payload: unknown) => {
              activityLogs.push(payload);
              return { error: null };
            },
          };
        }
        if (table === "listing_entitlements") {
          entitlementTouched = true;
        }
        return {};
      });

      const res = await archiveMyListing(PROP_1);
      expect(res.success).toBe(true);
      expect(updatedPayload.status).toBe("archived");
      expect(typeof updatedPayload.archived_at).toBe("string");
      expect(entitlementTouched).toBe(false);
      expect(activityLogs).toHaveLength(1);
    });
  });

  // =========================================================================
  // Phase 10: Buyer/Seller Enquiry Permissions, Transitions & Rate Limiting
  // =========================================================================
  describe("Phase 10 — Enquiries & Communication", () => {
    it("blocks cross-user message, reply, status update, site visit, and withdrawal", async () => {
      const OUTSIDER = "99999999-9999-4999-8999-999999999999";
      mockGetUser.mockResolvedValue({ data: { user: { id: OUTSIDER } }, error: null });

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "property_inquiries") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: INQ_1,
                    buyer_id: USER_A,
                    seller_id: USER_B,
                    status: "new",
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const msgRes = await sendEnquiryMessage({
        inquiryId: INQ_1,
        body: "Trying to intrude on thread",
      });
      expect(msgRes.success).toBe(false);
      expect(msgRes.error).toMatch(/forbidden/i);

      const replyRes = await replyToReceivedEnquiry({
        inquiryId: INQ_1,
        body: "Spoofed seller reply",
      });
      expect(replyRes.success).toBe(false);
      expect(replyRes.error).toMatch(/forbidden/i);

      const statusRes = await updateEnquiryStatus({
        inquiryId: INQ_1,
        status: "contacted",
      });
      expect(statusRes.success).toBe(false);
      expect(statusRes.error).toMatch(/forbidden/i);

      const visitRes = await scheduleSiteVisit({
        inquiryId: INQ_1,
        scheduledAt: "2026-12-20T10:00:00Z",
      });
      expect(visitRes.success).toBe(false);
      expect(visitRes.error).toMatch(/forbidden/i);

      const withdrawRes = await withdrawEnquiry(INQ_1);
      expect(withdrawRes.success).toBe(false);
      expect(withdrawRes.error).toMatch(/forbidden/i);
    });

    it("validates enquiry status transitions and rejects closed -> new", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_B } }, error: null });

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "property_inquiries") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: INQ_1,
                    buyer_id: USER_A,
                    seller_id: USER_B,
                    status: "closed",
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const res = await updateEnquiryStatus({
        inquiryId: INQ_1,
        status: "new",
      });
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/cannot transition/i);
    });

    it("enforces message rate limiting when 10+ messages are sent in 60s", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      const tenRecent = Array.from({ length: 10 }, (_, i) => ({ id: `m-${i}` }));
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "property_inquiries") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: INQ_1,
                    buyer_id: USER_A,
                    seller_id: USER_B,
                    status: "contacted",
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "inquiry_messages") {
          return {
            select: () => ({
              eq: () => ({
                gte: async () => ({ data: tenRecent, error: null }),
              }),
            }),
          };
        }
        return {};
      });

      const res = await sendEnquiryMessage({
        inquiryId: INQ_1,
        body: "Spamming too fast",
      });
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/rate limit/i);
    });

    it("listReceivedEnquiries preserves legacy public.leads including property_id: null", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_B } }, error: null });

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "property_inquiries") {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({ data: [], error: null }),
              }),
            }),
          };
        }
        if (table === "leads") {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [
                      {
                        id: "9f8ffde4-14ad-46b8-be53-16ad181b3b29",
                        property_id: null,
                        stage: "closed",
                        customer_info: { name: "Legacy Lead", email: "old@test.com" },
                        created_at: "2026-08-26T00:00:00Z",
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        return {};
      });

      const res = await listReceivedEnquiries();
      expect(res.success).toBe(true);
      expect(res.legacyLeads).toHaveLength(1);
      expect(res.legacyLeads[0].id).toBe("9f8ffde4-14ad-46b8-be53-16ad181b3b29");
      expect(res.legacyLeads[0].property_id).toBeNull();
    });

    it("blocks replyToReceivedEnquiry and scheduleSiteVisit on closed/archived enquiries", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_B } }, error: null });

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "property_inquiries") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: INQ_1,
                    buyer_id: USER_A,
                    seller_id: USER_B,
                    status: "closed",
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const replyRes = await replyToReceivedEnquiry({
        inquiryId: INQ_1,
        body: "Following up on closed enquiry",
      });
      expect(replyRes.success).toBe(false);
      expect(replyRes.error).toMatch(/closed/i);

      const visitRes = await scheduleSiteVisit({
        inquiryId: INQ_1,
        scheduledAt: "2026-12-25T10:00:00Z",
      });
      expect(visitRes.success).toBe(false);
      expect(visitRes.error).toMatch(/closed/i);
    });

    it("enforces rate limiting on submitPropertyEnquiryAction when 5+ enquiries are sent in 60s", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      const fiveRecent = Array.from({ length: 5 }, (_, i) => ({ id: `inq-${i}` }));
      mockFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  single: async () => ({
                    data: {
                      id: PROP_1,
                      title: "Luxury Villa",
                      dealer_id: USER_B,
                      status: "published",
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "property_inquiries") {
          return {
            select: () => ({
              eq: () => ({
                gte: async () => ({ data: fiveRecent, error: null }),
              }),
            }),
          };
        }
        return {};
      });

      const res = await submitPropertyEnquiryAction({
        propertyId: PROP_1,
        message: "Interested in scheduling a visit for this property.",
        requestType: "enquiry",
      });
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/too quickly/i);
    });
  });

  describe("Regression Hardening — Media URLs, Resubmission & Status Guards", () => {
    it("rejects javascript: media URLs on draft save and arbitrary URL injection on reorder", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      const draftRes = await saveListingDraftAction({
        title: "XSS Test",
        category: "house",
        transaction_type: "sale",
        media_urls: ["javascript:alert(1)"],
      });
      expect(draftRes.success).toBe(false);

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: PROP_1,
                    dealer_id: USER_A,
                    media_urls: ["https://cdn.test/legit.png"],
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const reorderRes = await reorderPropertyMediaAction({
        propertyId: PROP_1,
        mediaUrls: ["https://evil.test/injected.png"],
      });
      expect(reorderRes.success).toBe(false);
      expect(reorderRes.error).toMatch(/existing uploaded images/i);
    });

    it("rejects renewOrResubmitListing on already published listings and allows resubmitting same rejected free listing", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: { id: PROP_1, dealer_id: USER_A, status: "published" },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      const pubRes = await renewOrResubmitListing(PROP_1);
      expect(pubRes.success).toBe(false);
      expect(pubRes.error).toMatch(/cannot be renewed/i);

      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "properties") {
          return {
            select: () => ({
              eq: (col: string) => {
                if (col === "id") {
                  return {
                    single: async () => ({
                      data: { id: PROP_1, dealer_id: USER_A, status: "rejected" },
                      error: null,
                    }),
                  };
                }
                return Promise.resolve({
                  data: [{ id: PROP_1, status: "rejected" }],
                  error: null,
                });
              },
            }),
            update: () => ({ eq: async () => ({ error: null }) }),
          };
        }
        if (table === "listing_entitlements") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: { status: "consumed", consumed_property_id: PROP_1 },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "user_subscriptions") {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "property_activity_logs") {
          return { insert: async () => ({ error: null }) };
        }
        return {};
      });

      const rejRes = await renewOrResubmitListing(PROP_1);
      expect(rejRes.success).toBe(true);
    });
  });
});
