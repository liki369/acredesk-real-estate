# AcreDesk Marketplace 2.0 — End-to-End Quality, Security & Reliability Audit Report

**Audit Date:** 2026-12-11  
**Repository:** `c:\Users\liki\Desktop\RE-Desk` (branch `main`, uncommitted marketplace 2.0 changes present)  
**Framework:** Next.js `16.3.3` (App Router, React `19.2.8`, TypeScript `5`, Tailwind CSS `4`, Supabase SSR `0.12.5` / JS `2.112.4`, Vitest `4.1.11`)  
**Overall Verdict:** **B. CONDITIONALLY READY** (for controlled staging after applying migration `202612110008_audit_security_hardening.sql`; **NOT READY for public production** until production DB migrations, live Razorpay credentials/webhooks, email provider, legal RERA review, and browser E2E are verified).

---

## 1. Executive Summary

An independent, code-first and test-verified audit of AcreDesk Marketplace 2.0 was conducted across authentication, Server Actions, API routes, Supabase migrations & RLS policies, storage validation, marketplace discovery, listing entitlements & subscriptions, payments/promotions, enquiries, admin moderation, engagement features, SEO/performance, and legal disclosures.

### Finding Counts
| Severity | Found | Fixed in Audit | Remaining Open |
|---|---:|---:|---:|
| **P0 — Critical** | 2 | 2 (code + forward-fix migration) | 0 (pending DB migration apply) |
| **P1 — High** | 4 | 4 (code + forward-fix migration) | 0 (pending DB migration apply) |
| **P2 — Medium** | 5 | 2 | 3 (backlog) |
| **P3 — Low** | 4 | 0 | 4 (backlog) |

### Key Highlights
- **Critical & High Defects Found and Remediated:**
  1. **P0 (`AUD-001`)**: `src/app/actions/properties.ts` (`createProperty`, `updateProperty`, `getPublishedProperties`, `deleteProperty`) allowed any `dealer` to publish listings directly (bypassing moderation & entitlements) and allowed unauthenticated callers to dump all non-published properties via `getPublishedProperties()`. **Fixed** in `src/app/actions/properties.ts`.
  2. **P0 (`AUD-002`)**: `public.properties` RLS in `202612110003_storage_and_rls.sql` allowed any authenticated user via PostgREST to `INSERT`/`UPDATE` `status = 'published'` directly, bypassing moderation and entitlements. **Fixed** via additive migration `supabase/migrations/202612110008_audit_security_hardening.sql`.
  3. **P1 (`AUD-003`)**: Newly registered users never received `free_first_listing` in `public.listing_entitlements` (only legacy pre-migration dealers were backfilled in `0004`), breaking Journey B (first listing submission for new sellers). **Fixed** in `src/app/actions/auth.ts` (`signupUser`) and `202612110008_audit_security_hardening.sql` (`handle_new_user_profile()` + backfill).
  4. **P1 (`AUD-004`)**: Host/Origin header injection in `requestPasswordReset` (`src/app/actions/auth.ts`). **Fixed** by preferring `NEXT_PUBLIC_SITE_URL` and validating `host` format.
  5. **P1 (`AUD-005`)**: Pre-authentication role enumeration in `loginUser` and `loginAdmin` (`src/app/actions/auth.ts`). **Fixed** by verifying credentials first and checking role post-auth.
  6. **P1 (`AUD-015`)**: Seller moderation state-machine bypass in `saveListingDraftAction` (`src/app/actions/listing-wizard.ts`), `archiveMyListing`, and `markListingAsSold` (`src/app/actions/properties.ts`) allowing `suspended`/`sold` listings to be reverted to `draft`/`archived` and resubmitted. **Fixed** with status guards and regression tests.

---

## 2. Verification Status Summary

| Area | Status | Notes |
|---|---|---|
| Unit & Security Test Suite (`npm run test`) | **Passed** | 13 files, 127 tests passing (including 10 regression tests in `audit-security-regressions.test.ts`) |
| TypeScript (`npx tsc --noEmit`) | **Passed** | 0 errors |
| ESLint (`npm run lint`) | **Passed** | 0 errors, 14 warnings (unused vars / `<img>` hints) |
| Production Build (`npx next build --webpack`) | **Passed** | Exit code 0; `npm run build` (Turbopack) panicked on Windows (`maplibre-gl.css`) |
| Live RLS Enforcement (`__tests__/rls-enforcement.test.ts`) | **Partially Verified** | Only anon read/insert tested; cross-user authenticated RLS not run against live DB |
| Migrations `0001`–`0008` on Live/Disposable DB | **Not Tested / Blocked** | No local Docker/Supabase reset run; `0008` must be applied to target DB |
| Live Razorpay Checkout & Webhook | **Blocked by External Dependency** | Razorpay keys not configured (`unconfigured` fail-safe verified) |
| Browser E2E & Visual Responsive Testing | **Not Tested** | No Playwright/browser runner executed in this environment |
| Legal / RERA Compliance Review | **Blocked (External Legal)** | Requires qualified Indian legal counsel review |
