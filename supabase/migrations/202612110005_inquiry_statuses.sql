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
