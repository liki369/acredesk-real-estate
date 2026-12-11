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
