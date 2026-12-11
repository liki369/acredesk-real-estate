# AcreDesk Marketplace 2.0 — Deployment Readiness Checklist

> **Pre-Production Gate:** Do not apply migrations to production, push to GitHub, or deploy to Vercel until every item below is verified and signed off.

---

## 1. Database Backup & Staging Restore Drill

- [ ] **Full Logical Backup (`auth`, `public`, `storage`)** captured using `supabase db dump` or `pg_dump --format=custom --schema=auth --schema=public --schema=storage` (see [DB_BACKUP_AND_RESTORE.md](./DB_BACKUP_AND_RESTORE.md)).
- [ ] **Staging Restore Verification**: Backup restored cleanly into an isolated staging Supabase project (PostgreSQL 17).
- [ ] **Baseline Row Verification on Staging**:
  - `public.users`: all 5 baseline rows present (`3` `dealer`, `2` `superadmin`).
  - `public.leads`: historical row `9f8ffde4-14ad-46b8-be53-16ad181b3b29` (`stage = 'closed'`, `property_id IS NULL`) preserved intact.

---

## 2. Staging Migration Execution (`202612110001` – `202612110007`)

Execute all additive migrations in order against staging and verify idempotency (re-runnable without errors):

- [ ] `supabase/migrations/202612110001_marketplace_extensions.sql` — `property_status` enum extensions & sales-scoped `properties` columns (`transaction_type` default `'sale'`).
- [ ] `supabase/migrations/202612110002_marketplace_tables.sql` — 20 marketplace, engagement, inquiry, monetization, verification, notification, audit, and legal tables.
- [ ] `supabase/migrations/202612110003_storage_and_rls.sql` — `property-media` and `property-documents` buckets, `is_superadmin()` helper, and non-recursive RLS policies.
- [ ] `supabase/migrations/202612110004_idempotent_legacy_entitlements.sql` — Grants 1 lifetime `free_first_listing` entitlement to eligible legacy `dealer` accounts via `ON CONFLICT DO NOTHING`.
- [ ] `supabase/migrations/202612110005_inquiry_statuses.sql` — Inquiry lifecycle constraints.
- [ ] `supabase/migrations/202612110006_atomic_listing_entitlements.sql` — Transactional RPC/constraints separating lifetime free listing entitlement from concurrent active listing allowance.
- [ ] `supabase/migrations/202612110007_monetization_and_trust.sql` — Authoritative `property_promotions`, verification checks, and moderation/audit support.
- [ ] **Rollback / Forward-Fix Validation**: Confirm forward-fix strategy for `ALTER TYPE property_status ADD VALUE` (PostgreSQL enums cannot drop values directly) and verify rollback SQL for additive tables/columns on staging.

---

## 3. Environment Variables & Provider Configuration Status

### Required Core Variables
- [ ] `NEXT_PUBLIC_SUPABASE_URL` — Production Supabase project URL.
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Production Supabase anon/publishable key.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` — Server-only secret (never prefixed with `NEXT_PUBLIC_`).
- [ ] `NEXT_PUBLIC_SITE_URL` — `https://acredesk-real-estate.vercel.app` (used by `sitemap.ts`, `robots.ts`, canonical URLs, and Open Graph metadata).

### Payment Provider (Razorpay — Currently Unconfigured / Safe Standby)
- **Current Status:** `UNCONFIGURED` (`isLivePaymentsConfigured()` returns `false`; live checkout and paid upgrades remain safely disabled).
- [ ] Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` when enabling live INR payments.
- [ ] Verify `/api/webhooks/payments` HMAC-SHA256 signature verification, amount/currency (`INR`) validation, and idempotent `idempotency_key` handling in staging test mode before switching to live keys.

### Email Provider (Resend / Postmark — Currently Unconfigured / Safe Standby)
- **Current Status:** `UNCONFIGURED` (`getEmailProviderStatus()` returns `{ configured: false, provider: "unconfigured" }`).
- [ ] Set `RESEND_API_KEY` or `POSTMARK_API_KEY` when enabling outbound email notifications.
- [ ] Confirm `notification_preferences` opt-outs (`email_inquiries`, `email_saved_searches`, `email_marketing`) are respected before any email dispatch.

---

## 4. Build, Lint, Typecheck & Automated Tests

- [ ] `npm run test` — All unit, security, RLS, DTO, entitlement, engagement, legal, SEO, and E2E orchestration tests pass.
- [ ] `npm run lint` — 0 ESLint errors.
- [ ] `npx tsc --noEmit` — 0 TypeScript errors (`ignoreBuildErrors` removed from `next.config.ts`).
- [ ] `npx next build --webpack` — Clean local production build.
- [ ] **Independent Vercel Linux Build Validation**: Run `vercel build` (or preview deployment build on Linux) to verify `next build` (including CSS/PostCSS/Turbopack) succeeds cleanly on Linux without Windows-specific workarounds.

---

## 5. Mobile, Accessibility & SEO Verification

- [ ] **SEO & Crawlers**: Verify `/sitemap.xml` lists all public & `/legal/*` routes using `https://acredesk-real-estate.vercel.app`, and `/robots.txt` disallows `/dashboard/`, `/admin/`, and `/api/`.
- [ ] **Structured Data**: Verify `/properties/[id]` renders canonical `<link rel="canonical">`, Open Graph tags, and `RealEstateListing` JSON-LD using only `PublicPropertyDTO` fields.
- [ ] **Mobile Responsiveness**: Spot-check `/`, `/explore`, `/properties/[id]`, `/saved`, `/dashboard/compare`, `/dashboard/saved-searches`, and `/legal` at `375px` and `768px` viewports; verify `MobileBottomNav` does not overlap footer/actions.
- [ ] **Accessibility**: Verify keyboard tab navigation, `aria-label` attributes on icon buttons, semantic `<main>` / `<nav>` / `<article>` landmarks, and contrast in both Warm Ivory (`light`) and Deep Charcoal (`dark`) themes.
