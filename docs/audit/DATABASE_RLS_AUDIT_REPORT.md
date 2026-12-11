# AcreDesk Marketplace 2.0 — Database & RLS Audit Report

**Audit Date:** 2026-12-11

---

## 1. Migration Inventory & Ordering

1. `20260826075238_initial_schema.sql` — Base enums (`user_role`, `property_status`, `property_type`, `lead_stage`), `users`, `properties`, `leads`.
2. `20260826124504_auth_trigger.sql` — Empty file (historical placeholder).
3. `20260826180000_auth_trigger.sql` — `handle_new_user()` trigger on `auth.users`.
4. `202612110001_marketplace_extensions.sql` — Extends `property_status` (`archived`, `rejected`, `suspended`), adds marketplace columns, `set_updated_at()`, indexes.
5. `202612110002_marketplace_tables.sql` — Adds 20 marketplace tables (`profiles`, `property_favorites`, `saved_searches`, `property_comparisons`, `property_inquiries`, `inquiry_messages`, `subscription_plans`, `user_subscriptions`, `listing_entitlements`, `payments`, `property_promotions`, `property_verification_records`, `property_views`, `notifications`, `notification_preferences`, `property_reports`, `property_activity_logs`, `admin_audit_logs`, `legal_documents`, `user_consents`).
6. `202612110003_storage_and_rls.sql` — `is_superadmin()` helper, storage buckets (`property-media` public, `property-documents` private), table & storage RLS.
7. `202612110004_idempotent_legacy_entitlements.sql` — Idempotent `free_first_listing` grant for existing dealers.
8. `202612110005_inquiry_statuses.sql` — Extends `property_inquiries.status` check constraint.
9. `202612110006_atomic_listing_entitlements.sql` — `submit_property_with_entitlement` RPC with `pg_advisory_xact_lock`.
10. `202612110007_monetization_and_trust.sql` — `promotion_products`, `support_requests`, payment refund/webhook columns.
11. `202612110008_audit_security_hardening.sql` *(Added in Audit)* — Forward-fix hardening `properties` & `property_inquiries` RLS, `handle_new_user()` `search_path`, and automatic `free_first_listing` grant in `handle_new_user_profile()`.

---

## 2. Database & RLS Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| `AUD-002` | **P0** | `public.properties` RLS allowed dealers to `INSERT`/`UPDATE` `status = 'published'` directly via PostgREST. | **Fixed** in `202612110008_audit_security_hardening.sql` (pending DB apply). |
| `AUD-003` | **P1** | `handle_new_user_profile()` did not grant `free_first_listing` to new signups. | **Fixed** in `202612110008_audit_security_hardening.sql` + `signupUser()`. |
| `AUD-007` | **P2** | `public.property_inquiries` `UPDATE` RLS allowed buyers to set seller-only statuses. | **Fixed** in `202612110008_audit_security_hardening.sql`. |
| `AUD-008` | **P2** | `public.handle_new_user()` lacked `SET search_path = public`. | **Fixed** in `202612110008_audit_security_hardening.sql`. |

### Verification Gap
- `__tests__/rls-enforcement.test.ts` verified anonymous `SELECT` and `INSERT` denial on `properties` against `.env.local` Supabase, but **multi-user authenticated RLS isolation** (Buyer A vs Buyer B, Seller A vs Seller B, Dealer vs Superadmin) has **not** been executed against a live/disposable database with `0008` applied.
