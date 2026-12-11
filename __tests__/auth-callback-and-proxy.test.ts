import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const {
  mockExchangeCodeForSession,
  mockVerifyOtp,
  mockProxyGetUser,
  mockProxyFrom,
} = vi.hoisted(() => ({
  mockExchangeCodeForSession: vi.fn(),
  mockVerifyOtp: vi.fn(),
  mockProxyGetUser: vi.fn(),
  mockProxyFrom: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
      verifyOtp: mockVerifyOtp,
    },
  })),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn((_url: string, key: string) => {
    if (key === process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return { from: mockProxyFrom };
    }
    return {
      auth: {
        getUser: mockProxyGetUser,
      },
    };
  }),
}));

import { GET as authCallbackGet } from "@/app/auth/callback/route";
import { proxy } from "@/proxy";

describe("Auth Callback & Route Proxy Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
  });

  describe("/auth/callback", () => {
    it("exchanges PKCE code and redirects to sanitized relative next path", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ error: null });

      const req = new NextRequest(
        "https://acredesk.test/auth/callback?code=pkce-code-123&next=%2Fforgot-password%3Fmode%3Dreset"
      );
      const res = await authCallbackGet(req);

      expect(mockExchangeCodeForSession).toHaveBeenCalledWith("pkce-code-123");
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        "https://acredesk.test/forgot-password?mode=reset"
      );
    });

    it("blocks open-redirect attempts in next parameter", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ error: null });

      for (const maliciousNext of ["https://evil.com", "//evil.com", "/\\evil.com"]) {
        const req = new NextRequest(
          `https://acredesk.test/auth/callback?code=pkce-code-123&next=${encodeURIComponent(
            maliciousNext
          )}`
        );
        const res = await authCallbackGet(req);
        expect(res.headers.get("location")).toBe("https://acredesk.test/");
      }
    });

    it("verifies token_hash OTP recovery links", async () => {
      mockVerifyOtp.mockResolvedValue({ error: null });

      const req = new NextRequest(
        "https://acredesk.test/auth/callback?token_hash=hash-abc&type=recovery&next=%2Fadmin%2Fforgot-password%3Fmode%3Dreset"
      );
      const res = await authCallbackGet(req);

      expect(mockVerifyOtp).toHaveBeenCalledWith({
        token_hash: "hash-abc",
        type: "recovery",
      });
      expect(res.headers.get("location")).toBe(
        "https://acredesk.test/admin/forgot-password?mode=reset"
      );
    });

    it("redirects to /login?error=AuthCallbackFailed when exchange fails or params are missing", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ error: { message: "bad code" } });

      const failedReq = new NextRequest(
        "https://acredesk.test/auth/callback?code=bad-code"
      );
      const failedRes = await authCallbackGet(failedReq);
      expect(failedRes.headers.get("location")).toBe(
        "https://acredesk.test/login?error=AuthCallbackFailed"
      );

      const emptyReq = new NextRequest("https://acredesk.test/auth/callback");
      const emptyRes = await authCallbackGet(emptyReq);
      expect(emptyRes.headers.get("location")).toBe(
        "https://acredesk.test/login?error=AuthCallbackFailed"
      );
    });
  });

  describe("src/proxy.ts (/admin/signup & protected routes)", () => {
    it("redirects unauthenticated users away from /admin/signup", async () => {
      mockProxyGetUser.mockResolvedValue({ data: { user: null } });

      const req = new NextRequest("https://acredesk.test/admin/signup");
      const res = await proxy(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        "https://acredesk.test/admin/login?error=AuthenticationRequired"
      );
    });

    it("redirects non-superadmin users away from /admin/signup", async () => {
      mockProxyGetUser.mockResolvedValue({ data: { user: { id: "dealer-1" } } });
      mockProxyFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            single: async () => ({ data: { role: "dealer" }, error: null }),
          }),
        }),
      });

      const req = new NextRequest("https://acredesk.test/admin/signup");
      const res = await proxy(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        "https://acredesk.test/admin/login?error=AccessDenied"
      );
    });

    it("allows superadmin users to access /admin/signup", async () => {
      mockProxyGetUser.mockResolvedValue({ data: { user: { id: "admin-1" } } });
      mockProxyFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            single: async () => ({ data: { role: "superadmin" }, error: null }),
          }),
        }),
      });

      const req = new NextRequest("https://acredesk.test/admin/signup");
      const res = await proxy(req);

      expect(res.status).toBe(200);
    });

    it("allows unauthenticated access to /admin/login and /admin/forgot-password", async () => {
      for (const path of ["/admin/login", "/admin/forgot-password"]) {
        const req = new NextRequest(`https://acredesk.test${path}`);
        const res = await proxy(req);
        expect(res.status).toBe(200);
        expect(mockProxyGetUser).not.toHaveBeenCalled();
      }
    });
  });
});
