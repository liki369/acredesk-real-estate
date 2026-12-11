-- ============================================================================
-- AcreDesk Marketplace 2.0 — STEP 1 (Run this FIRST by itself in SQL Editor)
-- Commits the new enum values on public.property_status so Step 2 can use them.
-- ============================================================================

ALTER TYPE public.property_status ADD VALUE IF NOT EXISTS 'archived';
ALTER TYPE public.property_status ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE public.property_status ADD VALUE IF NOT EXISTS 'suspended';
