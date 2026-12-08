-- ============================================================================
-- SONATCOFFEE INCREMENTAL MIGRATION: INSTANT BUSINESS ACTIVATION
-- Non-destructive & idempotent migration for databases already running schema.sql
-- + 20261208_business_retirement_transfer.sql
-- ============================================================================

BEGIN;

-- 1. Set new business default status to approved (instant storefront activation)
ALTER TABLE public.businesses
  ALTER COLUMN business_status SET DEFAULT 'approved';

-- 2. Safely transition legacy pending registrations and keep restricted shops inactive
SELECT pg_catalog.set_config('sonat.allow_business_lifecycle', 'on', true);

UPDATE public.businesses
SET business_status = 'approved',
    is_active = COALESCE(is_active, TRUE)
WHERE business_status = 'pending';

UPDATE public.businesses
SET is_active = FALSE
WHERE business_status IN ('rejected', 'suspended', 'closed')
  AND is_active = TRUE;

SELECT pg_catalog.set_config('sonat.allow_business_lifecycle', 'off', true);

-- 3. Replace businesses INSERT policy so new shops start approved & active cleanly
DROP POLICY IF EXISTS "Authenticated users can register a new pending business" ON public.businesses;
DROP POLICY IF EXISTS "Authenticated users can register a new active business" ON public.businesses;

CREATE POLICY "Authenticated users can register a new active business"
  ON public.businesses FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND owner_id = auth.uid()
    AND business_status = 'approved'
    AND is_active = TRUE
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND rejection_reason IS NULL
    AND closed_at IS NULL
    AND closed_by IS NULL
    AND closure_reason IS NULL
  );

-- 4. Keep owner-only non-destructive permanent business closure consistent
CREATE OR REPLACE FUNCTION public.close_business(
  p_business_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor UUID;
  v_business public.businesses%ROWTYPE;
  v_open_orders_count INTEGER := 0;
  v_still_owns_other BOOLEAN := FALSE;
  v_closed_at TIMESTAMPTZ := NOW();
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_business
  FROM public.businesses
  WHERE id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Coffee business not found';
  END IF;

  IF v_business.owner_id <> v_actor THEN
    RAISE EXCEPTION 'Unauthorized: only the business owner may permanently close this business';
  END IF;

  IF v_business.business_status = 'closed' THEN
    RAISE EXCEPTION 'This coffee business is already permanently closed';
  END IF;

  SELECT COUNT(*)::INTEGER
  INTO v_open_orders_count
  FROM public.orders o
  WHERE o.business_id = p_business_id
    AND o.order_status IN ('Pending', 'Accepted', 'Preparing', 'Ready for Pickup');

  IF v_open_orders_count > 0 THEN
    RAISE EXCEPTION 'Cannot close business while % active pickup order(s) remain in progress. Complete or cancel active orders first.',
      v_open_orders_count;
  END IF;

  PERFORM pg_catalog.set_config('sonat.allow_business_lifecycle', 'on', true);
  PERFORM pg_catalog.set_config('sonat.allow_owner_membership', 'on', true);
  PERFORM pg_catalog.set_config('sonat.allow_invitation_accept', 'on', true);
  PERFORM pg_catalog.set_config('sonat.allow_profile_role_sync', 'on', true);

  UPDATE public.business_ownership_transfers
  SET status = 'cancelled',
      responded_by = v_actor,
      responded_at = v_closed_at
  WHERE business_id = p_business_id
    AND status = 'pending';

  UPDATE public.staff_invitations
  SET status = 'revoked'
  WHERE business_id = p_business_id
    AND status = 'pending';

  UPDATE public.businesses
  SET business_status = 'closed',
      is_active = FALSE,
      closed_at = v_closed_at,
      closed_by = v_actor,
      closure_reason = NULLIF(LEFT(TRIM(COALESCE(p_reason, '')), 500), '')
  WHERE id = p_business_id;

  UPDATE public.business_memberships
  SET is_active = FALSE
  WHERE business_id = p_business_id
    AND is_active = TRUE;

  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.owner_id = v_business.owner_id
      AND b.id <> p_business_id
      AND b.business_status <> 'closed'
  ) INTO v_still_owns_other;

  IF NOT v_still_owns_other THEN
    UPDATE public.profiles
    SET account_type = 'customer'
    WHERE id = v_business.owner_id
      AND account_type <> 'customer';
  END IF;

  PERFORM pg_catalog.set_config('sonat.allow_profile_role_sync', 'off', true);
  PERFORM pg_catalog.set_config('sonat.allow_invitation_accept', 'off', true);
  PERFORM pg_catalog.set_config('sonat.allow_owner_membership', 'off', true);
  PERFORM pg_catalog.set_config('sonat.allow_business_lifecycle', 'off', true);

  RETURN jsonb_build_object(
    'business_id', p_business_id,
    'business_name', v_business.name,
    'business_status', 'closed',
    'closed_at', v_closed_at,
    'closed_by', v_actor,
    'owner_account_type', CASE WHEN v_still_owns_other THEN 'business_owner' ELSE 'customer' END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.close_business(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_business(UUID, TEXT) TO authenticated;

COMMIT;
