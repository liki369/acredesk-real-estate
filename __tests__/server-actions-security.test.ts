import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockGetUser,
  mockSignInWithPassword,
  mockSignUp,
  mockSignOut,
  mockResetPasswordForEmail,
  mockUpdateUser,
  mockAdminListUsers,
  mockAdminUpdateUserById,
  mockAdminCreateUser,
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
  mockUpdateUser: vi.fn(),
  mockAdminListUsers: vi.fn(),
  mockAdminUpdateUserById: vi.fn(),
  mockAdminCreateUser: vi.fn(),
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
      updateUser: mockUpdateUser,
    },
  })),
  createAdminClient: vi.fn(async () => ({
    auth: {
      admin: {
        listUsers: mockAdminListUsers,
        updateUserById: mockAdminUpdateUserById,
        createUser: mockAdminCreateUser,
      },
    },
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
  loginUser,
  signupUser,
  loginAdmin,
  signupAdmin,
  requestPasswordReset,
  updateUserPassword,
} from "@/app/actions/auth";
import {
  createProperty,
  updateProperty,
  deleteProperty,
} from "@/app/actions/properties";
import {
  submitLead,
  updateLeadStage,
  deleteLead,
} from "@/app/actions/leads";

function makeFormData(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) {
    fd.set(k, v);
  }
  return fd;
}

describe("Phase 2 Security Remediation — Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeaders.mockResolvedValue(
      new Headers({ host: "acredesk.test", "x-forwarded-proto": "https" })
    );
  });

  describe("Auth Security (src/app/actions/auth.ts)", () => {
    it("signupUser rejects existing user in public.users and never calls updateUserById or listUsers", async () => {
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { role: "dealer" }, error: null }),
          }),
        }),
      });

      const res = await signupUser(
        null,
        makeFormData({
          email: "victim@example.com",
          password: "AttackerPassword123",
          phone_number: "9876543210",
        })
      );

      expect(res?.error).toMatch(/already exists/i);
      expect(mockAdminUpdateUserById).not.toHaveBeenCalled();
      expect(mockAdminListUsers).not.toHaveBeenCalled();
      expect(mockSignUp).not.toHaveBeenCalled();
    });

    it("signupUser rejects obfuscated duplicate user (empty identities) from Supabase signUp", async () => {
      const mockUpsert = vi.fn();
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
        upsert: mockUpsert,
      });
      mockSignUp.mockResolvedValue({
        data: { user: { id: "u-1", identities: [] }, session: null },
        error: null,
      });

      const res = await signupUser(
        null,
        makeFormData({
          email: "existing@example.com",
          password: "Password123",
          phone_number: "9876543210",
        })
      );

      expect(res?.error).toMatch(/already exists/i);
      expect(mockUpsert).not.toHaveBeenCalled();
      expect(mockAdminUpdateUserById).not.toHaveBeenCalled();
    });

    it("signupAdmin rejects unauthenticated callers", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

      const res = await signupAdmin(
        null,
        makeFormData({
          email: "newadmin@example.com",
          password: "Password123",
          phone_number: "9876543210",
        })
      );

      expect(res?.error).toMatch(/Unauthorized/i);
      expect(mockAdminCreateUser).not.toHaveBeenCalled();
      expect(mockAdminUpdateUserById).not.toHaveBeenCalled();
    });

    it("signupAdmin rejects non-superadmin callers (e.g. dealer)", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "dealer-1" } },
        error: null,
      });
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            single: async () => ({ data: { role: "dealer" }, error: null }),
          }),
        }),
      });

      const res = await signupAdmin(
        null,
        makeFormData({
          email: "newadmin@example.com",
          password: "Password123",
          phone_number: "9876543210",
        })
      );

      expect(res?.error).toMatch(/Forbidden/i);
      expect(mockAdminCreateUser).not.toHaveBeenCalled();
    });

    it("loginUser and loginAdmin never call listUsers() or auto-confirm on Invalid login credentials", async () => {
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      });
      mockSignInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: "Invalid login credentials" },
      });

      const userRes = await loginUser(
        null,
        makeFormData({ email: "user@example.com", password: "wrongpassword" })
      );
      const adminRes = await loginAdmin(
        null,
        makeFormData({ email: "admin@example.com", password: "wrongpassword" })
      );

      expect(userRes?.error).toBe("Invalid login credentials");
      expect(adminRes?.error).toBe("Invalid login credentials");
      expect(mockAdminListUsers).not.toHaveBeenCalled();
      expect(mockAdminUpdateUserById).not.toHaveBeenCalled();
    });

    it("requestPasswordReset enforces portal isolation and sends resetPasswordForEmail with /auth/callback", async () => {
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { role: "dealer" }, error: null }),
          }),
        }),
      });
      mockResetPasswordForEmail.mockResolvedValue({ error: null });

      const mismatch = await requestPasswordReset("dealer@example.com", true);
      expect(mismatch?.error).toMatch(/Public Portal/i);
      expect(mockResetPasswordForEmail).not.toHaveBeenCalled();

      const valid = await requestPasswordReset("dealer@example.com", false);
      expect(valid?.success).toBe(true);
      expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
        "dealer@example.com",
        {
          redirectTo:
            "https://acredesk.test/auth/callback?next=%2Fforgot-password%3Fmode%3Dreset",
        }
      );
    });

    it("updateUserPassword rejects unauthenticated sessions and updates when authenticated", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
      const unauthRes = await updateUserPassword("NewStrongPass123");
      expect(unauthRes?.error).toMatch(/invalid or has expired/i);
      expect(mockUpdateUser).not.toHaveBeenCalled();

      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: "user-1" } },
        error: null,
      });
      mockUpdateUser.mockResolvedValueOnce({ error: null });
      const authRes = await updateUserPassword("NewStrongPass123");
      expect(authRes?.success).toBe(true);
      expect(mockUpdateUser).toHaveBeenCalledWith({ password: "NewStrongPass123" });
    });
  });

  describe("Properties Server Actions Authorization (src/app/actions/properties.ts)", () => {
    it("createProperty rejects unauthenticated requests", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

      const res = await createProperty(
        null,
        makeFormData({
          title: "Luxury Villa",
          type: "villa",
          price: "25000000",
          address: "12 MG Road",
          city: "Bengaluru",
          lat: "12.9716",
          lng: "77.5946",
        })
      );

      expect(res.error).toMatch(/Unauthorized/i);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("createProperty rejects missing coordinates instead of injecting San Francisco defaults", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "dealer-1" } },
        error: null,
      });
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            single: async () => ({ data: { id: "dealer-1", role: "dealer" }, error: null }),
          }),
        }),
      });

      const res = await createProperty(
        null,
        makeFormData({
          title: "Luxury Villa",
          type: "villa",
          price: "25000000",
          address: "12 MG Road",
          city: "Bengaluru",
        })
      );

      expect(res.error).toBe("Validation failed");
    });

    it("createProperty sets dealer_id to authenticated user and omits fabricated title deed text", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "dealer-1" } },
        error: null,
      });
      const mockInsert = vi.fn().mockReturnValue({
        select: () => ({
          single: async () => ({ data: { id: "prop-1" }, error: null }),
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
          title: "Luxury Villa",
          type: "villa",
          price: "25000000",
          address: "12 MG Road",
          city: "Bengaluru",
          lat: "12.9716",
          lng: "77.5946",
        })
      );

      expect(res.success).toBe(true);
      const inserted = mockInsert.mock.calls[0][0];
      expect(inserted.dealer_id).toBe("dealer-1");
      expect(inserted.specs.description).not.toMatch(/clear title deed/i);
      expect(inserted.specs.description).not.toMatch(/verified zoning/i);
    });

    it("updateProperty and deleteProperty enforce ownership or superadmin role", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "dealer-other" } },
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
                data: { dealer_id: "dealer-owner", media_urls: [], specs: {} },
                error: null,
              }),
            }),
          }),
        };
      });

      const updateRes = await updateProperty(
        null,
        makeFormData({
          id: "prop-1",
          title: "Hijacked Villa",
          type: "villa",
          price: "100",
          address: "12 MG Road",
          city: "Bengaluru",
          lat: "12.9716",
          lng: "77.5946",
        })
      );
      expect(updateRes.error).toMatch(/Forbidden/i);

      const deleteRes = await deleteProperty("prop-1");
      expect(deleteRes.error).toMatch(/Forbidden/i);
    });
  });

  describe("Leads Server Actions Authorization (src/app/actions/leads.ts)", () => {
    it("submitLead remains callable by public visitors with valid payload", async () => {
      const mockInsert = vi.fn().mockResolvedValue({ error: null });
      mockFrom.mockImplementation((table: string) => {
        if (table === "users") {
          return {
            select: () => ({
              eq: () => ({
                limit: async () => ({ data: [{ id: "admin-1" }], error: null }),
              }),
            }),
          };
        }
        return { insert: mockInsert };
      });

      const res = await submitLead(
        null,
        makeFormData({
          name: "Priya Sharma",
          email: "priya@example.com",
          phone: "9876543210",
        })
      );

      expect(res?.success).toBe(true);
      expect(mockInsert).toHaveBeenCalledTimes(1);
    });

    it("updateLeadStage and deleteLead reject unauthenticated and unauthorized users", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
      const unauthUpdate = await updateLeadStage("lead-1", "contacted");
      expect(unauthUpdate.error).toMatch(/Unauthorized/i);

      mockGetUser.mockResolvedValue({
        data: { user: { id: "dealer-other" } },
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
                data: { assigned_agent_id: "admin-1" },
                error: null,
              }),
            }),
          }),
        };
      });

      const forbiddenUpdate = await updateLeadStage("lead-1", "contacted");
      expect(forbiddenUpdate.error).toMatch(/Forbidden/i);

      const forbiddenDelete = await deleteLead("lead-1");
      expect(forbiddenDelete.error).toMatch(/Forbidden/i);
    });

    it("updateLeadStage allows superadmin", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "admin-1" } },
        error: null,
      });
      const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
      mockFrom.mockImplementation((table: string) => {
        if (table === "users") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({ data: { role: "superadmin" }, error: null }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: { assigned_agent_id: "other-agent" },
                error: null,
              }),
            }),
          }),
          update: () => ({ eq: mockUpdateEq }),
        };
      });

      const res = await updateLeadStage("lead-1", "site_visit");
      expect(res.success).toBe(true);
      expect(mockUpdateEq).toHaveBeenCalledWith("id", "lead-1");
    });
  });
});
