# AcreDesk Marketplace 2.0 — Performance, SEO & Accessibility Report

**Audit Date:** 2026-12-11

---

## 1. SEO Findings

| ID | Severity | Route / File | Finding | Status |
|---|---|---|---|---|
| `AUD-009` | **P2** | `src/app/dashboard/layout.tsx` | Missing `robots: { index: false, follow: false }` metadata on authenticated dashboard layout. | **Fixed** |
| `AUD-010` | **P2** | `src/app/sitemap.ts` | Sitemap only includes static public routes and `/legal/*`; published `/properties/[id]` and `/seller/[username]` are not dynamically emitted. | **Open (Backlog)** |
| `AUD-011` | **P3** | `src/app/admin/layout.tsx` | Client component layout cannot export Next.js `metadata` (`robots: noindex`); relies on `robots.ts` `Disallow: /admin/`. | **Open (Backlog)** |

### Verified SEO Controls
- `src/app/robots.ts` disallows `/admin/`, `/dashboard/`, `/api/`, and AI scrapers.
- `src/app/properties/[id]/page.tsx` includes dynamic Open Graph metadata, canonical URL, and `RealEstateListing` JSON-LD with INR pricing.

---

## 2. Performance & Accessibility Findings

| ID | Severity | File / Area | Finding | Status |
|---|---|---|---|---|
| `AUD-012` | **P3** | `src/components/home/LandingPageView.tsx` | Uses `<img>` instead of `next/image` (2 ESLint warnings) — potential LCP impact. | **Open (Backlog)** |
| `AUD-013` | **P3** | `src/app/contact/page.tsx` | Uses `window.location.href = "/contact"` on reset (1 ESLint warning) instead of `useRouter` or state reset. | **Open (Backlog)** |
| `AUD-014` | **P3** | `src/app/dashboard/inventory/page.tsx` | Redirects to `/login?redirect=/dashboard/inventory` while `login/page.tsx` reads `?next=`. | **Open (Backlog)** |

- **Accessibility & Responsiveness:** Automated browser accessibility (axe/Lighthouse) and viewport testing (320px–1440px) were **Not Tested** in this CLI-only environment.
