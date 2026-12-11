import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockGetUser,
  mockSignInWithPassword,
  mockSignUp,
  mockSignOut,
  mockResetPasswordForEmail,
  mockFrom,
  mockHeaders,
  mockRedirect,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockSignInWithPassword: vi.fn(),
  mockSignUp: vi.fn(),
  mockSignOut: vi.fn(),
  mockResetPasswordForEmail: vi.fn(),
  mockFrom: vi.fn(),
  mockHeaders: vi.fn(),
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      signOut: mockSignOut,
      resetPasswordForEmail: mockResetPasswordForEmail,
    },
  })),
  createAdminClient: vi.fn(async () => ({
    from: mockFrom,
  })),
}));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

import {
  createProperty,
  updateProperty,
  getPublishedProperties,
  deleteProperty,
  archiveMyListing,
  markListingAsSold,
} from "@/app/actions/properties";
import { saveListingDraftAction } from "@/app/actions/listing-wizard";
import {
  loginUser,
  signupUser,
  loginAdmin,
  requestPasswordReset,
} from "@/app/actions/auth";

function makeFormData(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) {
    fd.set(k, v);
  }
  return fd;
}

describe("Audit Security Regression Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.NEXT_PUBLIC_SITE_URL;
    mockHeaders.mockResolvedValue(
      new Headers({ host: "acredesk.test", "x-forwarded-proto": "https" })
    );
  });

  it("createProperty forces status='draft' for non-superadmin dealers (prevents moderation & entitlement bypass)", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "dealer-1" } },
      error: null,
    });
    const mockInsert = vi.fn().mockReturnValue({
      select: () => ({
        single: async () => ({ data: { id: "prop-1", status: "draft" }, error: null }),
      }),
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { id: "dealer-1", role: "dealer" }, error: null }),
            }),
          }),
        };
      }
      return { insert: mockInsert };
    });

    const res = await createProperty(
      null,
      makeFormData({
        title: "Bypass Attempt Villa",
        type: "villa",
        price: "15000000",
        address: "100 Main Road",
        city: "Bengaluru",
        lat: "12.9716",
        lng: "77.5946",
        status: "published",
      })
    );

    expect(res.success).toBe(true);
    expect(mockInsert.mock.calls[0][0].status).toBe("draft");
  });

  it("updateProperty prevents non-superadmin dealers from publishing or modifying suspended properties", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "dealer-1" } },
      error: null,
    });
    const mockUpdate = vi.fn().mockReturnValue({
      eq: () => ({
        select: () => ({
          single: async () => ({ data: { id: "prop-1", status: "draft" }, error: null }),
        }),
      }),
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { role: "dealer" }, error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: {
                dealer_id: "dealer-1",
                status: "draft",
                media_urls: [],
                specs: {},
              },
              error: null,
            }),
          }),
        }),
        update: mockUpdate,
      };
    });

    const res = await updateProperty(
      null,
      makeFormData({
        id: "prop-1",
        title: "Updated Draft",
        type: "villa",
        price: "15000000",
        address: "100 Main Road",
        city: "Bengaluru",
        lat: "12.9716",
        lng: "77.5946",
        status: "published",
      })
    );

    expect(res.success).toBe(true);
    expect(mockUpdate.mock.calls[0][0].status).toBe("draft");

    // Suspended property cannot be modified by dealer
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { role: "dealer" }, error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: {
                dealer_id: "dealer-1",
                status: "suspended",
                media_urls: [],
                specs: {},
              },
              error: null,
            }),
          }),
        }),
      };
    });

    const suspendedRes = await updateProperty(
      null,
      makeFormData({
        id: "prop-1",
        title: "Suspended Villa",
        type: "villa",
        price: "15000000",
        address: "100 Main Road",
        city: "Bengaluru",
        lat: "12.9716",
        lng: "77.5946",
      })
    );
    expect(suspendedRes.error).toMatch(/Suspended/i);
  });

  it("getPublishedProperties rejects unauthenticated and non-superadmin callers", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const unauth = await getPublishedProperties();
    expect(unauth.success).toBe(false);
    expect(unauth.data).toEqual([]);

    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "dealer-1" } },
      error: null,
    });
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { role: "dealer" }, error: null }),
        }),
      }),
    });
    const nonAdmin = await getPublishedProperties();
    expect(nonAdmin.success).toBe(false);
    expect(nonAdmin.data).toEqual([]);
  });

  it("deleteProperty prevents dealers from deleting published properties", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "dealer-1" } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { role: "dealer" }, error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: { dealer_id: "dealer-1", status: "published" },
              error: null,
            }),
          }),
        }),
      };
    });

    const res = await deleteProperty("prop-1");
    expect(res.error).toMatch(/Only draft listings/i);
  });

  it("signupUser grants free_first_listing entitlement idempotently on new member registration", async () => {
    const upsertCalls: Array<{ table: string; payload: unknown }> = [];
    mockFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
      upsert: vi.fn(async (payload: unknown) => {
        upsertCalls.push({ table, payload });
        return { error: null };
      }),
    }));
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: "new-user-1", identities: [{ id: "id-1" }] },
        session: null,
      },
      error: null,
    });

    const res = await signupUser(
      null,
      makeFormData({
        email: "newuser@example.com",
        password: "Password123",
        phone_number: "9876543210",
        display_name: "New Seller",
      })
    );

    expect(res?.success).toBe(true);
    const entCall = upsertCalls.find((c) => c.table === "listing_entitlements");
    expect(entCall).toBeDefined();
    expect(entCall?.payload).toMatchObject({
      user_id: "new-user-1",
      grant_type: "free_first_listing",
      status: "available",
    });
  });

  it("requestPasswordReset ignores spoofed origin header and uses NEXT_PUBLIC_SITE_URL when set", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://acredesk.in";
    mockHeaders.mockResolvedValue(
      new Headers({
        origin: "https://evil-attacker.com",
        host: "evil-attacker.com",
        "x-forwarded-host": "evil-attacker.com",
      })
    );
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { role: "dealer" }, error: null }),
        }),
      }),
    });
    mockResetPasswordForEmail.mockResolvedValue({ error: null });

    const res = await requestPasswordReset("dealer@example.com", false);
    expect(res?.success).toBe(true);
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
      "dealer@example.com",
      {
        redirectTo:
          "https://acredesk.in/auth/callback?next=%2Fforgot-password%3Fmode%3Dreset",
      }
    );
  });

  it("loginUser and loginAdmin verify credentials before checking role (prevents pre-auth role enumeration)", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });

    await loginUser(
      null,
      makeFormData({ email: "superadmin@acredesk.com", password: "wrongpassword" })
    );
    await loginAdmin(
      null,
      makeFormData({ email: "dealer@example.com", password: "wrongpassword" })
    );

    expect(mockSignInWithPassword).toHaveBeenCalledTimes(2);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("archiveMyListing blocks sellers from archiving suspended listings (prevents moderation bypass)", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "dealer-1" } },
      error: null,
    });
    const mockUpdate = vi.fn();
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { id: "prop-susp", dealer_id: "dealer-1", status: "suspended" },
            error: null,
          }),
        }),
      }),
      update: mockUpdate,
    });

    const res = await archiveMyListing("prop-susp");
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Suspended/i);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("markListingAsSold rejects non-published listings (suspended/draft)", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "dealer-1" } },
      error: null,
    });
    const mockUpdate = vi.fn();
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { id: "prop-susp", dealer_id: "dealer-1", status: "suspended" },
            error: null,
          }),
        }),
      }),
      update: mockUpdate,
    });

    const res = await markListingAsSold("prop-susp");
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Only published listings/i);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("saveListingDraftAction prevents reverting suspended or sold listings to draft", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "dealer-1" } },
      error: null,
    });
    const mockUpdate = vi.fn();
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: {
              id: "11111111-1111-4111-8111-111111111111",
              dealer_id: "dealer-1",
              status: "suspended",
              specs: {},
              media_urls: [],
            },
            error: null,
          }),
        }),
      }),
      update: mockUpdate,
    });

    const res = await saveListingDraftAction({
      propertyId: "11111111-1111-4111-8111-111111111111",
      title: "Attempted Bypass",
      category: "house",
      transaction_type: "sale",
    });

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/suspended/i);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
