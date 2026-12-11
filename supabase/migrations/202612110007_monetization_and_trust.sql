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
