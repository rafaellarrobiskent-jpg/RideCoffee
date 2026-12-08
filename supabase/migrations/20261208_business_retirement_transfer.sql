-- ============================================================================
-- SONATCOFFEE INCREMENTAL MIGRATION: BUSINESS RETIREMENT, TRANSFER & CLOSURE
-- Non-destructive & idempotent migration for databases already running schema.sql
-- ============================================================================

BEGIN;

-- 1. Extend public.businesses for permanent, non-destructive closure lifecycle
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS closed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS closure_reason TEXT;

DO $$
DECLARE
  v_conname TEXT;
BEGIN
  FOR v_conname IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.businesses'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%business_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.businesses DROP CONSTRAINT %I', v_conname);
  END LOOP;
END $$;

ALTER TABLE public.businesses
  ADD CONSTRAINT chk_businesses_status
  CHECK (business_status IN ('pending', 'approved', 'rejected', 'suspended', 'closed'));

-- 2. Add two-step confirmed ownership transfer + audit table
CREATE TABLE IF NOT EXISTS public.business_ownership_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  from_owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  to_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  notes TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  responded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  responded_at TIMESTAMPTZ,
  CONSTRAINT chk_transfer_distinct_users CHECK (from_owner_id <> to_user_id),
  CONSTRAINT chk_transfer_expiry CHECK (expires_at > requested_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_business_ownership_transfers_one_pending
  ON public.business_ownership_transfers (business_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_ownership_transfers_business
  ON public.business_ownership_transfers (business_id, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_ownership_transfers_to_user_pending
  ON public.business_ownership_transfers (to_user_id, status, expires_at DESC);

ALTER TABLE public.business_ownership_transfers ENABLE ROW LEVEL SECURITY;

-- 3. Lifecycle helper & hardened trigger/function guards
CREATE OR REPLACE FUNCTION public.is_business_open_for_management(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.id = p_business_id
      AND b.business_status <> 'closed'
  );
$$;

CREATE OR REPLACE FUNCTION public.guard_business_status_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF pg_catalog.current_setting('sonat.allow_business_lifecycle', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF OLD.business_status = 'closed' AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Closed businesses are permanently locked and cannot be modified';
  END IF;

  IF (
    NEW.business_status = 'closed'
    OR NEW.closed_at IS DISTINCT FROM OLD.closed_at
    OR NEW.closed_by IS DISTINCT FROM OLD.closed_by
    OR NEW.closure_reason IS DISTINCT FROM OLD.closure_reason
  )
  AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Unauthorized: business closure must be performed through close_business RPC';
  END IF;

  IF (
    NEW.id IS DISTINCT FROM OLD.id
    OR NEW.business_status IS DISTINCT FROM OLD.business_status
    OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
    OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
    OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
    OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
  )
  AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Unauthorized: business status and ownership cannot be modified directly';
  END IF;

  IF NEW.business_status IN ('rejected', 'suspended', 'closed')
     AND NEW.is_active = TRUE
     AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Unauthorized: restricted businesses cannot enable storefront visibility';
  END IF;
  RETURN NEW;
END;
$$;

-- Prevent invitations, order transitions, and inventory changes on closed businesses
CREATE OR REPLACE FUNCTION public.accept_staff_invitation(p_token_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_user_email TEXT;
  v_email_confirmed TIMESTAMPTZ;
  v_inv public.staff_invitations%ROWTYPE;
  v_biz public.businesses%ROWTYPE;
  v_existing_membership public.business_memberships%ROWTYPE;
  v_has_existing_membership BOOLEAN := FALSE;
  v_role_preserved BOOLEAN := FALSE;
  v_reactivated BOOLEAN := FALSE;
  v_final_role TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to accept a staff invitation';
  END IF;

  IF p_token_hash IS NULL OR LENGTH(TRIM(p_token_hash)) < 32 THEN
    RAISE EXCEPTION 'Invalid invitation token';
  END IF;

  SELECT email, email_confirmed_at
  INTO v_user_email, v_email_confirmed
  FROM auth.users
  WHERE id = v_user_id;

  IF v_email_confirmed IS NULL THEN
    RAISE EXCEPTION 'Your email address must be verified before accepting a staff invitation';
  END IF;

  SELECT *
  INTO v_inv
  FROM public.staff_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found or invalid token';
  END IF;

  IF v_inv.status = 'revoked' THEN
    RAISE EXCEPTION 'This invitation has been revoked by the business owner';
  END IF;

  IF v_inv.status = 'accepted' THEN
    RAISE EXCEPTION 'This invitation has already been used';
  END IF;

  IF v_inv.status = 'expired' OR v_inv.expires_at < NOW() THEN
    RAISE EXCEPTION 'This invitation has expired';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'This invitation is no longer active';
  END IF;

  IF LOWER(TRIM(COALESCE(v_user_email, ''))) <> LOWER(TRIM(v_inv.invited_email)) THEN
    RAISE EXCEPTION 'This invitation was issued for %; please sign in with that verified email',
      v_inv.invited_email;
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = v_inv.business_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Associated business no longer exists';
  END IF;

  IF v_biz.business_status IN ('rejected', 'suspended', 'closed') THEN
    RAISE EXCEPTION 'This coffee business is not currently accepting staff invitations';
  END IF;

  IF v_biz.owner_id = v_user_id THEN
    RAISE EXCEPTION 'Business owners already hold full ownership of this business';
  END IF;

  SELECT *
  INTO v_existing_membership
  FROM public.business_memberships
  WHERE business_id = v_inv.business_id
    AND user_id = v_user_id
  FOR UPDATE;

  v_has_existing_membership := FOUND;

  IF v_has_existing_membership AND v_existing_membership.is_active = TRUE THEN
    v_role_preserved := TRUE;
    v_reactivated := FALSE;
    v_final_role := v_existing_membership.member_role;

    PERFORM pg_catalog.set_config('sonat.allow_invitation_accept', 'on', true);

    UPDATE public.staff_invitations
    SET status = 'accepted',
        accepted_by = v_user_id,
        accepted_at = NOW()
    WHERE id = v_inv.id;

    PERFORM pg_catalog.set_config('sonat.allow_invitation_accept', 'off', true);

    RETURN jsonb_build_object(
      'business_id', v_biz.id,
      'business_name', v_biz.name,
      'business_slug', v_biz.slug,
      'member_role', v_final_role,
      'invited_role', v_inv.invited_role,
      'already_member', TRUE,
      'role_preserved', v_role_preserved,
      'reactivated', v_reactivated,
      'status', 'accepted',
      'message', FORMAT(
        'You already hold an active %s role at %s. Your existing role was kept unchanged.',
        v_final_role,
        v_biz.name
      )
    );
  END IF;

  IF v_has_existing_membership THEN
    IF v_existing_membership.member_role = 'owner' THEN
      RAISE EXCEPTION 'Business owners already hold full ownership of this business';
    END IF;

    IF v_existing_membership.member_role IS DISTINCT FROM v_inv.invited_role THEN
      RAISE EXCEPTION 'Cannot accept % invitation: you previously held an inactive % role at %. Ask the business owner to resolve or remove the prior membership first',
        v_inv.invited_role,
        v_existing_membership.member_role,
        v_biz.name;
    END IF;

    PERFORM pg_catalog.set_config('sonat.allow_invitation_accept', 'on', true);

    UPDATE public.business_memberships
    SET is_active = TRUE,
        invited_by = v_inv.invited_by,
        joined_at = NOW()
    WHERE id = v_existing_membership.id
      AND member_role <> 'owner';

    v_reactivated := TRUE;
    v_role_preserved := TRUE;
    v_final_role := v_existing_membership.member_role;
  ELSE
    PERFORM pg_catalog.set_config('sonat.allow_invitation_accept', 'on', true);

    INSERT INTO public.business_memberships (
      business_id,
      user_id,
      member_role,
      is_active,
      invited_by
    ) VALUES (
      v_inv.business_id,
      v_user_id,
      v_inv.invited_role,
      TRUE,
      v_inv.invited_by
    );

    v_reactivated := FALSE;
    v_role_preserved := FALSE;
    v_final_role := v_inv.invited_role;
  END IF;

  UPDATE public.staff_invitations
  SET status = 'accepted',
      accepted_by = v_user_id,
      accepted_at = NOW()
  WHERE id = v_inv.id;

  PERFORM pg_catalog.set_config('sonat.allow_invitation_accept', 'off', true);

  RETURN jsonb_build_object(
    'business_id', v_biz.id,
    'business_name', v_biz.name,
    'business_slug', v_biz.slug,
    'member_role', v_final_role,
    'invited_role', v_inv.invited_role,
    'already_member', FALSE,
    'role_preserved', v_role_preserved,
    'reactivated', v_reactivated,
    'status', 'accepted',
    'message', CASE
      WHEN v_reactivated THEN FORMAT('Membership reactivated at %s as %s.', v_biz.name, v_final_role)
      ELSE FORMAT('Joined %s as %s.', v_biz.name, v_final_role)
    END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_order_status(
  p_order_id UUID,
  p_new_status TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor UUID;
  v_actor_role TEXT;
  v_order public.orders%ROWTYPE;
  v_allowed BOOLEAN := FALSE;
  v_unlocked INTEGER := 0;
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_new_status IS NULL THEN
    RAISE EXCEPTION 'Target order status is required';
  END IF;

  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  v_actor_role := public.get_business_member_role(v_order.business_id);
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'manager', 'barista', 'staff') THEN
    RAISE EXCEPTION 'Unauthorized: only authorized active members of this coffee business may update order status';
  END IF;

  IF NOT public.is_business_open_for_management(v_order.business_id) THEN
    RAISE EXCEPTION 'Cannot update orders for a permanently closed coffee business';
  END IF;

  IF p_new_status = 'Cancelled' AND v_order.inventory_deducted THEN
    RAISE EXCEPTION 'Cannot cancel an order after preparation has started and inventory has been deducted';
  END IF;

  IF v_order.order_status = 'Pending' AND p_new_status IN ('Accepted', 'Cancelled') THEN
    v_allowed := TRUE;
  ELSIF v_order.order_status = 'Accepted' AND p_new_status IN ('Preparing', 'Cancelled') THEN
    v_allowed := TRUE;
  ELSIF v_order.order_status = 'Preparing' AND p_new_status = 'Ready for Pickup' THEN
    v_allowed := TRUE;
  ELSIF v_order.order_status = 'Ready for Pickup' AND p_new_status = 'Completed' THEN
    v_allowed := TRUE;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Invalid status transition from % to %', v_order.order_status, p_new_status;
  END IF;

  IF p_new_status = 'Preparing' THEN
    PERFORM public.deduct_inventory_for_order(p_order_id, v_actor);
  END IF;

  UPDATE public.orders
  SET
    order_status = p_new_status,
    payment_status = CASE
      WHEN p_new_status = 'Completed' THEN 'paid'
      ELSE payment_status
    END
  WHERE id = p_order_id
  RETURNING inventory_deducted INTO v_order.inventory_deducted;

  IF p_new_status = 'Cancelled' AND v_order.promotion_id IS NOT NULL THEN
    UPDATE public.promotion_redemptions
    SET status = 'released',
        released_at = NOW()
    WHERE order_id = p_order_id
      AND business_id = v_order.business_id
      AND status = 'active';
  END IF;

  INSERT INTO public.order_status_history (
    business_id,
    order_id,
    changed_by,
    old_status,
    new_status,
    notes
  ) VALUES (
    v_order.business_id,
    p_order_id,
    v_actor,
    v_order.order_status,
    p_new_status,
    NULLIF(LEFT(TRIM(COALESCE(p_notes, '')), 500), '')
  );

  IF p_new_status = 'Completed' THEN
    v_unlocked := public.evaluate_customer_event_rewards(v_order.customer_id, v_order.business_id);
  END IF;

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'business_id', v_order.business_id,
    'old_status', v_order.order_status,
    'new_status', p_new_status,
    'inventory_deducted', v_order.inventory_deducted,
    'unlocked_borders_count', v_unlocked
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_inventory_transaction(
  p_business_id UUID,
  p_ingredient_id UUID,
  p_transaction_type TEXT,
  p_quantity NUMERIC,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor UUID;
  v_ing public.ingredients%ROWTYPE;
  v_new_stock NUMERIC(10, 2);
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL OR NOT public.is_business_manager_or_owner(p_business_id) THEN
    RAISE EXCEPTION 'Unauthorized: owner or manager access required for inventory updates';
  END IF;

  IF NOT public.is_business_open_for_management(p_business_id) THEN
    RAISE EXCEPTION 'Cannot update inventory for a permanently closed coffee business';
  END IF;

  IF p_transaction_type NOT IN ('stock_in', 'stock_out', 'adjustment') THEN
    RAISE EXCEPTION 'Invalid inventory transaction type';
  END IF;

  IF p_quantity IS NULL THEN
    RAISE EXCEPTION 'Quantity is required';
  END IF;

  SELECT *
  INTO v_ing
  FROM public.ingredients
  WHERE id = p_ingredient_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ingredient not found in this business';
  END IF;

  IF p_transaction_type IN ('stock_in', 'stock_out') AND p_quantity <= 0 THEN
    RAISE EXCEPTION 'Stock-in and stock-out quantities must be positive';
  END IF;

  IF p_transaction_type = 'adjustment' AND p_quantity = 0 THEN
    RAISE EXCEPTION 'Adjustment quantity cannot be zero';
  END IF;

  IF p_transaction_type = 'stock_in' THEN
    v_new_stock := v_ing.current_stock + p_quantity;
  ELSIF p_transaction_type = 'stock_out' THEN
    v_new_stock := v_ing.current_stock - p_quantity;
  ELSE
    v_new_stock := v_ing.current_stock + p_quantity;
  END IF;

  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'Resulting stock cannot be negative';
  END IF;

  PERFORM pg_catalog.set_config('sonat.allow_stock_mutation', 'on', true);

  UPDATE public.ingredients
  SET current_stock = v_new_stock
  WHERE id = p_ingredient_id
    AND business_id = p_business_id;

  PERFORM pg_catalog.set_config('sonat.allow_stock_mutation', 'off', true);

  INSERT INTO public.inventory_transactions (
    business_id,
    ingredient_id,
    performed_by,
    transaction_type,
    quantity,
    reason
  ) VALUES (
    p_business_id,
    p_ingredient_id,
    v_actor,
    p_transaction_type,
    p_quantity,
    NULLIF(TRIM(COALESCE(p_reason, '')), '')
  );

  RETURN jsonb_build_object(
    'ingredient_id', p_ingredient_id,
    'previous_stock', v_ing.current_stock,
    'new_stock', v_new_stock
  );
END;
$$;

-- 4. Ownership Transfer & Business Closure RPCs
CREATE OR REPLACE FUNCTION public.request_business_ownership_transfer(
  p_business_id UUID,
  p_to_user_id UUID,
  p_notes TEXT DEFAULT NULL,
  p_expires_in_days INTEGER DEFAULT 7
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor UUID;
  v_business public.businesses%ROWTYPE;
  v_target_membership public.business_memberships%ROWTYPE;
  v_transfer_id UUID;
  v_expires_days INTEGER;
  v_expires_at TIMESTAMPTZ;
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_to_user_id IS NULL THEN
    RAISE EXCEPTION 'Target business member is required';
  END IF;

  IF p_to_user_id = v_actor THEN
    RAISE EXCEPTION 'You already own this coffee business';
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
    RAISE EXCEPTION 'Unauthorized: only the current business owner may initiate an ownership transfer';
  END IF;

  IF v_business.business_status = 'closed' THEN
    RAISE EXCEPTION 'Cannot transfer ownership of a permanently closed business';
  END IF;

  IF v_business.business_status IN ('rejected', 'suspended') THEN
    RAISE EXCEPTION 'Cannot transfer ownership while the business status is %', v_business.business_status;
  END IF;

  UPDATE public.business_ownership_transfers
  SET status = 'expired',
      responded_at = NOW()
  WHERE business_id = p_business_id
    AND status = 'pending'
    AND expires_at < NOW();

  IF EXISTS (
    SELECT 1
    FROM public.business_ownership_transfers
    WHERE business_id = p_business_id
      AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'An ownership transfer request is already pending for this business. Cancel it before starting a new request.';
  END IF;

  SELECT *
  INTO v_target_membership
  FROM public.business_memberships
  WHERE business_id = p_business_id
    AND user_id = p_to_user_id
    AND is_active = TRUE
    AND member_role IN ('manager', 'barista', 'staff')
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected recipient must be an active member of this coffee business';
  END IF;

  v_expires_days := LEAST(GREATEST(COALESCE(p_expires_in_days, 7), 1), 30);
  v_expires_at := NOW() + make_interval(days => v_expires_days);

  INSERT INTO public.business_ownership_transfers (
    business_id,
    from_owner_id,
    to_user_id,
    status,
    notes,
    expires_at
  ) VALUES (
    p_business_id,
    v_actor,
    p_to_user_id,
    'pending',
    NULLIF(LEFT(TRIM(COALESCE(p_notes, '')), 500), ''),
    v_expires_at
  )
  RETURNING id INTO v_transfer_id;

  RETURN jsonb_build_object(
    'transfer_id', v_transfer_id,
    'business_id', p_business_id,
    'to_user_id', p_to_user_id,
    'status', 'pending',
    'expires_at', v_expires_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_business_ownership_transfer(
  p_transfer_id UUID,
  p_accept BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor UUID;
  v_transfer public.business_ownership_transfers%ROWTYPE;
  v_business public.businesses%ROWTYPE;
  v_receiver_membership public.business_memberships%ROWTYPE;
  v_still_owns_other BOOLEAN := FALSE;
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_transfer
  FROM public.business_ownership_transfers
  WHERE id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ownership transfer request not found';
  END IF;

  IF v_transfer.to_user_id <> v_actor THEN
    RAISE EXCEPTION 'Unauthorized: only the designated receiving member may accept or decline this transfer';
  END IF;

  IF v_transfer.status <> 'pending' THEN
    RAISE EXCEPTION 'This ownership transfer request is already %', v_transfer.status;
  END IF;

  IF v_transfer.expires_at < NOW() THEN
    RAISE EXCEPTION 'This ownership transfer request has expired. Ask the business owner to send a new transfer request.';
  END IF;

  IF NOT p_accept THEN
    UPDATE public.business_ownership_transfers
    SET status = 'declined',
        responded_by = v_actor,
        responded_at = NOW()
    WHERE id = p_transfer_id;

    RETURN jsonb_build_object(
      'transfer_id', p_transfer_id,
      'business_id', v_transfer.business_id,
      'accepted', FALSE,
      'status', 'declined'
    );
  END IF;

  SELECT *
  INTO v_business
  FROM public.businesses
  WHERE id = v_transfer.business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Associated coffee business no longer exists';
  END IF;

  IF v_business.business_status IN ('closed', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Ownership transfer cannot be completed while business status is %', v_business.business_status;
  END IF;

  IF v_business.owner_id <> v_transfer.from_owner_id THEN
    RAISE EXCEPTION 'Business ownership changed before this transfer could be accepted';
  END IF;

  SELECT *
  INTO v_receiver_membership
  FROM public.business_memberships
  WHERE business_id = v_business.id
    AND user_id = v_transfer.to_user_id
    AND is_active = TRUE
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'You must remain an active member of this business to accept ownership';
  END IF;

  PERFORM pg_catalog.set_config('sonat.allow_business_lifecycle', 'on', true);
  PERFORM pg_catalog.set_config('sonat.allow_owner_membership', 'on', true);
  PERFORM pg_catalog.set_config('sonat.allow_profile_role_sync', 'on', true);

  UPDATE public.businesses
  SET owner_id = v_transfer.to_user_id
  WHERE id = v_business.id;

  UPDATE public.business_memberships
  SET member_role = 'owner',
      is_active = TRUE
  WHERE id = v_receiver_membership.id;

  UPDATE public.business_memberships
  SET member_role = 'staff',
      is_active = FALSE
  WHERE business_id = v_business.id
    AND user_id = v_transfer.from_owner_id;

  UPDATE public.profiles
  SET account_type = 'business_owner'
  WHERE id = v_transfer.to_user_id
    AND account_type <> 'business_owner';

  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.owner_id = v_transfer.from_owner_id
      AND b.id <> v_business.id
      AND b.business_status <> 'closed'
  ) INTO v_still_owns_other;

  IF NOT v_still_owns_other THEN
    UPDATE public.profiles
    SET account_type = 'customer'
    WHERE id = v_transfer.from_owner_id
      AND account_type <> 'customer';
  END IF;

  UPDATE public.business_ownership_transfers
  SET status = 'accepted',
      responded_by = v_actor,
      responded_at = NOW()
  WHERE id = p_transfer_id;

  PERFORM pg_catalog.set_config('sonat.allow_profile_role_sync', 'off', true);
  PERFORM pg_catalog.set_config('sonat.allow_owner_membership', 'off', true);
  PERFORM pg_catalog.set_config('sonat.allow_business_lifecycle', 'off', true);

  RETURN jsonb_build_object(
    'transfer_id', p_transfer_id,
    'business_id', v_business.id,
    'business_name', v_business.name,
    'accepted', TRUE,
    'status', 'accepted',
    'new_owner_id', v_transfer.to_user_id,
    'previous_owner_id', v_transfer.from_owner_id,
    'previous_owner_account_type', CASE WHEN v_still_owns_other THEN 'business_owner' ELSE 'customer' END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_business_ownership_transfer(
  p_transfer_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor UUID;
  v_transfer public.business_ownership_transfers%ROWTYPE;
  v_business public.businesses%ROWTYPE;
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_transfer
  FROM public.business_ownership_transfers
  WHERE id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ownership transfer request not found';
  END IF;

  SELECT *
  INTO v_business
  FROM public.businesses
  WHERE id = v_transfer.business_id;

  IF NOT FOUND OR v_business.owner_id <> v_actor THEN
    RAISE EXCEPTION 'Unauthorized: only the current business owner may cancel this transfer';
  END IF;

  IF v_transfer.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending ownership transfer requests can be cancelled';
  END IF;

  UPDATE public.business_ownership_transfers
  SET status = 'cancelled',
      responded_by = v_actor,
      responded_at = NOW()
  WHERE id = p_transfer_id;

  RETURN jsonb_build_object(
    'transfer_id', p_transfer_id,
    'business_id', v_transfer.business_id,
    'status', 'cancelled'
  );
END;
$$;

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

-- 5. Refresh management RLS policies to block mutations on closed businesses
DROP POLICY IF EXISTS "Business owners update own business details" ON public.businesses;
CREATE POLICY "Business owners update own business details"
  ON public.businesses FOR UPDATE
  TO authenticated
  USING (public.is_business_owner(id) AND public.is_business_open_for_management(id))
  WITH CHECK (public.is_business_owner(id) AND public.is_business_open_for_management(id));

DROP POLICY IF EXISTS "Owners update non-owner memberships" ON public.business_memberships;
CREATE POLICY "Owners update non-owner memberships"
  ON public.business_memberships FOR UPDATE
  TO authenticated
  USING (
    public.is_business_owner(business_id)
    AND public.is_business_open_for_management(business_id)
    AND member_role <> 'owner'
  )
  WITH CHECK (
    public.is_business_owner(business_id)
    AND public.is_business_open_for_management(business_id)
    AND member_role IN ('manager', 'barista', 'staff')
  );

DROP POLICY IF EXISTS "Managers update barista and staff memberships" ON public.business_memberships;
CREATE POLICY "Managers update barista and staff memberships"
  ON public.business_memberships FOR UPDATE
  TO authenticated
  USING (
    public.get_business_member_role(business_id) = 'manager'
    AND member_role IN ('barista', 'staff')
    AND user_id <> auth.uid()
    AND public.is_business_open_for_management(business_id)
  )
  WITH CHECK (
    public.get_business_member_role(business_id) = 'manager'
    AND member_role IN ('barista', 'staff')
    AND user_id <> auth.uid()
    AND public.is_business_open_for_management(business_id)
  );

DROP POLICY IF EXISTS "Owners remove non-owner memberships" ON public.business_memberships;
CREATE POLICY "Owners remove non-owner memberships"
  ON public.business_memberships FOR DELETE
  TO authenticated
  USING (
    public.is_business_owner(business_id)
    AND public.is_business_open_for_management(business_id)
    AND member_role <> 'owner'
  );

DROP POLICY IF EXISTS "Managers remove barista and staff memberships" ON public.business_memberships;
CREATE POLICY "Managers remove barista and staff memberships"
  ON public.business_memberships FOR DELETE
  TO authenticated
  USING (
    public.get_business_member_role(business_id) = 'manager'
    AND member_role IN ('barista', 'staff')
    AND user_id <> auth.uid()
    AND public.is_business_open_for_management(business_id)
  );

DROP POLICY IF EXISTS "Owners and managers create scoped staff invitations" ON public.staff_invitations;
CREATE POLICY "Owners and managers create scoped staff invitations"
  ON public.staff_invitations FOR INSERT
  TO authenticated
  WITH CHECK (
    invited_by = auth.uid()
    AND status = 'pending'
    AND accepted_by IS NULL
    AND accepted_at IS NULL
    AND public.is_business_open_for_management(business_id)
    AND (
      public.is_business_owner(business_id)
      OR (
        public.get_business_member_role(business_id) = 'manager'
        AND invited_role IN ('barista', 'staff')
      )
    )
  );

DROP POLICY IF EXISTS "Owners and managers revoke pending invitations" ON public.staff_invitations;
CREATE POLICY "Owners and managers revoke pending invitations"
  ON public.staff_invitations FOR UPDATE
  TO authenticated
  USING (
    status = 'pending'
    AND public.is_business_open_for_management(business_id)
    AND (
      public.is_business_owner(business_id)
      OR (
        public.get_business_member_role(business_id) = 'manager'
        AND invited_role IN ('barista', 'staff')
      )
    )
  )
  WITH CHECK (
    status = 'revoked'
    AND public.is_business_open_for_management(business_id)
    AND (
      public.is_business_owner(business_id)
      OR (
        public.get_business_member_role(business_id) = 'manager'
        AND invited_role IN ('barista', 'staff')
      )
    )
  );

DROP POLICY IF EXISTS "Owners and managers manage categories" ON public.categories;
CREATE POLICY "Owners and managers manage categories"
  ON public.categories FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners and managers manage events" ON public.events;
CREATE POLICY "Owners and managers manage events"
  ON public.events FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners and managers manage products" ON public.products;
CREATE POLICY "Owners and managers manage products"
  ON public.products FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners and managers manage product sizes" ON public.product_sizes;
CREATE POLICY "Owners and managers manage product sizes"
  ON public.product_sizes FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners and managers manage add-ons" ON public.add_ons;
CREATE POLICY "Owners and managers manage add-ons"
  ON public.add_ons FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners and managers manage product add-ons" ON public.product_add_ons;
CREATE POLICY "Owners and managers manage product add-ons"
  ON public.product_add_ons FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners and managers manage promotions" ON public.promotions;
CREATE POLICY "Owners and managers manage promotions"
  ON public.promotions FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners and managers manage business ingredients" ON public.ingredients;
CREATE POLICY "Owners and managers manage business ingredients"
  ON public.ingredients FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners and managers manage product recipes" ON public.product_ingredients;
CREATE POLICY "Owners and managers manage product recipes"
  ON public.product_ingredients FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners manage their business borders; platform admins manage global borders" ON public.profile_borders;
DROP POLICY IF EXISTS "Owners and managers manage their business borders" ON public.profile_borders;
CREATE POLICY "Owners and managers manage their business borders"
  ON public.profile_borders FOR ALL
  TO authenticated
  USING (
    business_id IS NOT NULL
    AND public.is_business_manager_or_owner(business_id)
    AND public.is_business_open_for_management(business_id)
  )
  WITH CHECK (
    business_id IS NOT NULL
    AND public.is_business_manager_or_owner(business_id)
    AND public.is_business_open_for_management(business_id)
  );

DROP POLICY IF EXISTS "Owners and managers manage business event rewards" ON public.event_rewards;
CREATE POLICY "Owners and managers manage business event rewards"
  ON public.event_rewards FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

DROP POLICY IF EXISTS "Owners, designated recipients, and admins read ownership transfers" ON public.business_ownership_transfers;
DROP POLICY IF EXISTS "Owners and designated recipients read ownership transfers" ON public.business_ownership_transfers;
CREATE POLICY "Owners and designated recipients read ownership transfers"
  ON public.business_ownership_transfers FOR SELECT
  TO authenticated
  USING (
    from_owner_id = auth.uid()
    OR to_user_id = auth.uid()
    OR public.is_business_owner(business_id)
  );

-- 6. Least-privilege table & function grants for the new objects
REVOKE ALL ON TABLE public.business_ownership_transfers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.business_ownership_transfers TO authenticated;

REVOKE ALL ON FUNCTION public.is_business_open_for_management(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_business_open_for_management(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.request_business_ownership_transfer(UUID, UUID, TEXT, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_business_ownership_transfer(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_business_ownership_transfer(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.close_business(UUID, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.request_business_ownership_transfer(UUID, UUID, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_business_ownership_transfer(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_business_ownership_transfer(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_business(UUID, TEXT) TO authenticated;

COMMIT;
