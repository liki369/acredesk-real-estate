# AcreDesk Marketplace 2.0 — Production Readiness Report

**Audit Date:** 2026-12-11  
**Final Readiness Decision:** **B. CONDITIONALLY READY** (Ready for Controlled Staging after applying `202612110008_audit_security_hardening.sql`; **NOT READY for Public Production**).

---

## 1. Production Deployment Blockers

1. **Apply Database Migrations (`0001`–`0008`):** `supabase/migrations/202612110008_audit_security_hardening.sql` (and any unapplied `0001`–`0007` migrations) must be applied and verified on the target database, followed by multi-user authenticated RLS verification.
2. **Payment Gateway Configuration:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are not configured/verified for production; webhook delivery from Razorpay to `/api/webhooks/payments` is unverified end-to-end.
3. **Production Environment Variables:** `NEXT_PUBLIC_SITE_URL` must be set to the canonical production domain to lock password-reset redirects, canonical URLs, `robots.txt`, and `sitemap.xml`.
4. **Backup & Restore Drill:** `docs/DB_BACKUP_AND_RESTORE.md` exists, but an actual backup/restore drill has not been executed.
5. **Legal & Regulatory Review:** All 16+ legal policies (especially RERA applicability/disclaimers under Indian real estate law) require sign-off by qualified Indian legal counsel.
6. **Browser E2E & Visual/Accessibility QA:** Full cross-viewport (320px–1440px) and accessibility testing has not been executed in a real browser.

---

## 2. Prioritized Post-Audit Backlog

- **P2 (`AUD-006`):** Eliminate remaining opposite-portal role disclosure in `requestPasswordReset` (requires updating `server-actions-security.test.ts` expectation).
- **P2 (`AUD-010`):** Add dynamic published `/properties/[id]` and `/seller/[username]` URLs to `src/app/sitemap.ts`.
- **P3 (`AUD-011`–`AUD-014`):** Convert `admin/layout.tsx` metadata wrapper, migrate `LandingPageView.tsx` `<img>` to `next/image`, replace `window.location.href` in `contact/page.tsx`, align `?redirect=` vs `?next=` in `dashboard/inventory/page.tsx`.
