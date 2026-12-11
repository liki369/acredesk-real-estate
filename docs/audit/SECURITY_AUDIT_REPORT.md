# AcreDesk Marketplace 2.0 — Security Audit Report

**Audit Date:** 2026-12-11

---

## 1. Authentication & Session Security (`src/app/actions/auth.ts`, `src/app/auth/callback/route.ts`, `src/proxy.ts`)

| Check | Status | Evidence / Finding |
|---|---|---|
| Duplicate email registration cannot overwrite account | **Verified (Passed)** | `signupUser` checks `public.users` and Supabase obfuscated `identities.length === 0`; never calls `updateUserById`. |
| Public users cannot register as superadmin | **Verified (Passed)** | `signupUser` hardcodes `role: "dealer"`; `signupAdmin` enforces `callerRecord.role === "superadmin"`. |
| Callback URL open redirect protection | **Verified (Passed)** | `sanitizeNextPath` & `sanitizeMemberNextPath` reject `//`, `/\`, and non-`/` paths. |
| Host/Origin header injection in `requestPasswordReset` | **Fixed (`AUD-004`, P1)** | Previously trusted `headersList.get("origin")` over `NEXT_PUBLIC_SITE_URL`. Now prefers `NEXT_PUBLIC_SITE_URL` and validates `host` via regex. |
| Pre-auth role enumeration in `loginUser` / `loginAdmin` | **Fixed (`AUD-005`, P1)** | Previously queried `public.users` by email before `signInWithPassword`. Now authenticates first, then checks role post-auth. |
| Pre-auth role enumeration in `requestPasswordReset` | **Open (`AUD-006`, P2)** | `requestPasswordReset` still returns portal-mismatch errors if an email is registered on the opposite portal (preserved to avoid breaking existing test `server-actions-security.test.ts:241`). |
| Edge/Proxy route protection (`src/proxy.ts`) | **Verified (Passed)** | Enforces `getUser()` and `users.role === "superadmin"` for `/admin/*` (excluding `/admin/login`, `/admin/forgot-password`). |

---

## 2. Server Action & API Route Authorization

| Issue ID | Severity | File / Function | Finding & Resolution |
|---|---|---|---|
| `AUD-001` | **P0** | `src/app/actions/properties.ts` (`createProperty`, `updateProperty`, `getPublishedProperties`, `deleteProperty`) | `createProperty`/`updateProperty` allowed `dealer` role to set `status = "published"` directly (moderation & entitlement bypass); `getPublishedProperties` had zero auth and returned all rows; `deleteProperty` allowed deleting published listings. **Fixed:** non-superadmins forced to `draft`, cannot publish/modify `suspended` or delete non-drafts; `getPublishedProperties` restricted to `superadmin`. |
| `AUD-002` | **P0** | `supabase/migrations/202612110003_storage_and_rls.sql` (`public.properties` RLS) | Direct PostgREST `INSERT`/`UPDATE` allowed `dealer_id = auth.uid()` with `status = 'published'`. **Fixed** in `202612110008_audit_security_hardening.sql`. |
| `AUD-007` | **P2** | `supabase/migrations/202612110003_storage_and_rls.sql` (`public.property_inquiries` RLS) | Direct PostgREST `UPDATE` allowed buyer to set `status = 'site_visit_scheduled'`. **Fixed** in `202612110008_audit_security_hardening.sql`. |
| `AUD-015` | **P1** | `src/app/actions/listing-wizard.ts`, `src/app/actions/properties.ts` | Sellers could revert `suspended`/`sold` listings to `draft` via `saveListingDraftAction` or archive `suspended` listings via `archiveMyListing` and resubmit via `renewOrResubmitListing`. **Fixed** with status guards and 3 regression tests. |

### Verified Secure Modules
- **Listing Wizard (`src/app/actions/listing-wizard.ts`)**: Ownership (`dealer_id === user.id`), sales-only enforcement, magic-byte + dimension + quota storage validation (`src/lib/storage/validation.ts`), and atomic `submit_property_with_entitlement` RPC.
- **Enquiries (`src/app/actions/inquiries.ts`)**: Strict participant checks (`buyer_id` / `seller_id`), state-transition map, rate limiting (10 msgs/min).
- **Payments & Webhooks (`src/app/api/webhooks/payments/route.ts`, `src/lib/payments/razorpay.ts`)**: HMAC-SHA256 `timingSafeEqual` signature verification, amount & currency validation, `webhook_event_id` idempotency, terminal-state guards, fail-closed when unconfigured.
- **Moderation & Admin (`src/app/actions/moderation.ts`)**: Every action enforces `requireSuperadmin()` and logs to `admin_audit_logs`.
