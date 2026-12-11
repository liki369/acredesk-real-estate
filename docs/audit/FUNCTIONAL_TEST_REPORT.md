# AcreDesk Marketplace 2.0 — Functional Test Report

**Audit Date:** 2026-12-11

---

## 1. Automated Test Execution

| Command | Result | Details |
|---|---|---|
| `npm run test` | **Passed** | 13 test files, 124 tests passed (`vitest run`). Includes 7 new regression tests in `__tests__/audit-security-regressions.test.ts`. |
| `npx tsc --noEmit` | **Passed** | Exit code 0, zero TypeScript errors. |
| `npm run lint` | **Passed** | Exit code 0, 0 errors, 14 warnings (unused vars / `<img>` hints). |
| `npx next build --webpack` | **Passed** | Exit code 0, all 42+ static/SSG/dynamic routes compiled cleanly. |
| `npm run build` | **Failed (Windows Turbopack Panic)** | `TurbopackInternalError` on `node_modules/maplibre-gl/dist/maplibre-gl.css` on Windows; Linux/Vercel build unverified. |

---

## 2. User Journey Verification Matrix

| Journey | Status | Evidence & Notes |
|---|---|---|
| **Journey A — Buyer** | **Partially Verified** | `explore`, `properties/[id]`, `acredesk_saved`, `syncLocalFavoritesAction`, `submitPropertyEnquiryAction` verified via unit/integration tests; browser E2E not run. |
| **Journey B — Individual Seller** | **Fixed & Partially Verified** | Found **P1 defect (`AUD-003`)** where new signups lacked `free_first_listing` entitlement. Fixed in `signupUser` + `0008` migration; wizard & atomic RPC verified via unit tests. |
| **Journey C — Existing Dealer** | **Partially Verified** | Idempotent legacy entitlement (`0004`) and `getMyListings` / `archiveMyListing` / `markListingAsSold` verified via tests. |
| **Journey D — Paid Seller** | **Blocked (External)** | Checkout fails closed safely when Razorpay env vars are absent. Webhook signature, amount/currency, and idempotency verified with signed mock payloads in unit tests. |
| **Journey E — Superadmin** | **Partially Verified** | `requireSuperadmin`, moderation approve/reject/suspend, verification review, plan updates, refund review, and `admin_audit_logs` verified via unit tests. |
| **Journey F — Security** | **Verified (Unit + Static)** | Cross-user ownership checks, legacy `properties.ts` bypasses fixed & regression-tested, RLS policies hardened in `0008`. |
