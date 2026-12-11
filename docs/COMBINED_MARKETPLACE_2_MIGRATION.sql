-- ============================================================================
-- AcreDesk Marketplace 2.0 — Combined Additive Database Migration Script
-- Order: 202612110001 through 202612110008
-- Safe to run against a database that already has the initial schema
-- (public.users, public.properties, public.leads, property_status enum).
--
-- IMPORTANT:
-- 1. Capture a full logical backup first (see docs/DB_BACKUP_AND_RESTORE.md).
-- 2. Test on a staging Supabase project before running on production.
-- 3. Do NOT wrap this file in an explicit BEGIN...COMMIT block because
--    ALTER TYPE ... ADD VALUE must commit before enum values are referenced.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- SOURCE: supabase/migrations/202612110001_marketplace_extensions.sql
-- ----------------------------------------------------------------------------

-- Phase 3.1: Additive, Idempotent Marketplace Extensions to Existing Schema
-- Preserves all existing public.users (dealer, superadmin), public.properties IDs/columns,
-- and public.leads (including historical rows with property_id IS NULL).
--
-- Forward-Fix Note:
-- PostgreSQL does not support `ALTER TYPE ... DROP VALUE`. If enum values ('archived',
-- 'rejected', 'suspended') ever need removal, apply a forward-fix migration that creates
-- a replacement enum, migrates public.properties.status via USING status::text::new_enum,
-- and drops the old type.

-- 1. Safely extend property_status enum
ALTER TYPE public.property_status ADD VALUE IF NOT EXISTS 'archived';
ALTER TYPE public.property_status ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE public.property_status ADD VALUE IF NOT EXISTS 'suspended';

-- 2. Add marketplace columns to public.properties (preserving all existing columns and IDs)
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS transaction_type TEXT NOT NULL DEFAULT 'sale',
  ADD COLUMN IF NOT EXISTS locality TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'India',
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- 3. Extensible transaction_type check ('sale' at launch, 'rent' schema-ready)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'properties_transaction_type_check'
      AND conrelid = 'public.properties'::regclass
  ) THEN
    ALTER TABLE public.properties
      ADD CONSTRAINT properties_transaction_type_check
      CHECK (transaction_type IN ('sale', 'rent'));
  END IF;
END $$;

-- 4. Shared updated_at trigger function and properties trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_properties_updated_at ON public.properties;
CREATE TRIGGER set_properties_updated_at
  BEFORE UPDATE ON public.properties
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Marketplace query indexes
CREATE INDEX IF NOT EXISTS idx_properties_transaction_type ON public.properties(transaction_type);
CREATE INDEX IF NOT EXISTS idx_properties_category ON public.properties(category);
CREATE INDEX IF NOT EXISTS idx_properties_locality ON public.properties(locality);
CREATE INDEX IF NOT EXISTS idx_properties_state ON public.properties(state);
CREATE INDEX IF NOT EXISTS idx_properties_city_status ON public.properties(city, status);


-- ----------------------------------------------------------------------------
-- SOURCE: supabase/migrations/202612110002_marketplace_tables.sql
-- ----------------------------------------------------------------------------

-- Phase 3.2: Additive, Idempotent Marketplace Tables
-- Creates all marketplace, entitlement, subscription, inquiry, verification,
-- notification, audit, and legal tables without modifying existing user/lead rows.

-- 1. public.profiles (1:1 with public.users, no duplicate auth/role storage)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE,
  display_name TEXT,
  bio TEXT,
  avatar_url TEXT,
  city TEXT,
  state TEXT,
  phone_public TEXT,
  email_public TEXT,
  whatsapp_number TEXT,
  website_url TEXT,
  company_name TEXT,
  rera_number TEXT,
  is_verified_seller BOOLEAN NOT NULL DEFAULT false,
  visibility_settings JSONB NOT NULL DEFAULT '{"show_phone": false, "show_email": false, "show_whatsapp": false, "show_location": true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a row is inserted into public.users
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
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_public_user_created_profile ON public.users;
CREATE TRIGGER on_public_user_created_profile
  AFTER INSERT ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_profile();

-- Idempotent backfill for existing public.users rows
INSERT INTO public.profiles (id)
SELECT id FROM public.users
ON CONFLICT (id) DO NOTHING;

-- 2. public.property_favorites
CREATE TABLE IF NOT EXISTS public.property_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, property_id)
);

CREATE INDEX IF NOT EXISTS idx_property_favorites_user_id ON public.property_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_property_favorites_property_id ON public.property_favorites(property_id);

-- 3. public.saved_searches
CREATE TABLE IF NOT EXISTS public.saved_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  email_alerts BOOLEAN NOT NULL DEFAULT false,
  last_notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_saved_searches_updated_at ON public.saved_searches;
CREATE TRIGGER set_saved_searches_updated_at
  BEFORE UPDATE ON public.saved_searches
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_saved_searches_user_id ON public.saved_searches(user_id);

-- 4. public.property_comparisons
CREATE TABLE IF NOT EXISTS public.property_comparisons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, property_id)
);

CREATE INDEX IF NOT EXISTS idx_property_comparisons_user_id ON public.property_comparisons(user_id);

-- 5. public.property_inquiries (nullable property_id & legacy_lead_id compatibility)
CREATE TABLE IF NOT EXISTS public.property_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  buyer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  legacy_lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'replied', 'site_visit_requested', 'site_visit_scheduled', 'closed', 'archived', 'spam')),
  subject TEXT,
  preferred_visit_at TIMESTAMPTZ,
  buyer_phone TEXT,
  buyer_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_property_inquiries_updated_at ON public.property_inquiries;
CREATE TRIGGER set_property_inquiries_updated_at
  BEFORE UPDATE ON public.property_inquiries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_property_inquiries_buyer_id ON public.property_inquiries(buyer_id);
CREATE INDEX IF NOT EXISTS idx_property_inquiries_seller_id ON public.property_inquiries(seller_id);
CREATE INDEX IF NOT EXISTS idx_property_inquiries_property_id ON public.property_inquiries(property_id);

-- 6. public.inquiry_messages
CREATE TABLE IF NOT EXISTS public.inquiry_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id UUID NOT NULL REFERENCES public.property_inquiries(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inquiry_messages_inquiry_id ON public.inquiry_messages(inquiry_id);
CREATE INDEX IF NOT EXISTS idx_inquiry_messages_sender_id ON public.inquiry_messages(sender_id);

-- 7. public.subscription_plans (INR launch currency)
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  price_inr INTEGER NOT NULL DEFAULT 0 CHECK (price_inr >= 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  billing_interval TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_interval IN ('lifetime', 'monthly', 'yearly')),
  active_listing_limit INTEGER NOT NULL CHECK (active_listing_limit >= 0),
  featured_credits INTEGER NOT NULL DEFAULT 0 CHECK (featured_credits >= 0),
  features JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_subscription_plans_updated_at ON public.subscription_plans;
CREATE TRIGGER set_subscription_plans_updated_at
  BEFORE UPDATE ON public.subscription_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.subscription_plans (slug, name, description, price_inr, currency, billing_interval, active_listing_limit, featured_credits, features)
VALUES
  (
    'free',
    'Free',
    'Basic marketplace access with 1 concurrent active listing allowance (requires lifetime free entitlement or active plan).',
    0,
    'INR',
    'lifetime',
    1,
    0,
    '{"analytics": "basic", "support": "standard"}'::jsonb
  ),
  (
    'seller_plus',
    'Seller Plus',
    'For active property owners and boutique agents managing multiple concurrent listings.',
    999,
    'INR',
    'monthly',
    5,
    1,
    '{"analytics": "enhanced", "support": "priority", "featured_credits_monthly": 1}'::jsonb
  ),
  (
    'seller_pro',
    'Seller Pro',
    'High-volume brokerage plan with expanded active listing capacity and priority promotion credits.',
    2999,
    'INR',
    'monthly',
    25,
    5,
    '{"analytics": "full", "support": "dedicated", "featured_credits_monthly": 5}'::jsonb
  )
ON CONFLICT (slug) DO NOTHING;

-- 8. public.user_subscriptions (includes grace_until for expiry/downgrade handling)
CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'past_due', 'grace_period', 'cancelled', 'expired')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  grace_until TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  provider TEXT,
  provider_subscription_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_user_subscriptions_updated_at ON public.user_subscriptions;
CREATE TRIGGER set_user_subscriptions_updated_at
  BEFORE UPDATE ON public.user_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_id ON public.user_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status ON public.user_subscriptions(status);

-- 9. public.listing_entitlements (separates one-time lifetime free_first_listing from active_listing_limit)
CREATE TABLE IF NOT EXISTS public.listing_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  grant_type TEXT NOT NULL CHECK (grant_type IN ('free_first_listing', 'promo_credit', 'admin_grant')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'consumed', 'revoked')),
  consumed_property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  consumed_at TIMESTAMPTZ,
  granted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, grant_type)
);

DROP TRIGGER IF EXISTS set_listing_entitlements_updated_at ON public.listing_entitlements;
CREATE TRIGGER set_listing_entitlements_updated_at
  BEFORE UPDATE ON public.listing_entitlements
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_listing_entitlements_user_id ON public.listing_entitlements(user_id);

-- 10. public.payments (provider-independent, idempotency_key enforced)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES public.user_subscriptions(id) ON DELETE SET NULL,
  amount_inr INTEGER NOT NULL CHECK (amount_inr >= 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'authorized', 'captured', 'failed', 'refunded')),
  provider TEXT NOT NULL DEFAULT 'unconfigured',
  provider_payment_id TEXT,
  provider_order_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_payments_updated_at ON public.payments;
CREATE TRIGGER set_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_payments_user_id ON public.payments(user_id);

-- 11. public.property_promotions (authoritative source of truth for Featured / Priority placement)
CREATE TABLE IF NOT EXISTS public.property_promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  promotion_type TEXT NOT NULL CHECK (promotion_type IN ('featured', 'priority', 'spotlight')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'cancelled')),
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (expires_at > starts_at)
);

DROP TRIGGER IF EXISTS set_property_promotions_updated_at ON public.property_promotions;
CREATE TRIGGER set_property_promotions_updated_at
  BEFORE UPDATE ON public.property_promotions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_property_promotions_property_id ON public.property_promotions(property_id);
CREATE INDEX IF NOT EXISTS idx_property_promotions_active_window ON public.property_promotions(status, starts_at, expires_at);

-- 12. public.property_verification_records
CREATE TABLE IF NOT EXISTS public.property_verification_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  check_type TEXT NOT NULL
    CHECK (check_type IN ('ownership_doc', 'location_pin', 'photo_authenticity', 'rera_check', 'physical_inspection')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected', 'needs_info')),
  reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  internal_notes TEXT,
  public_summary TEXT,
  document_paths TEXT[] NOT NULL DEFAULT '{}',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_property_verification_records_updated_at ON public.property_verification_records;
CREATE TRIGGER set_property_verification_records_updated_at
  BEFORE UPDATE ON public.property_verification_records
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_property_verification_records_property_id ON public.property_verification_records(property_id);

-- 13. public.property_views (deduplicated view tracking via visitor_hash + window_bucket)
CREATE TABLE IF NOT EXISTS public.property_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  viewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  visitor_hash TEXT NOT NULL,
  window_bucket TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (property_id, visitor_hash, window_bucket)
);

CREATE INDEX IF NOT EXISTS idx_property_views_property_id ON public.property_views(property_id);

-- 14. public.notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id_read ON public.notifications(user_id, is_read);

-- 15. public.notification_preferences
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  in_app_inquiries BOOLEAN NOT NULL DEFAULT true,
  in_app_moderation BOOLEAN NOT NULL DEFAULT true,
  email_inquiries BOOLEAN NOT NULL DEFAULT true,
  email_saved_searches BOOLEAN NOT NULL DEFAULT false,
  email_marketing BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_notification_preferences_updated_at ON public.notification_preferences;
CREATE TRIGGER set_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 16. public.property_reports
CREATE TABLE IF NOT EXISTS public.property_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  reporter_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL CHECK (reason IN ('fake_listing', 'already_sold', 'wrong_price', 'spam', 'offensive', 'other')),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved', 'dismissed')),
  reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_property_reports_updated_at ON public.property_reports;
CREATE TRIGGER set_property_reports_updated_at
  BEFORE UPDATE ON public.property_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_property_reports_property_id ON public.property_reports(property_id);
CREATE INDEX IF NOT EXISTS idx_property_reports_status ON public.property_reports(status);

-- 17. public.property_activity_logs
CREATE TABLE IF NOT EXISTS public.property_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_activity_logs_property_id ON public.property_activity_logs(property_id);

-- 18. public.admin_audit_logs
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_id ON public.admin_audit_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON public.admin_audit_logs(created_at DESC);

-- 19. public.legal_documents
CREATE TABLE IF NOT EXISTS public.legal_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  version TEXT NOT NULL,
  content_md TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_legal_documents_updated_at ON public.legal_documents;
CREATE TRIGGER set_legal_documents_updated_at
  BEFORE UPDATE ON public.legal_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 20. public.user_consents
CREATE TABLE IF NOT EXISTS public.user_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.legal_documents(id) ON DELETE CASCADE,
  document_version TEXT NOT NULL,
  ip_hash TEXT,
  user_agent TEXT,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, document_id, document_version)
);

CREATE INDEX IF NOT EXISTS idx_user_consents_user_id ON public.user_consents(user_id);


-- ----------------------------------------------------------------------------
-- SOURCE: supabase/migrations/202612110003_storage_and_rls.sql
-- ----------------------------------------------------------------------------

-- Phase 3.3: Storage Buckets & Non-Recursive Row-Level Security Policies
-- Idempotent provisioning of property-media and property-documents buckets,
-- SECURITY DEFINER superadmin helper, and strict RLS across all tables.

-- ============================================================================
-- 1. Non-Recursive SECURITY DEFINER Helper
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid()
      AND role = 'superadmin'
  );
$$;

-- ============================================================================
-- 2. Storage Buckets
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'property-media',
  'property-media',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'property-documents',
  'property-documents',
  false, -- private; signed URLs only
  10485760, -- 10 MB
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS on storage.objects ({user_id}/{property_id}/...)
DROP POLICY IF EXISTS "Public can read property-media" ON storage.objects;
CREATE POLICY "Public can read property-media" ON storage.objects
  FOR SELECT USING (bucket_id = 'property-media');

DROP POLICY IF EXISTS "Owners can upload property-media" ON storage.objects;
CREATE POLICY "Owners can upload property-media" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'property-media'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND array_length(storage.foldername(name), 1) >= 2
  );

DROP POLICY IF EXISTS "Owners can update property-media" ON storage.objects;
CREATE POLICY "Owners can update property-media" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'property-media'
    AND (
      (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text)
      OR public.is_superadmin()
    )
  );

DROP POLICY IF EXISTS "Owners can delete property-media" ON storage.objects;
CREATE POLICY "Owners can delete property-media" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'property-media'
    AND (
      (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text)
      OR public.is_superadmin()
    )
  );

DROP POLICY IF EXISTS "Owners and superadmins can read property-documents" ON storage.objects;
CREATE POLICY "Owners and superadmins can read property-documents" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'property-documents'
    AND (
      (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text)
      OR public.is_superadmin()
    )
  );

DROP POLICY IF EXISTS "Owners can upload property-documents" ON storage.objects;
CREATE POLICY "Owners can upload property-documents" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'property-documents'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND array_length(storage.foldername(name), 1) >= 2
  );

DROP POLICY IF EXISTS "Owners can update property-documents" ON storage.objects;
CREATE POLICY "Owners can update property-documents" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'property-documents'
    AND (
      (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text)
      OR public.is_superadmin()
    )
  );

DROP POLICY IF EXISTS "Owners and superadmins can delete property-documents" ON storage.objects;
CREATE POLICY "Owners and superadmins can delete property-documents" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'property-documents'
    AND (
      (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text)
      OR public.is_superadmin()
    )
  );

-- ============================================================================
-- 3. Enable RLS on All Tables
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_comparisons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiry_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 4. Table RLS Policies (Non-Recursive)
-- ============================================================================

-- public.users (replace legacy recursive policy with is_superadmin())
DROP POLICY IF EXISTS "Superadmins can read users" ON public.users;
DROP POLICY IF EXISTS "Users can read own record" ON public.users;
CREATE POLICY "Users can read own record" ON public.users
  FOR SELECT USING (id = auth.uid());

DROP POLICY IF EXISTS "Superadmins can read all users" ON public.users;
CREATE POLICY "Superadmins can read all users" ON public.users
  FOR SELECT USING (public.is_superadmin());

DROP POLICY IF EXISTS "Superadmins can update users" ON public.users;
CREATE POLICY "Superadmins can update users" ON public.users
  FOR UPDATE USING (public.is_superadmin());

-- public.properties
DROP POLICY IF EXISTS "Public can read published properties" ON public.properties;
CREATE POLICY "Public can read published properties" ON public.properties
  FOR SELECT USING (status = 'published');

DROP POLICY IF EXISTS "Dealers can read their own properties" ON public.properties;
CREATE POLICY "Dealers can read their own properties" ON public.properties
  FOR SELECT USING (dealer_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Dealers can insert their own properties" ON public.properties;
CREATE POLICY "Dealers can insert their own properties" ON public.properties
  FOR INSERT WITH CHECK (dealer_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Dealers can update their own properties" ON public.properties;
CREATE POLICY "Dealers can update their own properties" ON public.properties
  FOR UPDATE
  USING (dealer_id = auth.uid() OR public.is_superadmin())
  WITH CHECK (dealer_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Dealers can delete their own properties" ON public.properties;
CREATE POLICY "Dealers can delete their own properties" ON public.properties
  FOR DELETE USING (dealer_id = auth.uid() OR public.is_superadmin());

-- public.leads (preserve legacy agent access + superadmin oversight)
DROP POLICY IF EXISTS "Agents can read their leads" ON public.leads;
CREATE POLICY "Agents can read their leads" ON public.leads
  FOR SELECT USING (assigned_agent_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Agents can update their leads" ON public.leads;
CREATE POLICY "Agents can update their leads" ON public.leads
  FOR UPDATE USING (assigned_agent_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Superadmins can delete leads" ON public.leads;
CREATE POLICY "Superadmins can delete leads" ON public.leads
  FOR DELETE USING (public.is_superadmin());

-- public.profiles
DROP POLICY IF EXISTS "Public can read profiles" ON public.profiles;
CREATE POLICY "Public can read profiles" ON public.profiles
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_superadmin());

-- public.property_favorites
DROP POLICY IF EXISTS "Users manage own favorites" ON public.property_favorites;
CREATE POLICY "Users manage own favorites" ON public.property_favorites
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- public.saved_searches
DROP POLICY IF EXISTS "Users manage own saved searches" ON public.saved_searches;
CREATE POLICY "Users manage own saved searches" ON public.saved_searches
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- public.property_comparisons
DROP POLICY IF EXISTS "Users manage own comparisons" ON public.property_comparisons;
CREATE POLICY "Users manage own comparisons" ON public.property_comparisons
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- public.property_inquiries (strict participant-only isolation)
DROP POLICY IF EXISTS "Participants can read inquiries" ON public.property_inquiries;
CREATE POLICY "Participants can read inquiries" ON public.property_inquiries
  FOR SELECT USING (
    buyer_id = auth.uid()
    OR seller_id = auth.uid()
    OR public.is_superadmin()
  );

DROP POLICY IF EXISTS "Buyers can create inquiries" ON public.property_inquiries;
CREATE POLICY "Buyers can create inquiries" ON public.property_inquiries
  FOR INSERT WITH CHECK (
    buyer_id = auth.uid()
    AND (
      public.is_superadmin()
      OR property_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.properties p
        WHERE p.id = property_id
          AND p.dealer_id = seller_id
          AND p.status = 'published'
      )
    )
  );

DROP POLICY IF EXISTS "Participants can update inquiries" ON public.property_inquiries;
CREATE POLICY "Participants can update inquiries" ON public.property_inquiries
  FOR UPDATE
  USING (
    buyer_id = auth.uid()
    OR seller_id = auth.uid()
    OR public.is_superadmin()
  )
  WITH CHECK (
    buyer_id = auth.uid()
    OR seller_id = auth.uid()
    OR public.is_superadmin()
  );

-- public.inquiry_messages (strict participant-only isolation via parent inquiry)
DROP POLICY IF EXISTS "Participants can read inquiry messages" ON public.inquiry_messages;
CREATE POLICY "Participants can read inquiry messages" ON public.inquiry_messages
  FOR SELECT USING (
    public.is_superadmin()
    OR EXISTS (
      SELECT 1
      FROM public.property_inquiries pi
      WHERE pi.id = inquiry_id
        AND (pi.buyer_id = auth.uid() OR pi.seller_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Participants can send inquiry messages" ON public.inquiry_messages;
CREATE POLICY "Participants can send inquiry messages" ON public.inquiry_messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND (
      public.is_superadmin()
      OR EXISTS (
        SELECT 1
        FROM public.property_inquiries pi
        WHERE pi.id = inquiry_id
          AND (pi.buyer_id = auth.uid() OR pi.seller_id = auth.uid())
      )
    )
  );

-- public.subscription_plans
DROP POLICY IF EXISTS "Public can read active subscription plans" ON public.subscription_plans;
CREATE POLICY "Public can read active subscription plans" ON public.subscription_plans
  FOR SELECT USING (is_active = true OR public.is_superadmin());

DROP POLICY IF EXISTS "Superadmins manage subscription plans" ON public.subscription_plans;
CREATE POLICY "Superadmins manage subscription plans" ON public.subscription_plans
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- public.user_subscriptions
DROP POLICY IF EXISTS "Users can read own subscriptions" ON public.user_subscriptions;
CREATE POLICY "Users can read own subscriptions" ON public.user_subscriptions
  FOR SELECT USING (user_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Superadmins manage subscriptions" ON public.user_subscriptions;
CREATE POLICY "Superadmins manage subscriptions" ON public.user_subscriptions
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- public.listing_entitlements
DROP POLICY IF EXISTS "Users can read own entitlements" ON public.listing_entitlements;
CREATE POLICY "Users can read own entitlements" ON public.listing_entitlements
  FOR SELECT USING (user_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Superadmins manage entitlements" ON public.listing_entitlements;
CREATE POLICY "Superadmins manage entitlements" ON public.listing_entitlements
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- public.payments
DROP POLICY IF EXISTS "Users can read own payments" ON public.payments;
CREATE POLICY "Users can read own payments" ON public.payments
  FOR SELECT USING (user_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Superadmins manage payments" ON public.payments;
CREATE POLICY "Superadmins manage payments" ON public.payments
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- public.property_promotions
DROP POLICY IF EXISTS "Public can read active promotions" ON public.property_promotions;
CREATE POLICY "Public can read active promotions" ON public.property_promotions
  FOR SELECT USING (
    (status = 'active' AND starts_at <= NOW() AND expires_at > NOW())
    OR user_id = auth.uid()
    OR public.is_superadmin()
  );

DROP POLICY IF EXISTS "Superadmins manage promotions" ON public.property_promotions;
CREATE POLICY "Superadmins manage promotions" ON public.property_promotions
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- public.property_verification_records (no direct public read of internal_notes/reviewer_id/document_paths)
DROP POLICY IF EXISTS "Owners and superadmins read verification records" ON public.property_verification_records;
CREATE POLICY "Owners and superadmins read verification records" ON public.property_verification_records
  FOR SELECT USING (
    public.is_superadmin()
    OR EXISTS (
      SELECT 1
      FROM public.properties p
      WHERE p.id = property_id
        AND p.dealer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Superadmins manage verification records" ON public.property_verification_records;
CREATE POLICY "Superadmins manage verification records" ON public.property_verification_records
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- public.property_views
DROP POLICY IF EXISTS "Owners and superadmins read property views" ON public.property_views;
CREATE POLICY "Owners and superadmins read property views" ON public.property_views
  FOR SELECT USING (
    public.is_superadmin()
    OR EXISTS (
      SELECT 1
      FROM public.properties p
      WHERE p.id = property_id
        AND p.dealer_id = auth.uid()
    )
  );

-- public.notifications
DROP POLICY IF EXISTS "Users read and update own notifications" ON public.notifications;
CREATE POLICY "Users read and update own notifications" ON public.notifications
  FOR SELECT USING (user_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid() OR public.is_superadmin());

-- public.notification_preferences
DROP POLICY IF EXISTS "Users manage own notification preferences" ON public.notification_preferences;
CREATE POLICY "Users manage own notification preferences" ON public.notification_preferences
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- public.property_reports
DROP POLICY IF EXISTS "Reporters read own reports" ON public.property_reports;
CREATE POLICY "Reporters read own reports" ON public.property_reports
  FOR SELECT USING (reporter_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Authenticated users can submit reports" ON public.property_reports;
CREATE POLICY "Authenticated users can submit reports" ON public.property_reports
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND reporter_id = auth.uid());

DROP POLICY IF EXISTS "Superadmins update reports" ON public.property_reports;
CREATE POLICY "Superadmins update reports" ON public.property_reports
  FOR UPDATE USING (public.is_superadmin());

-- public.property_activity_logs
DROP POLICY IF EXISTS "Owners and superadmins read property activity logs" ON public.property_activity_logs;
CREATE POLICY "Owners and superadmins read property activity logs" ON public.property_activity_logs
  FOR SELECT USING (
    public.is_superadmin()
    OR EXISTS (
      SELECT 1
      FROM public.properties p
      WHERE p.id = property_id
        AND p.dealer_id = auth.uid()
    )
  );

-- public.admin_audit_logs
DROP POLICY IF EXISTS "Superadmins manage admin audit logs" ON public.admin_audit_logs;
CREATE POLICY "Superadmins manage admin audit logs" ON public.admin_audit_logs
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- public.legal_documents
DROP POLICY IF EXISTS "Public can read published legal documents" ON public.legal_documents;
CREATE POLICY "Public can read published legal documents" ON public.legal_documents
  FOR SELECT USING (is_published = true OR public.is_superadmin());

DROP POLICY IF EXISTS "Superadmins manage legal documents" ON public.legal_documents;
CREATE POLICY "Superadmins manage legal documents" ON public.legal_documents
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- public.user_consents
DROP POLICY IF EXISTS "Users read own consents" ON public.user_consents;
CREATE POLICY "Users read own consents" ON public.user_consents
  FOR SELECT USING (user_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Users record own consents" ON public.user_consents;
CREATE POLICY "Users record own consents" ON public.user_consents
  FOR INSERT WITH CHECK (user_id = auth.uid());


-- ----------------------------------------------------------------------------
-- SOURCE: supabase/migrations/202612110004_idempotent_legacy_entitlements.sql
-- ----------------------------------------------------------------------------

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


-- ----------------------------------------------------------------------------
-- SOURCE: supabase/migrations/202612110005_inquiry_statuses.sql
-- ----------------------------------------------------------------------------

-- Phase 10: Extend property_inquiries.status CHECK constraint to support
-- full seller workflow statuses ('contacted', 'negotiating') alongside existing ones.

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'public.property_inquiries'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%status%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.property_inquiries DROP CONSTRAINT %I', constraint_name);
  END IF;

  ALTER TABLE public.property_inquiries
    ADD CONSTRAINT property_inquiries_status_check
    CHECK (status IN (
      'new',
      'contacted',
      'replied',
      'site_visit_requested',
      'site_visit_scheduled',
      'negotiating',
      'closed',
      'archived',
      'spam'
    ));
END $$;


-- ----------------------------------------------------------------------------
-- SOURCE: supabase/migrations/202612110006_atomic_listing_entitlements.sql
-- ----------------------------------------------------------------------------

-- Phase 11: Atomic Free Listing Entitlement & Concurrent Active Allowance RPC
-- Guarantees concurrency safety via pg_advisory_xact_lock(hashtext(p_user_id::text))
-- and strict separation between one-time lifetime free_first_listing entitlement
-- and concurrent active_listing_limit (with grace_until and over-limit enforcement).

CREATE OR REPLACE FUNCTION public.submit_property_with_entitlement(
  p_property_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_prop RECORD;
  v_entitlement RECORD;
  v_sub RECORD;
  v_plan RECORD;
  v_active_limit INTEGER := 1;
  v_active_used INTEGER := 0;
  v_has_paid_plan BOOLEAN := FALSE;
  v_is_in_grace BOOLEAN := FALSE;
  v_is_over_limit BOOLEAN := FALSE;
  v_has_available_free BOOLEAN := FALSE;
  v_is_same_consumed_prop BOOLEAN := FALSE;
  v_is_already_active BOOLEAN := FALSE;
  v_consumed_now BOOLEAN := FALSE;
BEGIN
  -- Defense-in-depth: if called with a JWT context, ensure caller is p_user_id or superadmin
  IF v_caller_id IS NOT NULL AND v_caller_id <> p_user_id AND NOT public.is_superadmin() THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'FORBIDDEN',
      'error', 'Forbidden: You cannot submit a listing for another user.'
    );
  END IF;

  -- Serialize all entitlement & submission checks per user for this transaction
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::text));

  -- Lock and verify target property
  SELECT id, dealer_id, status, transaction_type
  INTO v_prop
  FROM public.properties
  WHERE id = p_property_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'NOT_FOUND',
      'error', 'Listing not found.'
    );
  END IF;

  IF v_prop.dealer_id <> p_user_id THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'FORBIDDEN',
      'error', 'Forbidden: You do not own this listing.'
    );
  END IF;

  IF v_prop.transaction_type <> 'sale' THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'INVALID_TRANSACTION_TYPE',
      'error', 'Rental listings are currently disabled. Only property sales are supported.'
    );
  END IF;

  IF v_prop.status IN ('sold', 'suspended') THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'INVALID_STATUS',
      'error', format('Listings with status "%s" cannot be submitted for review.', v_prop.status)
    );
  END IF;

  v_is_already_active := v_prop.status IN ('pending_review', 'published');

  -- Lock user's lifetime free_first_listing entitlement row if it exists
  SELECT id, status, consumed_property_id
  INTO v_entitlement
  FROM public.listing_entitlements
  WHERE user_id = p_user_id
    AND grant_type = 'free_first_listing'
  FOR UPDATE;

  IF FOUND THEN
    v_has_available_free := (v_entitlement.status = 'available');
    v_is_same_consumed_prop := (
      v_entitlement.status = 'consumed'
      AND v_entitlement.consumed_property_id = p_property_id
    );
  END IF;

  -- Inspect most relevant subscription (active / grace_period / latest)
  SELECT us.id, us.plan_id, us.status, us.expires_at, us.grace_until
  INTO v_sub
  FROM public.user_subscriptions us
  WHERE us.user_id = p_user_id
  ORDER BY
    CASE
      WHEN us.status = 'active' THEN 0
      WHEN us.status = 'grace_period' THEN 1
      ELSE 2
    END,
    us.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    SELECT id, name, slug, active_listing_limit, price_inr
    INTO v_plan
    FROM public.subscription_plans
    WHERE id = v_sub.plan_id;

    IF FOUND THEN
      -- Determine if subscription is currently within active period or grace_until window
      IF v_sub.status = 'active' AND (v_sub.expires_at IS NULL OR v_sub.expires_at > NOW()) THEN
        v_active_limit := GREATEST(0, v_plan.active_listing_limit);
        v_has_paid_plan := (v_plan.price_inr > 0);
      ELSIF (
        v_sub.status = 'grace_period'
        OR (v_sub.status = 'active' AND v_sub.expires_at IS NOT NULL AND v_sub.expires_at <= NOW())
      ) AND v_sub.grace_until IS NOT NULL AND v_sub.grace_until > NOW() THEN
        v_is_in_grace := TRUE;
        v_active_limit := GREATEST(0, v_plan.active_listing_limit);
        v_has_paid_plan := (v_plan.price_inr > 0);
      ELSE
        -- Subscription expired and grace ended -> downgraded to Free allowance (1)
        v_active_limit := 1;
        v_has_paid_plan := FALSE;
      END IF;
    END IF;
  END IF;

  -- Count concurrent active listings (excluding p_property_id so editing/resubmitting does not double-count)
  SELECT COUNT(*)::INTEGER
  INTO v_active_used
  FROM public.properties
  WHERE dealer_id = p_user_id
    AND id <> p_property_id
    AND status IN ('pending_review', 'published');

  v_is_over_limit := (v_active_used >= v_active_limit);

  -- Block new submissions or draft/archived re-publishing when over-limit
  IF v_is_over_limit AND NOT v_is_already_active THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'OVER_LIMIT',
      'error', format(
        'Concurrent active listing limit reached (%s/%s). Archive an active listing or upgrade/renew your plan to submit.',
        v_active_used,
        v_active_limit
      ),
      'active_listings_used', v_active_used,
      'active_listing_limit', v_active_limit,
      'is_in_grace_period', v_is_in_grace
    );
  END IF;

  -- Require either: available free entitlement, active/grace paid plan, same consumed property, or already active
  IF NOT v_has_available_free
     AND NOT v_has_paid_plan
     AND NOT v_is_same_consumed_prop
     AND NOT v_is_already_active THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'NO_ENTITLEMENT',
      'error', 'Your one-time lifetime free listing entitlement has already been used. Upgrade to Seller Plus or Seller Pro to submit additional listings.',
      'active_listings_used', v_active_used,
      'active_listing_limit', v_active_limit
    );
  END IF;

  -- Consume one-time free_first_listing entitlement ONLY when using free entitlement
  -- (never consumed when user already has an active paid plan or is resubmitting same property)
  IF v_has_available_free AND NOT v_has_paid_plan AND NOT v_is_same_consumed_prop AND NOT v_is_already_active THEN
    UPDATE public.listing_entitlements
    SET
      status = 'consumed',
      consumed_property_id = p_property_id,
      consumed_at = NOW(),
      updated_at = NOW()
    WHERE id = v_entitlement.id
      AND status = 'available';

    v_consumed_now := TRUE;
  END IF;

  -- Transition listing to pending_review
  UPDATE public.properties
  SET
    status = 'pending_review',
    archived_at = NULL,
    updated_at = NOW()
  WHERE id = p_property_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'property_id', p_property_id,
    'status', 'pending_review',
    'entitlement_consumed', v_consumed_now,
    'active_listings_used', v_active_used + 1,
    'active_listing_limit', v_active_limit,
    'is_in_grace_period', v_is_in_grace
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_property_with_entitlement(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_property_with_entitlement(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_property_with_entitlement(UUID, UUID) TO service_role;


-- ----------------------------------------------------------------------------
-- SOURCE: supabase/migrations/202612110007_monetization_and_trust.sql
-- ----------------------------------------------------------------------------

-- Phase 12 & 13: Monetization (Promotion Products, Payments/Refunds) & Trust (Support Requests)
-- Additive, idempotent migration.

-- 1. public.promotion_products (admin-configurable promotion catalog in INR)
CREATE TABLE IF NOT EXISTS public.promotion_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  promotion_type TEXT NOT NULL CHECK (promotion_type IN ('featured', 'priority', 'spotlight')),
  placement TEXT NOT NULL,
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  price_inr INTEGER NOT NULL CHECK (price_inr >= 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  eligibility JSONB NOT NULL DEFAULT '{"allowed_statuses": ["published"]}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_promotion_products_updated_at ON public.promotion_products;
CREATE TRIGGER set_promotion_products_updated_at
  BEFORE UPDATE ON public.promotion_products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.promotion_products (
  slug,
  name,
  description,
  promotion_type,
  placement,
  duration_days,
  price_inr,
  currency,
  eligibility,
  is_active
)
VALUES
  (
    'homepage_featured',
    'Homepage Featured',
    'Prime placement in the Homepage Featured Properties showcase for 7 days.',
    'featured',
    'homepage_featured',
    7,
    1499,
    'INR',
    '{"allowed_statuses": ["published"], "requires_published": true}'::jsonb,
    true
  ),
  (
    'search_priority',
    'Search Priority',
    'Boosted ranking at the top of /explore search results for 14 days.',
    'priority',
    'search_priority',
    14,
    999,
    'INR',
    '{"allowed_statuses": ["published"], "requires_published": true}'::jsonb,
    true
  ),
  (
    'premium_badge',
    'Premium Badge',
    'Distinctive Spotlight promotion badge on property cards and detail views (does not fabricate verification).',
    'spotlight',
    'premium_badge',
    14,
    799,
    'INR',
    '{"allowed_statuses": ["published"], "requires_published": true}'::jsonb,
    true
  ),
  (
    'enhanced_gallery',
    'Enhanced Gallery',
    'Expanded featured gallery spotlight treatment on listing cards and detail pages for 30 days.',
    'featured',
    'enhanced_gallery',
    30,
    1299,
    'INR',
    '{"allowed_statuses": ["published"], "requires_published": true}'::jsonb,
    true
  ),
  (
    'extended_promotion',
    'Extended Promotion',
    'Combined 30-day Spotlight placement across homepage and explore search.',
    'spotlight',
    'extended_promotion',
    30,
    2499,
    'INR',
    '{"allowed_statuses": ["published"], "requires_published": true}'::jsonb,
    true
  )
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE public.promotion_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read active promotion products" ON public.promotion_products;
CREATE POLICY "Public can read active promotion products" ON public.promotion_products
  FOR SELECT USING (is_active = true OR public.is_superadmin());

DROP POLICY IF EXISTS "Superadmins manage promotion products" ON public.promotion_products;
CREATE POLICY "Superadmins manage promotion products" ON public.promotion_products
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- 2. public.support_requests
CREATE TABLE IF NOT EXISTS public.support_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  email TEXT,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general'
    CHECK (category IN ('general', 'billing', 'listing', 'verification', 'technical', 'legal')),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  assigned_admin_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  admin_notes TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_support_requests_updated_at ON public.support_requests;
CREATE TRIGGER set_support_requests_updated_at
  BEFORE UPDATE ON public.support_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_support_requests_user_id ON public.support_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_support_requests_status ON public.support_requests(status);

ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own support requests" ON public.support_requests;
CREATE POLICY "Users read own support requests" ON public.support_requests
  FOR SELECT USING (user_id = auth.uid() OR public.is_superadmin());

DROP POLICY IF EXISTS "Users create own support requests" ON public.support_requests;
CREATE POLICY "Users create own support requests" ON public.support_requests
  FOR INSERT WITH CHECK (
    (auth.uid() IS NOT NULL AND user_id = auth.uid())
    OR (auth.uid() IS NULL AND user_id IS NULL AND email IS NOT NULL)
    OR public.is_superadmin()
  );

DROP POLICY IF EXISTS "Superadmins manage support requests" ON public.support_requests;
CREATE POLICY "Superadmins manage support requests" ON public.support_requests
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- 3. Additive monetization columns on user_subscriptions, payments, property_promotions
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payment_purpose TEXT NOT NULL DEFAULT 'subscription',
  ADD COLUMN IF NOT EXISTS promotion_product_id UUID REFERENCES public.promotion_products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS webhook_event_id TEXT,
  ADD COLUMN IF NOT EXISTS refund_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS refund_reason TEXT,
  ADD COLUMN IF NOT EXISTS refund_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS refund_reviewed_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payments_payment_purpose_check'
      AND conrelid = 'public.payments'::regclass
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_payment_purpose_check
      CHECK (payment_purpose IN ('subscription', 'promotion', 'other'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payments_refund_status_check'
      AND conrelid = 'public.payments'::regclass
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_refund_status_check
      CHECK (refund_status IN ('none', 'requested', 'approved', 'rejected', 'processed'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_webhook_event_id_unique
  ON public.payments(webhook_event_id)
  WHERE webhook_event_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_provider_payment_id_unique
  ON public.payments(provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

ALTER TABLE public.property_promotions
  ADD COLUMN IF NOT EXISTS promotion_product_id UUID REFERENCES public.promotion_products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_property_promotions_product_id
  ON public.property_promotions(promotion_product_id);


-- ----------------------------------------------------------------------------
-- SOURCE: supabase/migrations/202612110008_audit_security_hardening.sql
-- ----------------------------------------------------------------------------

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

