-- Phase 3.4: Idempotent Legacy Dealer Free First Listing Entitlements
-- Verifies eligibility of existing dealer accounts:
--   1. public.users.role = 'dealer'
--   2. Active (non-deleted, non-banned) in auth.users
--   3. Zero existing properties in public.properties
--   4. Zero existing entitlements in public.listing_entitlements
-- Grants 1 one-time lifetime 'free_first_listing' entitlement idempotently.

INSERT INTO public.listing_entitlements (user_id, grant_type, status, notes)
SELECT
  u.id,
  'free_first_listing',
  'available',
  'Idempotent legacy dealer free first listing grant (Phase 3)'
FROM public.users u
INNER JOIN auth.users au
  ON au.id = u.id
WHERE u.role = 'dealer'::public.user_role
  AND au.deleted_at IS NULL
  AND (au.banned_until IS NULL OR au.banned_until <= NOW())
  AND NOT EXISTS (
    SELECT 1
    FROM public.properties p
    WHERE p.dealer_id = u.id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.listing_entitlements le
    WHERE le.user_id = u.id
  )
ON CONFLICT (user_id, grant_type) DO NOTHING;
