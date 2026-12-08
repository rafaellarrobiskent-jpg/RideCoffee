-- ============================================================================
-- SONATCOFFEE — REMOVE PLATFORM ADMINISTRATOR ROLE & WORKFLOWS MIGRATION
-- Safe, non-destructive, idempotent SQL migration reducing SonatCoffee to
-- strictly three user roles: Customer, Business Owner, and Shop Staff.
--
-- SAFETY NOTES:
--   1. Does NOT delete any auth.users, profiles, businesses, orders,
--      user_borders, or historical records.
--   2. Does NOT silently transfer or promote existing accounts. Any existing
--      user account retains its email, profile, account_type ('customer' or
--      'business_owner'), collected borders, orders, and business memberships.
--   3. Safely transitions legacy 'pending' shops to 'approved' (since no manual
--      approval queue remains) and keeps legacy 'rejected', 'suspended', and
--      'closed' shops inactive (is_active = FALSE) without deleting records.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. STORAGE BUCKET POLICIES (REMOVE ADMIN ACCESS)
-- ============================================================================
DROP POLICY IF EXISTS "Admins manage all sonatcoffee media" ON storage.objects;
DROP POLICY IF EXISTS "Platform admins read private onboarding files" ON storage.objects;
DROP POLICY IF EXISTS "Business managers manage scoped business media" ON storage.objects;

CREATE POLICY "Business managers manage scoped business media"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'sonatcoffee-media'
    AND array_length(storage.foldername(name), 1) >= 2
    AND (storage.foldername(name))[1] = 'businesses'
    AND CASE
      WHEN (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN public.is_business_manager_or_owner(((storage.foldername(name))[2])::UUID)
      ELSE FALSE
    END
  )
  WITH CHECK (
    bucket_id = 'sonatcoffee-media'
    AND array_length(storage.foldername(name), 1) >= 2
    AND (storage.foldername(name))[1] = 'businesses'
    AND CASE
      WHEN (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN public.is_business_manager_or_owner(((storage.foldername(name))[2])::UUID)
      ELSE FALSE
    END
  );

-- ============================================================================
-- 2. REPORTING SQL VIEWS (REMOVE is_platform_admin() DEPENDENCY)
-- ============================================================================
CREATE OR REPLACE VIEW public.business_sales_summary
WITH (security_invoker = true) AS
SELECT
  b.id AS business_id,
  b.name AS business_name,
  b.slug AS business_slug,
  COUNT(o.id)::INTEGER AS total_orders,
  COUNT(o.id) FILTER (WHERE o.created_at >= DATE_TRUNC('day', NOW()))::INTEGER AS todays_orders,
  COALESCE(SUM(o.total_amount) FILTER (WHERE o.order_status = 'Completed'), 0)::NUMERIC(10, 2) AS total_sales,
  COALESCE(SUM(o.total_amount) FILTER (WHERE o.order_status = 'Completed' AND o.created_at >= DATE_TRUNC('day', NOW())), 0)::NUMERIC(10, 2) AS todays_sales,
  COALESCE(SUM(o.total_amount) FILTER (WHERE o.order_status IN ('Pending', 'Accepted', 'Preparing', 'Ready for Pickup')), 0)::NUMERIC(10, 2) AS active_pipeline_order_value,
  COALESCE(SUM(o.total_amount) FILTER (WHERE o.order_status IN ('Pending', 'Accepted', 'Preparing', 'Ready for Pickup') AND o.created_at >= DATE_TRUNC('day', NOW())), 0)::NUMERIC(10, 2) AS todays_pipeline_order_value,
  COUNT(o.id) FILTER (WHERE o.order_status = 'Pending')::INTEGER AS pending_orders,
  COUNT(o.id) FILTER (WHERE o.order_status = 'Accepted')::INTEGER AS accepted_orders,
  COUNT(o.id) FILTER (WHERE o.order_status = 'Preparing')::INTEGER AS preparing_orders,
  COUNT(o.id) FILTER (WHERE o.order_status = 'Ready for Pickup')::INTEGER AS ready_orders,
  COUNT(o.id) FILTER (WHERE o.order_status = 'Completed')::INTEGER AS completed_orders,
  COUNT(o.id) FILTER (WHERE o.order_status = 'Cancelled')::INTEGER AS cancelled_orders,
  (
    SELECT COUNT(*)::INTEGER
    FROM public.ingredients ing
    WHERE ing.business_id = b.id
      AND ing.is_active = TRUE
      AND ing.current_stock <= ing.reorder_level
  ) AS low_stock_ingredients
FROM public.businesses b
LEFT JOIN public.orders o ON o.business_id = b.id
WHERE public.is_business_member(b.id)
GROUP BY b.id, b.name, b.slug;

CREATE OR REPLACE VIEW public.business_best_selling_products
WITH (security_invoker = true) AS
SELECT
  oi.business_id,
  oi.product_id,
  oi.product_name_snapshot AS product_name,
  SUM(oi.quantity)::INTEGER AS units_sold,
  COALESCE(SUM(oi.unit_price * oi.quantity), 0)::NUMERIC(10, 2) AS product_revenue
FROM public.order_items oi
JOIN public.orders o ON o.id = oi.order_id
WHERE o.order_status = 'Completed'
  AND public.is_business_member(oi.business_id)
GROUP BY oi.business_id, oi.product_id, oi.product_name_snapshot;

REVOKE ALL ON public.business_sales_summary FROM PUBLIC, anon;
REVOKE ALL ON public.business_best_selling_products FROM PUBLIC, anon;
GRANT SELECT ON public.business_sales_summary TO authenticated;
GRANT SELECT ON public.business_best_selling_products TO authenticated;

-- ============================================================================
-- 3. DROP & RECREATE TABLE RLS POLICIES WITHOUT is_platform_admin()
-- ============================================================================

-- 3.1 PROFILES
DROP POLICY IF EXISTS "Users read own profile, co-members, order customers, or platform admin" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile, co-members, and order customers" ON public.profiles;
DROP POLICY IF EXISTS "Platform admins manage profiles" ON public.profiles;

CREATE POLICY "Users read own profile, co-members, and order customers"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    auth.uid() = id
    OR EXISTS (
      SELECT 1 FROM public.business_memberships bm
      WHERE bm.user_id = profiles.id
        AND bm.is_active = TRUE
        AND public.is_business_member(bm.business_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.customer_id = profiles.id AND public.is_business_member(o.business_id)
    )
  );

-- 3.2 BUSINESSES
ALTER TABLE public.businesses
  ALTER COLUMN business_status SET DEFAULT 'approved';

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

DROP POLICY IF EXISTS "Owners, business members, and platform admins read their businesses" ON public.businesses;
DROP POLICY IF EXISTS "Owners and business members read their businesses" ON public.businesses;

CREATE POLICY "Owners and business members read their businesses"
  ON public.businesses FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.is_business_member(id)
  );

DROP POLICY IF EXISTS "Business owners update own business details" ON public.businesses;

CREATE POLICY "Business owners update own business details"
  ON public.businesses FOR UPDATE
  TO authenticated
  USING (public.is_business_owner(id) AND public.is_business_open_for_management(id))
  WITH CHECK (public.is_business_owner(id) AND public.is_business_open_for_management(id));

-- 3.3 BUSINESS MEMBERSHIPS
DROP POLICY IF EXISTS "Members see own memberships and business rosters" ON public.business_memberships;

CREATE POLICY "Members see own memberships and business rosters"
  ON public.business_memberships FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_business_member(business_id)
  );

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

DROP POLICY IF EXISTS "Owners remove non-owner memberships" ON public.business_memberships;

CREATE POLICY "Owners remove non-owner memberships"
  ON public.business_memberships FOR DELETE
  TO authenticated
  USING (
    public.is_business_owner(business_id)
    AND public.is_business_open_for_management(business_id)
    AND member_role <> 'owner'
  );

-- 3.4 STAFF INVITATIONS
DROP POLICY IF EXISTS "Owners and managers view business invitations" ON public.staff_invitations;

CREATE POLICY "Owners and managers view business invitations"
  ON public.staff_invitations FOR SELECT
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id));

-- 3.5 CATEGORIES
DROP POLICY IF EXISTS "Business members and platform admins read all categories" ON public.categories;
DROP POLICY IF EXISTS "Business members read all categories" ON public.categories;

CREATE POLICY "Business members read all categories"
  ON public.categories FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 3.6 EVENTS
DROP POLICY IF EXISTS "Business members and platform admins read all events" ON public.events;
DROP POLICY IF EXISTS "Business members read all events" ON public.events;

CREATE POLICY "Business members read all events"
  ON public.events FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 3.7 PRODUCTS
DROP POLICY IF EXISTS "Business members and platform admins read all products" ON public.products;
DROP POLICY IF EXISTS "Business members read all products" ON public.products;

CREATE POLICY "Business members read all products"
  ON public.products FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 3.8 PRODUCT SIZES
DROP POLICY IF EXISTS "Business members and platform admins read all product sizes" ON public.product_sizes;
DROP POLICY IF EXISTS "Business members read all product sizes" ON public.product_sizes;

CREATE POLICY "Business members read all product sizes"
  ON public.product_sizes FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 3.9 ADD-ONS
DROP POLICY IF EXISTS "Business members and platform admins read all add-ons" ON public.add_ons;
DROP POLICY IF EXISTS "Business members read all add-ons" ON public.add_ons;

CREATE POLICY "Business members read all add-ons"
  ON public.add_ons FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 3.10 PRODUCT ADD-ONS
DROP POLICY IF EXISTS "Business members and platform admins read all product add-ons" ON public.product_add_ons;
DROP POLICY IF EXISTS "Business members read all product add-ons" ON public.product_add_ons;

CREATE POLICY "Business members read all product add-ons"
  ON public.product_add_ons FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 3.11 PROMOTIONS
DROP POLICY IF EXISTS "Business members and platform admins read all promotions" ON public.promotions;
DROP POLICY IF EXISTS "Business members read all promotions" ON public.promotions;

CREATE POLICY "Business members read all promotions"
  ON public.promotions FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 3.12 ORDERS
DROP POLICY IF EXISTS "Customers read own orders; business members read shop orders" ON public.orders;

CREATE POLICY "Customers read own orders; business members read shop orders"
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.is_business_member(business_id)
  );

-- 3.13 ORDER ITEMS
DROP POLICY IF EXISTS "Customers and business members read order items" ON public.order_items;

CREATE POLICY "Customers and business members read order items"
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    public.is_business_member(business_id)
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
  );

-- 3.14 ORDER ITEM ADD-ONS
DROP POLICY IF EXISTS "Customers and business members read order item addons" ON public.order_item_addons;

CREATE POLICY "Customers and business members read order item addons"
  ON public.order_item_addons FOR SELECT
  TO authenticated
  USING (
    public.is_business_member(business_id)
    OR EXISTS (
      SELECT 1 FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      WHERE oi.id = order_item_id AND o.customer_id = auth.uid()
    )
  );

-- 3.15 ORDER STATUS HISTORY
DROP POLICY IF EXISTS "Customers and business members read order status history" ON public.order_status_history;

CREATE POLICY "Customers and business members read order status history"
  ON public.order_status_history FOR SELECT
  TO authenticated
  USING (
    public.is_business_member(business_id)
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
  );

-- 3.16 PROMOTION REDEMPTIONS
DROP POLICY IF EXISTS "Customers read own redemptions; owners/managers read shop redemptions" ON public.promotion_redemptions;

CREATE POLICY "Customers read own redemptions; owners/managers read shop redemptions"
  ON public.promotion_redemptions FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.is_business_manager_or_owner(business_id)
  );

-- 3.17 PROFILE BORDERS
DROP POLICY IF EXISTS "Owners read permanently earned borders; members and admins read shop borders" ON public.profile_borders;
DROP POLICY IF EXISTS "Owners read permanently earned borders and shop members read shop borders" ON public.profile_borders;
DROP POLICY IF EXISTS "Owners manage their business borders; platform admins manage global borders" ON public.profile_borders;
DROP POLICY IF EXISTS "Owners and managers manage their business borders" ON public.profile_borders;

CREATE POLICY "Owners read permanently earned borders and shop members read shop borders"
  ON public.profile_borders FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_borders ub
      WHERE ub.border_id = profile_borders.id
        AND ub.user_id = auth.uid()
    )
    OR (business_id IS NOT NULL AND public.is_business_member(business_id))
  );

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

-- 3.18 EVENT REWARDS
DROP POLICY IF EXISTS "Business members and platform admins read all event rewards" ON public.event_rewards;
DROP POLICY IF EXISTS "Business members read all event rewards" ON public.event_rewards;

CREATE POLICY "Business members read all event rewards"
  ON public.event_rewards FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 3.19 USER BORDERS
DROP POLICY IF EXISTS "Users read own collected borders; platform admins audit" ON public.user_borders;
DROP POLICY IF EXISTS "Users read own collected borders" ON public.user_borders;

CREATE POLICY "Users read own collected borders"
  ON public.user_borders FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 3.20 BUSINESS OWNERSHIP TRANSFERS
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

-- ============================================================================
-- 4. UPDATE TRIGGERS & RPC FUNCTIONS (REMOVE platform_role & is_platform_admin)
-- ============================================================================

-- Guard profiles.account_type, id, and email against client tampering
CREATE OR REPLACE FUNCTION public.guard_profile_privilege_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF pg_catalog.current_setting('sonat.allow_profile_role_sync', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    IF NEW.account_type IS DISTINCT FROM OLD.account_type THEN
      RAISE EXCEPTION 'Unauthorized: account type cannot be modified through profile updates';
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Unauthorized: profile identity fields cannot be modified directly';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Guard businesses.business_status, moderation fields, closure immutability, and owner_id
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

-- Guard business_memberships against manager privilege escalation and ownership tampering
CREATE OR REPLACE FUNCTION public.guard_business_membership_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor UUID;
  v_actor_role TEXT;
BEGIN
  IF pg_catalog.current_setting('sonat.allow_owner_membership', true) = 'on'
     OR pg_catalog.current_setting('sonat.allow_invitation_accept', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  v_actor_role := public.get_business_member_role(OLD.business_id);

  IF TG_OP = 'DELETE' THEN
    IF OLD.member_role = 'owner' THEN
      RAISE EXCEPTION 'Unauthorized: business owner membership cannot be deleted';
    END IF;
    IF v_actor_role <> 'owner' THEN
      IF OLD.user_id = v_actor OR OLD.member_role IN ('owner', 'manager') THEN
        RAISE EXCEPTION 'Unauthorized: managers may only remove barista or staff memberships';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.invited_by IS DISTINCT FROM OLD.invited_by
     OR NEW.joined_at IS DISTINCT FROM OLD.joined_at THEN
    RAISE EXCEPTION 'Unauthorized: membership identity metadata is immutable';
  END IF;

  IF OLD.member_role = 'owner' OR NEW.member_role = 'owner' THEN
    RAISE EXCEPTION 'Unauthorized: business ownership cannot be granted or altered via membership updates';
  END IF;

  IF v_actor_role <> 'owner' THEN
    IF OLD.user_id = v_actor
       OR OLD.member_role IN ('owner', 'manager')
       OR NEW.member_role IN ('owner', 'manager') THEN
      RAISE EXCEPTION 'Unauthorized: managers cannot modify managers or elevate roles to manager/owner';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Guard staff_invitations updates so only pending -> revoked is allowed outside accept RPC
CREATE OR REPLACE FUNCTION public.guard_staff_invitation_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_role TEXT;
BEGIN
  IF pg_catalog.current_setting('sonat.allow_invitation_accept', true) = 'on'
     OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.invited_email IS DISTINCT FROM OLD.invited_email
     OR NEW.invited_role IS DISTINCT FROM OLD.invited_role
     OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
     OR NEW.invited_by IS DISTINCT FROM OLD.invited_by
     OR NEW.accepted_by IS DISTINCT FROM OLD.accepted_by
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at THEN
    RAISE EXCEPTION 'Unauthorized: invitation details cannot be altered after creation';
  END IF;

  IF OLD.status <> 'pending' OR NEW.status <> 'revoked' THEN
    RAISE EXCEPTION 'Unauthorized: only pending invitations can be revoked';
  END IF;

  v_actor_role := public.get_business_member_role(OLD.business_id);
  IF v_actor_role <> 'owner' AND OLD.invited_role = 'manager' THEN
    RAISE EXCEPTION 'Unauthorized: only business owners may revoke manager invitations';
  END IF;

  RETURN NEW;
END;
$$;

-- Guard direct stock manipulation and cross-business ingredient reassignment
CREATE OR REPLACE FUNCTION public.guard_ingredient_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NEW.business_id IS DISTINCT FROM OLD.business_id
     AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Unauthorized: ingredient cannot be moved across businesses';
  END IF;

  IF NEW.current_stock IS DISTINCT FROM OLD.current_stock
     AND auth.uid() IS NOT NULL
     AND pg_catalog.current_setting('sonat.allow_stock_mutation', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Direct updates to current_stock are prohibited; use record_inventory_transaction RPC';
  END IF;

  RETURN NEW;
END;
$$;

-- Auth signup trigger without platform_role column
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_full_name TEXT;
  v_avatar_url TEXT;
  v_account_type TEXT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
    'SonatCoffee User'
  );
  v_avatar_url := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar_url'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'picture'), '')
  );
  v_account_type := CASE
    WHEN (NEW.raw_user_meta_data->>'account_type') = 'business_owner' THEN 'business_owner'
    ELSE 'customer'
  END;

  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    avatar_url,
    account_type
  ) VALUES (
    NEW.id,
    LEFT(v_full_name, 100),
    NEW.email,
    v_avatar_url,
    v_account_type
  )
  ON CONFLICT (id) DO UPDATE
    SET email = COALESCE(EXCLUDED.email, public.profiles.email),
        avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url);

  RETURN NEW;
END;
$$;

-- Respond to ownership transfer without platform_role dependency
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

  -- Retire the outgoing owner's membership strictly in this transferred business
  UPDATE public.business_memberships
  SET member_role = 'staff',
      is_active = FALSE
  WHERE business_id = v_business.id
    AND user_id = v_transfer.from_owner_id;

  -- Ensure the receiving owner holds business_owner account capability
  UPDATE public.profiles
  SET account_type = 'business_owner'
  WHERE id = v_transfer.to_user_id
    AND account_type <> 'business_owner';

  -- Keep outgoing owner's account_type = 'business_owner' only if they still own another non-closed business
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

-- Owner-only non-destructive permanent closure without Platform Admin bypass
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

  -- Restrict staff/manager operations and remove active workspace entries for this closed shop
  UPDATE public.business_memberships
  SET is_active = FALSE
  WHERE business_id = p_business_id
    AND is_active = TRUE;

  -- Revert the business owner's account_type back to customer if they own no other non-closed businesses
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

-- ============================================================================
-- 5. SAFE HANDLING OF LEGACY BUSINESS STATUSES BEFORE DROPPING ADMIN ROLE
-- ============================================================================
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

-- ============================================================================
-- 6. DROP is_platform_admin() HELPER & profiles.platform_role COLUMN
-- (Now safe: all policies, views, and functions referencing them are updated)
-- ============================================================================
DROP FUNCTION IF EXISTS public.is_platform_admin();
DROP INDEX IF EXISTS public.idx_profiles_platform_role;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS platform_role;

-- Re-affirm least-privilege function execution grants
REVOKE ALL ON FUNCTION public.guard_profile_privilege_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_business_status_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_business_membership_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_staff_invitation_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_ingredient_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.respond_business_ownership_transfer(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_business_ownership_transfer(UUID, BOOLEAN) TO authenticated;
REVOKE ALL ON FUNCTION public.close_business(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_business(UUID, TEXT) TO authenticated;

COMMIT;
