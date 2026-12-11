-- Phase 17 Audit Security & Entitlement Hardening (Additive Forward-Fix)
-- 1. Prevent direct PostgREST/RLS bypass on public.properties (status & transaction_type)
-- 2. Harden public.handle_new_user() search_path
-- 3. Automatically grant free_first_listing entitlement on new profile creation + idempotent backfill
-- 4. Restrict public.property_inquiries direct UPDATE policy

-- 1. Harden public.properties RLS policies
DROP POLICY IF EXISTS "Dealers can insert their own properties" ON public.properties;
CREATE POLICY "Dealers can insert their own properties" ON public.properties
  FOR INSERT WITH CHECK (
    public.is_superadmin()
    OR (
      dealer_id = auth.uid()
      AND status = 'draft'
      AND transaction_type = 'sale'
    )
  );

DROP POLICY IF EXISTS "Dealers can update their own properties" ON public.properties;
CREATE POLICY "Dealers can update their own properties" ON public.properties
  FOR UPDATE
  USING (
    public.is_superadmin()
    OR (dealer_id = auth.uid() AND status <> 'suspended')
  )
  WITH CHECK (
    public.is_superadmin()
    OR (
      dealer_id = auth.uid()
      AND status IN ('draft', 'archived', 'sold')
      AND transaction_type = 'sale'
    )
  );

DROP POLICY IF EXISTS "Dealers can delete their own properties" ON public.properties;
CREATE POLICY "Dealers can delete their own properties" ON public.properties
  FOR DELETE USING (
    public.is_superadmin()
    OR (dealer_id = auth.uid() AND status = 'draft')
  );

-- 2. Harden SECURITY DEFINER search_path on handle_new_user()
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, role, phone_number)
  VALUES (
    NEW.id,
    NEW.email,
    'dealer'::public.user_role,
    NEW.raw_user_meta_data->>'phone_number'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- 3. Auto-grant one-time lifetime free_first_listing on new public.users creation
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;

  IF NEW.role = 'dealer'::public.user_role THEN
    INSERT INTO public.listing_entitlements (user_id, grant_type, status, notes)
    VALUES (
      NEW.id,
      'free_first_listing',
      'available',
      'Automatic free first listing grant on member creation'
    )
    ON CONFLICT (user_id, grant_type) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- Idempotent backfill for any active dealers created after migration 0004 who lack an entitlement
INSERT INTO public.listing_entitlements (user_id, grant_type, status, notes)
SELECT
  u.id,
  'free_first_listing',
  'available',
  'Idempotent backfill for dealers without prior entitlement (Audit Hardening)'
FROM public.users u
INNER JOIN auth.users au
  ON au.id = u.id
WHERE u.role = 'dealer'::public.user_role
  AND au.deleted_at IS NULL
  AND (au.banned_until IS NULL OR au.banned_until <= NOW())
  AND NOT EXISTS (
    SELECT 1 FROM public.properties p WHERE p.dealer_id = u.id
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.listing_entitlements le WHERE le.user_id = u.id
  )
ON CONFLICT (user_id, grant_type) DO NOTHING;

-- 4. Tighten public.property_inquiries UPDATE RLS (prevent buyer from setting seller-only statuses)
DROP POLICY IF EXISTS "Participants can update inquiries" ON public.property_inquiries;
CREATE POLICY "Participants can update inquiries" ON public.property_inquiries
  FOR UPDATE
  USING (
    buyer_id = auth.uid()
    OR seller_id = auth.uid()
    OR public.is_superadmin()
  )
  WITH CHECK (
    public.is_superadmin()
    OR seller_id = auth.uid()
    OR (buyer_id = auth.uid() AND status IN ('new', 'closed'))
  );
