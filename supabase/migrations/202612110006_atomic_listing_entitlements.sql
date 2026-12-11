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
