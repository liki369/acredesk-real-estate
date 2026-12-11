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
