# AcreDesk Database Backup, Restore & Staging Validation Strategy

## 1. Verified Ownership & Foreign-Key Chain

Inspected from `deploy_schema.sql`, `fix_trigger.sql`, `supabase/config.toml`, and `supabase/migrations/20260826075238_initial_schema.sql`:

- **Auth-to-Public User Chain**:
  - `auth.users(id)` -> `public.users(id)` (`PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`)
  - Populated automatically via `public.handle_new_user()` trigger (`on_auth_user_created` on `auth.users`), hardened with `SECURITY DEFINER SET search_path = public`.
- **Property Ownership Chain**:
  - `public.properties.dealer_id` -> `public.users(id)` (`NOT NULL REFERENCES public.users(id) ON DELETE CASCADE`) -> `auth.users(id)`.
  - All owner-scoped RLS policies and Server Actions enforce `dealer_id = auth.uid()`.
- **Leads Compatibility Chain**:
  - `public.leads.assigned_agent_id` -> `public.users(id)` (`NOT NULL REFERENCES public.users(id) ON DELETE CASCADE`).
  - `public.leads.property_id` -> `public.properties(id)` (`REFERENCES public.properties(id) ON DELETE SET NULL`, **nullable**).
  - Historical lead rows with `property_id IS NULL` (including `9f8ffde4-14ad-46b8-be53-16ad181b3b29`) are preserved without adding `NOT NULL` constraints.
- **Profile 1:1 Extension Chain (Phase 3)**:
  - `public.profiles.id` -> `public.users(id)` (`PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE`).
  - Auth/role identity remains exclusively in `public.users`; public storefront and visibility preferences live in `public.profiles`.

### Pre-Migration Production Snapshot (Read-Only Baseline)
- `public.users`: 5 rows (`3` `dealer`, `2` `superadmin`)
- `public.properties`: 0 rows
- `public.leads`: 1 row (`9f8ffde4-14ad-46b8-be53-16ad181b3b29`, `stage: 'closed'`, `property_id: null`)
- `storage.buckets`: 0 buckets

---

## 2. Full Logical Backup Procedure (`auth`, `public`, `storage`)

Never rely on ad-hoc `auth.users` JSON exports. Before any DDL change on staging or production, capture a full logical backup covering `auth`, `public`, and `storage` schemas.

### Option A: Supabase CLI Logical Dump
```bash
# 1. Dump roles and schema/data across auth, public, and storage
supabase db dump --db-url "$SUPABASE_DB_URL" --schema auth,public,storage -f backups/acredesk_pre_phase3_$(date +%Y%m%d_%H%M%S).sql

# 2. Optional split dumps for roles vs. data-only verification
supabase db dump --db-url "$SUPABASE_DB_URL" --role-only -f backups/roles_pre_phase3.sql
```

### Option B: Direct `pg_dump` (Custom Format for `pg_restore`)
```bash
pg_dump "$SUPABASE_DB_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --schema=auth \
  --schema=public \
  --schema=storage \
  --file="backups/acredesk_pre_phase3_$(date +%Y%m%d_%H%M%S).dump"
```

### Option C: Supabase PITR (Point-in-Time Recovery)
- If PITR is enabled on the Supabase project, record the exact UTC timestamp before running migrations and verify the latest WAL archive timestamp in the Supabase Dashboard.

---

## 3. Staging Restore Verification Drill

Before applying Phase 3 migrations to production, restore the logical backup into an **isolated staging Supabase project** (or local `supabase start` instance matching PostgreSQL 17 per `supabase/config.toml`):

```bash
# 1. Restore into isolated staging database
pg_restore \
  --dbname="$STAGING_DB_URL" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  backups/acredesk_pre_phase3_YYYYMMDD_HHMMSS.dump

# OR for plain SQL dump:
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f backups/acredesk_pre_phase3_YYYYMMDD_HHMMSS.sql
```

### Post-Restore Verification Queries (Read-Only)
```sql
SELECT role, COUNT(*) FROM public.users GROUP BY role;
SELECT COUNT(*) AS properties_count FROM public.properties;
SELECT id, stage, property_id FROM public.leads;
SELECT COUNT(*) AS auth_users_count FROM auth.users;
SELECT id, name, public FROM storage.buckets;
```
Expected baseline: 5 `public.users` (`3` dealer, `2` superadmin), 0 `properties`, 1 `leads` row (`9f8ffde4-14ad-46b8-be53-16ad181b3b29` with `property_id IS NULL`), and matching `auth.users` count.

---

## 4. Staging Migration Testing & Idempotency Drill

Apply the Phase 3 migrations sequentially against the restored **staging** database:
1. `supabase/migrations/202612110001_marketplace_extensions.sql`
2. `supabase/migrations/202612110002_marketplace_tables.sql`
3. `supabase/migrations/202612110003_storage_and_rls.sql`
4. `supabase/migrations/202612110004_idempotent_legacy_entitlements.sql`

Then re-run all 4 migrations a **second time** on staging to verify strict idempotency:
- No duplicate `profiles` rows (`1:1` with `public.users`).
- No duplicate `subscription_plans` rows (`free`, `seller_plus`, `seller_pro`).
- No duplicate `listing_entitlements` rows (`UNIQUE (user_id, grant_type)`).
- Existing `leads` row `9f8ffde4-14ad-46b8-be53-16ad181b3b29` remains intact with `property_id IS NULL`.

---

## 5. Safe Rollback & Forward-Fix Procedures

PostgreSQL does **not** support `ALTER TYPE ... DROP VALUE` for enum values added via `ALTER TYPE public.property_status ADD VALUE IF NOT EXISTS ...` (`archived`, `rejected`, `suspended`).

### Safe Rollback Strategy
1. **Before Production Cutover**: Because Phase 3 migrations are purely additive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `ON CONFLICT DO NOTHING`), existing Phase 2 queries continue working unmodified.
2. **If Rollback is Required After Applying Phase 3**:
   - **Data/Policy Rollback**: Drop newly created Phase 3 tables (`DROP TABLE IF EXISTS ... CASCADE`) and restore prior RLS policies on `users`, `properties`, and `leads` from the pre-migration backup.
   - **Enum Forward-Fix**: Leave unused enum values (`archived`, `rejected`, `suspended`) harmlessly in `property_status` (recommended), OR if strict removal is ever required, perform a forward-fix migration that creates `property_status_v2`, alters `public.properties.status` via `USING status::text::property_status_v2`, drops the old type, and renames `property_status_v2`.
   - **Full Disaster Recovery**: Restore the pre-migration logical backup (`auth`, `public`, `storage`) or trigger Supabase PITR to the recorded pre-migration timestamp.
