-- ============================================================================
-- SONATCOFFEE MULTI-BUSINESS PLATFORM — COMPLETE POSTGRESQL / SUPABASE SCHEMA
-- 23 Normalized Tables (3NF) | Strict Business Isolation | Composite FKs | RLS
-- NOTE: Starts with ZERO pre-registered or sample businesses by design.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- SHARED TIMESTAMP TRIGGER FUNCTION
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. PROFILES (1:1 with auth.users)
-- ============================================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(255) UNIQUE,
  phone_number VARCHAR(20),
  avatar_url TEXT,
  account_type VARCHAR(20) NOT NULL DEFAULT 'customer'
    CHECK (account_type IN ('customer', 'business_owner')),
  equipped_border_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 2. BUSINESSES (Independent Coffee Shop Tenants)
-- ============================================================================
CREATE TABLE public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) UNIQUE NOT NULL
    CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT,
  business_type VARCHAR(60) NOT NULL DEFAULT 'Specialty Coffee Shop',
  logo_url TEXT,
  address TEXT NOT NULL,
  contact_number VARCHAR(30) NOT NULL,
  email VARCHAR(255) NOT NULL,
  operating_hours VARCHAR(150) NOT NULL,
  business_status VARCHAR(20) NOT NULL DEFAULT 'approved'
    CONSTRAINT chk_businesses_status
    CHECK (business_status IN ('pending', 'approved', 'rejected', 'suspended', 'closed')),
  rejection_reason TEXT,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  reviewed_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  closure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. BUSINESS MEMBERSHIPS (M:N: profiles <-> businesses with workspace role)
-- ============================================================================
CREATE TABLE public.business_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE ON UPDATE CASCADE,
  member_role VARCHAR(20) NOT NULL
    CHECK (member_role IN ('owner', 'manager', 'barista', 'staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_business_memberships_biz_user UNIQUE (business_id, user_id)
);

-- Automatically grant active 'owner' membership and sync owner capability when a business is created
CREATE OR REPLACE FUNCTION public.handle_new_business_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  PERFORM pg_catalog.set_config('sonat.allow_owner_membership', 'on', true);
  PERFORM pg_catalog.set_config('sonat.allow_profile_role_sync', 'on', true);

  INSERT INTO public.business_memberships (
    business_id,
    user_id,
    member_role,
    is_active,
    invited_by
  ) VALUES (
    NEW.id,
    NEW.owner_id,
    'owner',
    TRUE,
    NEW.owner_id
  )
  ON CONFLICT (business_id, user_id) DO UPDATE
    SET member_role = 'owner', is_active = TRUE;

  UPDATE public.profiles
  SET account_type = 'business_owner'
  WHERE id = NEW.owner_id
    AND account_type <> 'business_owner';

  PERFORM pg_catalog.set_config('sonat.allow_profile_role_sync', 'off', true);
  PERFORM pg_catalog.set_config('sonat.allow_owner_membership', 'off', true);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_after_business_insert_membership
  AFTER INSERT ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_business_membership();

-- ============================================================================
-- 4. STAFF INVITATIONS (Token-Hashed One-Time Invites)
-- ============================================================================
CREATE TABLE public.staff_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  invited_email VARCHAR(255) NOT NULL,
  invited_role VARCHAR(20) NOT NULL
    CHECK (invited_role IN ('manager', 'barista', 'staff')),
  token_hash TEXT UNIQUE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE ON UPDATE CASCADE,
  accepted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ
);

-- ============================================================================
-- 5. CATEGORIES (Business-Scoped)
-- ============================================================================
CREATE TABLE public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name VARCHAR(80) NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_categories_business_name UNIQUE (business_id, name),
  CONSTRAINT uq_categories_id_business UNIQUE (id, business_id)
);

-- ============================================================================
-- 6. EVENTS (Business-Scoped)
-- ============================================================================
CREATE TABLE public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  title VARCHAR(120) NOT NULL,
  description TEXT,
  banner_url TEXT,
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  event_status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CHECK (event_status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_events_id_business UNIQUE (id, business_id),
  CONSTRAINT chk_events_date_range CHECK (end_date > start_date)
);

-- ============================================================================
-- 7. PRODUCTS (Business-Scoped with Cross-Business Composite FKs)
-- ============================================================================
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  category_id UUID NOT NULL,
  event_id UUID,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  image_url TEXT,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  requires_inventory BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_products_id_business UNIQUE (id, business_id),
  CONSTRAINT fk_products_category_same_business
    FOREIGN KEY (category_id, business_id)
    REFERENCES public.categories(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_products_event_same_business
    FOREIGN KEY (event_id, business_id)
    REFERENCES public.events(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Clear product.event_id cleanly before deleting an event
CREATE OR REPLACE FUNCTION public.clear_event_links_before_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  UPDATE public.products
  SET event_id = NULL
  WHERE event_id = OLD.id AND business_id = OLD.business_id;

  UPDATE public.promotions
  SET event_id = NULL
  WHERE event_id = OLD.id AND business_id = OLD.business_id;

  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_before_event_delete_clear_links
  BEFORE DELETE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.clear_event_links_before_delete();

-- ============================================================================
-- 8. PRODUCT SIZES
-- ============================================================================
CREATE TABLE public.product_sizes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  product_id UUID NOT NULL,
  size_name VARCHAR(30) NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_product_sizes_product_name UNIQUE (product_id, size_name),
  CONSTRAINT uq_product_sizes_id_product_biz UNIQUE (id, product_id, business_id),
  CONSTRAINT fk_product_sizes_same_business
    FOREIGN KEY (product_id, business_id)
    REFERENCES public.products(id, business_id)
    ON DELETE CASCADE ON UPDATE CASCADE
);

-- ============================================================================
-- 9. ADD-ONS (Business-Scoped)
-- ============================================================================
CREATE TABLE public.add_ons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name VARCHAR(80) NOT NULL,
  description TEXT,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_add_ons_business_name UNIQUE (business_id, name),
  CONSTRAINT uq_add_ons_id_business UNIQUE (id, business_id)
);

-- ============================================================================
-- 10. PRODUCT ADD-ONS (M:N Junction: products <-> add_ons within business)
-- ============================================================================
CREATE TABLE public.product_add_ons (
  business_id UUID NOT NULL,
  product_id UUID NOT NULL,
  add_on_id UUID NOT NULL,
  additional_price NUMERIC(10, 2) NOT NULL CHECK (additional_price >= 0),
  PRIMARY KEY (product_id, add_on_id),
  CONSTRAINT fk_pao_product_same_business
    FOREIGN KEY (product_id, business_id)
    REFERENCES public.products(id, business_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_pao_addon_same_business
    FOREIGN KEY (add_on_id, business_id)
    REFERENCES public.add_ons(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ============================================================================
-- 11. PROMOTIONS (Business-Scoped)
-- ============================================================================
CREATE TABLE public.promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  event_id UUID,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  discount_type VARCHAR(20) NOT NULL
    CHECK (discount_type IN ('percentage', 'fixed_amount')),
  discount_value NUMERIC(10, 2) NOT NULL CHECK (discount_value > 0),
  minimum_order_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (minimum_order_amount >= 0),
  maximum_discount NUMERIC(10, 2) CHECK (maximum_discount IS NULL OR maximum_discount >= 0),
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_promotions_id_business UNIQUE (id, business_id),
  CONSTRAINT chk_promotions_date_range CHECK (end_date > start_date),
  CONSTRAINT chk_promotions_percentage_cap CHECK (
    discount_type <> 'percentage' OR discount_value <= 100
  ),
  CONSTRAINT fk_promotions_event_same_business
    FOREIGN KEY (event_id, business_id)
    REFERENCES public.events(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ============================================================================
-- 12. ORDERS (One Order = One Business)
-- ============================================================================
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  promotion_id UUID,
  order_number VARCHAR(30) UNIQUE NOT NULL,
  order_status VARCHAR(30) NOT NULL DEFAULT 'Pending'
    CHECK (order_status IN (
      'Pending', 'Accepted', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'
    )),
  payment_method VARCHAR(30) NOT NULL DEFAULT 'cash_on_pickup'
    CHECK (payment_method IN ('cash_on_pickup')),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  subtotal NUMERIC(10, 2) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  customer_notes TEXT,
  inventory_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  inventory_deducted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_orders_id_business UNIQUE (id, business_id),
  CONSTRAINT fk_orders_promo_same_business
    FOREIGN KEY (promotion_id, business_id)
    REFERENCES public.promotions(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_orders_totals CHECK (
    discount_amount <= subtotal AND total_amount = subtotal - discount_amount
  ),
  CONSTRAINT chk_orders_inventory_deducted_pair CHECK (
    (inventory_deducted = FALSE AND inventory_deducted_at IS NULL)
    OR (inventory_deducted = TRUE AND inventory_deducted_at IS NOT NULL)
  )
);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 13. ORDER ITEMS (M:N Junction: orders <-> product_sizes within business)
-- ============================================================================
CREATE TABLE public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  order_id UUID NOT NULL,
  product_id UUID NOT NULL,
  product_size_id UUID NOT NULL,
  product_name_snapshot VARCHAR(120) NOT NULL,
  size_name_snapshot VARCHAR(30) NOT NULL,
  sugar_level VARCHAR(20) NOT NULL DEFAULT '100%'
    CHECK (sugar_level IN ('0%', '25%', '50%', '75%', '100%')),
  ice_level VARCHAR(20) NOT NULL DEFAULT 'Regular Ice'
    CHECK (ice_level IN ('Hot', 'No Ice', 'Less Ice', 'Regular Ice', 'Extra Ice')),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  CONSTRAINT uq_order_items_id_business UNIQUE (id, business_id),
  CONSTRAINT fk_order_items_order_same_business
    FOREIGN KEY (order_id, business_id)
    REFERENCES public.orders(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_order_items_size_product_same_business
    FOREIGN KEY (product_size_id, product_id, business_id)
    REFERENCES public.product_sizes(id, product_id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ============================================================================
-- 14. ORDER ITEM ADD-ONS
-- ============================================================================
CREATE TABLE public.order_item_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  order_item_id UUID NOT NULL,
  add_on_id UUID NOT NULL,
  add_on_name_snapshot VARCHAR(80) NOT NULL,
  additional_price NUMERIC(10, 2) NOT NULL CHECK (additional_price >= 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  CONSTRAINT uq_order_item_addons_item_addon UNIQUE (order_item_id, add_on_id),
  CONSTRAINT fk_oia_order_item_same_business
    FOREIGN KEY (order_item_id, business_id)
    REFERENCES public.order_items(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_oia_addon_same_business
    FOREIGN KEY (add_on_id, business_id)
    REFERENCES public.add_ons(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE OR REPLACE FUNCTION public.validate_order_item_addon()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.order_items oi
    JOIN public.product_add_ons pao
      ON pao.product_id = oi.product_id
     AND pao.business_id = oi.business_id
    WHERE oi.id = NEW.order_item_id
      AND oi.business_id = NEW.business_id
      AND pao.add_on_id = NEW.add_on_id
  ) THEN
    RAISE EXCEPTION 'Selected add-on (%) is not valid for this business product', NEW.add_on_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_order_item_addon
  BEFORE INSERT OR UPDATE ON public.order_item_addons
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_order_item_addon();

-- ============================================================================
-- 15. ORDER STATUS HISTORY
-- ============================================================================
CREATE TABLE public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  order_id UUID NOT NULL,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  old_status VARCHAR(30) CHECK (
    old_status IS NULL OR old_status IN (
      'Pending', 'Accepted', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'
    )
  ),
  new_status VARCHAR(30) NOT NULL CHECK (
    new_status IN (
      'Pending', 'Accepted', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'
    )
  ),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_osh_order_same_business
    FOREIGN KEY (order_id, business_id)
    REFERENCES public.orders(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ============================================================================
-- 16. INGREDIENTS (Business-Scoped)
-- ============================================================================
CREATE TABLE public.ingredients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name VARCHAR(100) NOT NULL,
  unit VARCHAR(20) NOT NULL,
  current_stock NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  reorder_level NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ingredients_business_name UNIQUE (business_id, name),
  CONSTRAINT uq_ingredients_id_business UNIQUE (id, business_id)
);

CREATE TRIGGER trg_ingredients_updated_at
  BEFORE UPDATE ON public.ingredients
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 17. PRODUCT INGREDIENTS (M:N Junction: products <-> ingredients within business)
-- ============================================================================
CREATE TABLE public.product_ingredients (
  business_id UUID NOT NULL,
  product_id UUID NOT NULL,
  ingredient_id UUID NOT NULL,
  quantity_required NUMERIC(10, 2) NOT NULL CHECK (quantity_required > 0),
  PRIMARY KEY (product_id, ingredient_id),
  CONSTRAINT fk_pi_product_same_business
    FOREIGN KEY (product_id, business_id)
    REFERENCES public.products(id, business_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_pi_ingredient_same_business
    FOREIGN KEY (ingredient_id, business_id)
    REFERENCES public.ingredients(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ============================================================================
-- 18. INVENTORY TRANSACTIONS (Business-Scoped Audit Ledger)
-- ============================================================================
CREATE TABLE public.inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  ingredient_id UUID NOT NULL,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  order_id UUID,
  transaction_type VARCHAR(20) NOT NULL
    CHECK (transaction_type IN ('stock_in', 'stock_out', 'adjustment')),
  quantity NUMERIC(10, 2) NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_it_ingredient_same_business
    FOREIGN KEY (ingredient_id, business_id)
    REFERENCES public.ingredients(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_it_order_same_business
    FOREIGN KEY (order_id, business_id)
    REFERENCES public.orders(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_inventory_tx_quantity CHECK (
    (transaction_type IN ('stock_in', 'stock_out') AND quantity > 0)
    OR (transaction_type = 'adjustment' AND quantity <> 0)
  )
);

-- ============================================================================
-- 19. PROMOTION REDEMPTIONS (Business-Scoped)
-- ============================================================================
CREATE TABLE public.promotion_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  promotion_id UUID NOT NULL,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  order_id UUID NOT NULL,
  discount_amount NUMERIC(10, 2) NOT NULL CHECK (discount_amount >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'released')),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ,
  CONSTRAINT uq_promotion_redemptions_promo_order UNIQUE (promotion_id, order_id),
  CONSTRAINT uq_promotion_redemptions_order UNIQUE (order_id),
  CONSTRAINT chk_pr_status_released CHECK (
    (status = 'active' AND released_at IS NULL)
    OR (status = 'released' AND released_at IS NOT NULL)
  ),
  CONSTRAINT fk_pr_promo_same_business
    FOREIGN KEY (promotion_id, business_id)
    REFERENCES public.promotions(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_pr_order_same_business
    FOREIGN KEY (order_id, business_id)
    REFERENCES public.orders(id, business_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE OR REPLACE FUNCTION public.validate_promotion_redemption()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_order RECORD;
BEGIN
  SELECT customer_id, promotion_id, business_id, order_status
  INTO v_order
  FROM public.orders
  WHERE id = NEW.order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order (%) not found for promotion redemption', NEW.order_id;
  END IF;

  IF v_order.customer_id <> NEW.customer_id
     OR v_order.business_id <> NEW.business_id
     OR v_order.promotion_id IS DISTINCT FROM NEW.promotion_id THEN
    RAISE EXCEPTION 'Promotion redemption must match order customer, business, and promotion';
  END IF;

  IF NEW.status = 'active' AND v_order.order_status = 'Cancelled' THEN
    RAISE EXCEPTION 'Cannot hold an active promotion redemption on a cancelled order';
  END IF;

  IF NEW.status = 'released' AND v_order.order_status <> 'Cancelled' THEN
    RAISE EXCEPTION 'Promotion redemption can only be released when its order is cancelled';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_promotion_redemption
  BEFORE INSERT OR UPDATE ON public.promotion_redemptions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_promotion_redemption();

-- ============================================================================
-- 20. PROFILE BORDERS (Global Platform Templates + Business-Owned Designs)
-- ============================================================================
CREATE TABLE public.profile_borders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES public.businesses(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  image_url TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL ON UPDATE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 21. EVENT REWARDS (M:N Junction: events <-> profile_borders within business)
-- ============================================================================
CREATE TABLE public.event_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  event_id UUID NOT NULL,
  profile_border_id UUID NOT NULL REFERENCES public.profile_borders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  required_completed_orders INTEGER NOT NULL CHECK (required_completed_orders >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_event_rewards_event_border UNIQUE (event_id, profile_border_id),
  CONSTRAINT fk_er_event_same_business
    FOREIGN KEY (event_id, business_id)
    REFERENCES public.events(id, business_id)
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE OR REPLACE FUNCTION public.validate_event_reward_border_scope()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_border_biz UUID;
BEGIN
  SELECT business_id INTO v_border_biz
  FROM public.profile_borders
  WHERE id = NEW.profile_border_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected profile border (%) does not exist', NEW.profile_border_id;
  END IF;

  IF v_border_biz IS NOT NULL AND v_border_biz <> NEW.business_id THEN
    RAISE EXCEPTION 'Event reward cannot use a private border belonging to another business';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_event_reward_border_scope
  BEFORE INSERT OR UPDATE ON public.event_rewards
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_event_reward_border_scope();

-- ============================================================================
-- 22. USER BORDERS (M:N Permanent Collectible Ownership)
-- ============================================================================
CREATE TABLE public.user_borders (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE ON UPDATE CASCADE,
  border_id UUID NOT NULL REFERENCES public.profile_borders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  event_reward_id UUID REFERENCES public.event_rewards(id) ON DELETE SET NULL ON UPDATE CASCADE,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, border_id)
);

-- ============================================================================
-- 23. BUSINESS OWNERSHIP TRANSFERS (Two-Step Confirmed Transfer & Audit Log)
-- ============================================================================
CREATE TABLE public.business_ownership_transfers (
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

-- Enforce that profiles.equipped_border_id MUST belong to the user in user_borders
ALTER TABLE public.profiles
  ADD CONSTRAINT fk_profiles_equipped_owned_border
  FOREIGN KEY (id, equipped_border_id)
  REFERENCES public.user_borders(user_id, border_id);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX idx_businesses_owner_id ON public.businesses(owner_id);
CREATE INDEX idx_businesses_status_active ON public.businesses(business_status, is_active);
CREATE INDEX idx_businesses_name ON public.businesses(name);
CREATE INDEX idx_memberships_user_id ON public.business_memberships(user_id);
CREATE INDEX idx_memberships_business_id ON public.business_memberships(business_id);
CREATE INDEX idx_invitations_business_id ON public.staff_invitations(business_id);
CREATE INDEX idx_invitations_email ON public.staff_invitations(LOWER(invited_email));
CREATE INDEX idx_categories_business_id ON public.categories(business_id);
CREATE INDEX idx_products_business_id ON public.products(business_id);
CREATE INDEX idx_products_category_id ON public.products(category_id);
CREATE INDEX idx_products_event_id ON public.products(event_id);
CREATE INDEX idx_product_sizes_product_id ON public.product_sizes(product_id);
CREATE INDEX idx_add_ons_business_id ON public.add_ons(business_id);
CREATE INDEX idx_orders_business_id ON public.orders(business_id);
CREATE INDEX idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX idx_orders_status ON public.orders(business_id, order_status);
CREATE INDEX idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX idx_order_item_addons_order_item_id ON public.order_item_addons(order_item_id);
CREATE INDEX idx_order_status_history_order_id ON public.order_status_history(order_id);
CREATE INDEX idx_ingredients_business_id ON public.ingredients(business_id);
CREATE INDEX idx_inventory_tx_business_id ON public.inventory_transactions(business_id);
CREATE INDEX idx_inventory_tx_ingredient_id ON public.inventory_transactions(ingredient_id);
CREATE INDEX idx_events_business_status ON public.events(business_id, event_status, start_date, end_date);
CREATE INDEX idx_promotions_business_active ON public.promotions(business_id, is_active, start_date, end_date);
CREATE INDEX idx_promotion_redemptions_promo_id ON public.promotion_redemptions(promotion_id);
CREATE INDEX idx_profile_borders_business_id ON public.profile_borders(business_id);
CREATE INDEX idx_event_rewards_event_id ON public.event_rewards(event_id);
CREATE INDEX idx_user_borders_user_id ON public.user_borders(user_id);
CREATE UNIQUE INDEX uq_business_ownership_transfers_one_pending
  ON public.business_ownership_transfers (business_id)
  WHERE status = 'pending';
CREATE INDEX idx_ownership_transfers_business
  ON public.business_ownership_transfers (business_id, requested_at DESC);
CREATE INDEX idx_ownership_transfers_to_user_pending
  ON public.business_ownership_transfers (to_user_id, status, expires_at DESC);

-- ============================================================================
-- SECURITY HELPER FUNCTIONS (NON-RECURSIVE RLS HELPERS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_business_member_role(p_business_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN NULL
    ELSE COALESCE(
      (
        SELECT bm.member_role
        FROM public.business_memberships bm
        WHERE bm.business_id = p_business_id
          AND bm.user_id = auth.uid()
          AND bm.is_active = TRUE
        LIMIT 1
      ),
      (
        SELECT 'owner'
        FROM public.businesses b
        WHERE b.id = p_business_id
          AND b.owner_id = auth.uid()
        LIMIT 1
      )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_business_member(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT public.get_business_member_role(p_business_id) IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.is_business_manager_or_owner(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT COALESCE(public.get_business_member_role(p_business_id) IN ('owner', 'manager'), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_business_owner(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT COALESCE(public.get_business_member_role(p_business_id) = 'owner', FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_business_publicly_visible(p_business_id UUID)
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
      AND b.business_status = 'approved'
      AND b.is_active = TRUE
  );
$$;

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

CREATE TRIGGER trg_guard_profile_privilege_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privilege_update();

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

CREATE TRIGGER trg_guard_business_status_update
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_business_status_update();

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

CREATE TRIGGER trg_guard_business_membership_mutation
  BEFORE UPDATE OR DELETE ON public.business_memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_business_membership_mutation();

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

CREATE TRIGGER trg_guard_staff_invitation_update
  BEFORE UPDATE ON public.staff_invitations
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_staff_invitation_update();

-- Guard direct stock manipulation and automatically log initial stock in ledger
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

CREATE TRIGGER trg_guard_ingredient_mutation
  BEFORE UPDATE ON public.ingredients
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_ingredient_mutation();

CREATE OR REPLACE FUNCTION public.log_initial_ingredient_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NEW.current_stock > 0 THEN
    INSERT INTO public.inventory_transactions (
      business_id,
      ingredient_id,
      performed_by,
      transaction_type,
      quantity,
      reason
    ) VALUES (
      NEW.business_id,
      NEW.id,
      auth.uid(),
      'stock_in',
      NEW.current_stock,
      'Initial stock upon ingredient creation'
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_log_initial_ingredient_stock
  AFTER INSERT ON public.ingredients
  FOR EACH ROW
  EXECUTE FUNCTION public.log_initial_ingredient_stock();

-- Guard profile_borders.business_id immutability (a business border can never become global)
CREATE OR REPLACE FUNCTION public.guard_profile_border_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NEW.business_id IS DISTINCT FROM OLD.business_id THEN
    RAISE EXCEPTION 'Unauthorized: profile border business_id scope is immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_profile_border_mutation
  BEFORE UPDATE ON public.profile_borders
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_border_mutation();

-- ============================================================================
-- A. AUTH TRIGGER: AUTO-CREATE PROFILE (CUSTOMER OR BUSINESS OWNER INTENT)
-- ============================================================================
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- B. BUSINESS-SCOPED & PLATFORM SQL VIEWS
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
-- C. SECURE TRANSACTIONAL SQL FUNCTIONS
-- ============================================================================

-- 1. Accept Staff Invitation Atomically (Hashed Token + Verified Email Check)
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

  -- Check for an existing membership and immediately store FOUND before any other SQL
  SELECT *
  INTO v_existing_membership
  FROM public.business_memberships
  WHERE business_id = v_inv.business_id
    AND user_id = v_user_id
  FOR UPDATE;

  v_has_existing_membership := FOUND;

  IF v_has_existing_membership AND v_existing_membership.is_active = TRUE THEN
    -- Active membership already exists: preserve existing role, mark invitation consumed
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

    -- Do not silently demote or alter a previous inactive role when roles conflict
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

-- 2. Atomic Inventory Deduction per Order (Internal only)
CREATE OR REPLACE FUNCTION public.deduct_inventory_for_order(
  p_order_id UUID,
  p_performed_by UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_req RECORD;
  v_ing public.ingredients%ROWTYPE;
  v_missing_product TEXT;
  v_deducted_count INTEGER := 0;
BEGIN
  IF p_performed_by IS NULL THEN
    RAISE EXCEPTION 'Performer user id is required for inventory deduction';
  END IF;

  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order (%) not found', p_order_id;
  END IF;

  IF v_order.inventory_deducted THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.id = v_order.business_id
      AND b.owner_id = p_performed_by
  ) AND NOT EXISTS (
    SELECT 1
    FROM public.business_memberships bm
    WHERE bm.business_id = v_order.business_id
      AND bm.user_id = p_performed_by
      AND bm.is_active = TRUE
      AND bm.member_role IN ('owner', 'manager', 'barista', 'staff')
  ) THEN
    RAISE EXCEPTION 'Unauthorized: inventory deduction performer must be an active member of this business';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.order_items oi WHERE oi.order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'Cannot move order to Preparing: order contains no items';
  END IF;

  -- Every item flagged requires_inventory = TRUE MUST have a complete, active ingredient recipe
  SELECT p.name
  INTO v_missing_product
  FROM public.order_items oi
  JOIN public.products p
    ON p.id = oi.product_id
   AND p.business_id = oi.business_id
  WHERE oi.order_id = p_order_id
    AND p.requires_inventory = TRUE
    AND (
      NOT EXISTS (
        SELECT 1
        FROM public.product_ingredients pi
        WHERE pi.product_id = oi.product_id
          AND pi.business_id = oi.business_id
      )
      OR EXISTS (
        SELECT 1
        FROM public.product_ingredients pi
        LEFT JOIN public.ingredients ing
          ON ing.id = pi.ingredient_id
         AND ing.business_id = pi.business_id
        WHERE pi.product_id = oi.product_id
          AND pi.business_id = oi.business_id
          AND (pi.quantity_required <= 0 OR ing.id IS NULL OR ing.is_active = FALSE)
      )
    )
  LIMIT 1;

  IF v_missing_product IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot move order to Preparing: product "%" requires a complete active ingredient recipe before preparation',
      v_missing_product;
  END IF;

  -- Aggregate first in deterministic order across tracked products, then lock each ingredient row individually
  FOR v_req IN
    SELECT
      pi.ingredient_id,
      ROUND(SUM(oi.quantity * pi.quantity_required), 2) AS total_required
    FROM public.order_items oi
    JOIN public.products p
      ON p.id = oi.product_id
     AND p.business_id = oi.business_id
    JOIN public.product_ingredients pi
      ON pi.product_id = oi.product_id
     AND pi.business_id = oi.business_id
    JOIN public.ingredients ing_ref
      ON ing_ref.id = pi.ingredient_id
     AND ing_ref.business_id = oi.business_id
    WHERE oi.order_id = p_order_id
      AND p.requires_inventory = TRUE
      AND ing_ref.is_active = TRUE
    GROUP BY pi.ingredient_id
    ORDER BY pi.ingredient_id
  LOOP
    SELECT *
    INTO v_ing
    FROM public.ingredients
    WHERE id = v_req.ingredient_id
      AND business_id = v_order.business_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Recipe ingredient (%) missing in business inventory', v_req.ingredient_id;
    END IF;

    IF v_ing.current_stock < v_req.total_required THEN
      RAISE EXCEPTION 'Insufficient stock for % (available: % %, required: % %)',
        v_ing.name, v_ing.current_stock, v_ing.unit, v_req.total_required, v_ing.unit;
    END IF;

    PERFORM pg_catalog.set_config('sonat.allow_stock_mutation', 'on', true);

    UPDATE public.ingredients
    SET current_stock = current_stock - v_req.total_required
    WHERE id = v_req.ingredient_id
      AND business_id = v_order.business_id;

    PERFORM pg_catalog.set_config('sonat.allow_stock_mutation', 'off', true);

    INSERT INTO public.inventory_transactions (
      business_id,
      ingredient_id,
      performed_by,
      order_id,
      transaction_type,
      quantity,
      reason
    ) VALUES (
      v_order.business_id,
      v_req.ingredient_id,
      p_performed_by,
      p_order_id,
      'stock_out',
      v_req.total_required,
      'Order preparation deduction'
    );

    v_deducted_count := v_deducted_count + 1;
  END LOOP;

  -- Only mark inventory_deducted = TRUE when valid linked recipe ingredients were actually deducted
  IF v_deducted_count > 0 THEN
    UPDATE public.orders
    SET inventory_deducted = TRUE,
        inventory_deducted_at = NOW()
    WHERE id = p_order_id;
  END IF;
END;
$$;

-- 3. Award Qualifying Event Profile Borders Permanently (Internal only)
CREATE OR REPLACE FUNCTION public.evaluate_customer_event_rewards(
  p_customer_id UUID,
  p_business_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_reward RECORD;
  v_completed_count INTEGER;
  v_unlocked_count INTEGER := 0;
BEGIN
  FOR v_reward IN
    SELECT
      er.id AS event_reward_id,
      er.profile_border_id,
      er.required_completed_orders,
      e.start_date,
      e.end_date
    FROM public.event_rewards er
    JOIN public.events e ON e.id = er.event_id AND e.business_id = er.business_id
    JOIN public.profile_borders pb ON pb.id = er.profile_border_id
    WHERE er.business_id = p_business_id
      AND e.event_status = 'published'
      AND pb.is_active = TRUE
      AND (pb.business_id IS NULL OR pb.business_id = p_business_id)
      AND NOW() BETWEEN e.start_date AND e.end_date
  LOOP
    SELECT COUNT(*)::INTEGER
    INTO v_completed_count
    FROM public.orders o
    WHERE o.customer_id = p_customer_id
      AND o.business_id = p_business_id
      AND o.order_status = 'Completed'
      AND o.created_at BETWEEN v_reward.start_date AND v_reward.end_date;

    IF v_completed_count >= v_reward.required_completed_orders THEN
      INSERT INTO public.user_borders (user_id, border_id, event_reward_id)
      VALUES (p_customer_id, v_reward.profile_border_id, v_reward.event_reward_id)
      ON CONFLICT (user_id, border_id) DO NOTHING;

      IF FOUND THEN
        v_unlocked_count := v_unlocked_count + 1;
      END IF;
    END IF;
  END LOOP;

  RETURN v_unlocked_count;
END;
$$;

-- 4. Business-Scoped Order Status Transition RPC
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

  -- Release promotion redemption slot if the order is cancelled prior to completion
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

-- 5. Single-Business Customer Order Checkout RPC (Server-Verified Prices & Promos)
CREATE OR REPLACE FUNCTION public.place_customer_order(
  p_business_id UUID,
  p_items JSONB,
  p_promotion_id UUID DEFAULT NULL,
  p_customer_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_customer_id UUID;
  v_business public.businesses%ROWTYPE;
  v_order_id UUID;
  v_order_number TEXT;
  v_item JSONB;
  v_addon JSONB;
  v_product public.products%ROWTYPE;
  v_size public.product_sizes%ROWTYPE;
  v_addon_row RECORD;
  v_item_qty INTEGER;
  v_addon_qty INTEGER;
  v_order_item_id UUID;
  v_subtotal NUMERIC(10, 2) := 0;
  v_discount NUMERIC(10, 2) := 0;
  v_total NUMERIC(10, 2) := 0;
  v_promo public.promotions%ROWTYPE;
  v_event public.events%ROWTYPE;
  v_redemption_count INTEGER := 0;
BEGIN
  v_customer_id := auth.uid();
  IF v_customer_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO v_business
  FROM public.businesses
  WHERE id = p_business_id
    AND business_status = 'approved'
    AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This coffee business is not currently accepting orders';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  v_order_number := 'SC-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' ||
    UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 6));

  INSERT INTO public.orders (
    business_id,
    customer_id,
    promotion_id,
    order_number,
    order_status,
    payment_method,
    payment_status,
    subtotal,
    discount_amount,
    total_amount,
    customer_notes
  ) VALUES (
    p_business_id,
    v_customer_id,
    NULL,
    v_order_number,
    'Pending',
    'cash_on_pickup',
    'unpaid',
    0,
    0,
    0,
    NULLIF(LEFT(TRIM(COALESCE(p_customer_notes, '')), 500), '')
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'Each order item must be a JSON object';
    END IF;

    IF COALESCE(NULLIF(TRIM(v_item->>'product_id'), ''), '') = ''
       OR COALESCE(NULLIF(TRIM(v_item->>'product_size_id'), ''), '') = '' THEN
      RAISE EXCEPTION 'Each order item must include product_id and product_size_id';
    END IF;

    IF NOT (v_item ? 'quantity')
       OR jsonb_typeof(v_item->'quantity') <> 'number'
       OR (v_item->>'quantity') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'Item quantity must be a whole integer';
    END IF;

    v_item_qty := (v_item->>'quantity')::INTEGER;
    IF v_item_qty <= 0 OR v_item_qty > 100 THEN
      RAISE EXCEPTION 'Item quantity must be between 1 and 100';
    END IF;

    -- Strictly enforce item belongs to p_business_id and has an active category
    SELECT p.*
    INTO v_product
    FROM public.products p
    JOIN public.categories c
      ON c.id = p.category_id
     AND c.business_id = p.business_id
    WHERE p.id = (v_item->>'product_id')::UUID
      AND p.business_id = p_business_id
      AND p.is_available = TRUE
      AND c.is_active = TRUE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected product is unavailable or does not belong to %', v_business.name;
    END IF;

    SELECT *
    INTO v_size
    FROM public.product_sizes
    WHERE id = (v_item->>'product_size_id')::UUID
      AND product_id = v_product.id
      AND business_id = p_business_id
      AND is_available = TRUE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected size is unavailable for %', v_product.name;
    END IF;

    INSERT INTO public.order_items (
      business_id,
      order_id,
      product_id,
      product_size_id,
      product_name_snapshot,
      size_name_snapshot,
      sugar_level,
      ice_level,
      unit_price,
      quantity
    ) VALUES (
      p_business_id,
      v_order_id,
      v_product.id,
      v_size.id,
      v_product.name,
      v_size.size_name,
      COALESCE(NULLIF(v_item->>'sugar_level', ''), '100%'),
      COALESCE(NULLIF(v_item->>'ice_level', ''), 'Regular Ice'),
      v_size.price,
      v_item_qty
    )
    RETURNING id INTO v_order_item_id;

    v_subtotal := v_subtotal + (v_size.price * v_item_qty);

    IF v_item ? 'addons' THEN
      IF jsonb_typeof(v_item->'addons') <> 'array' THEN
        RAISE EXCEPTION 'Order item addons must be a JSON array';
      END IF;

      FOR v_addon IN SELECT * FROM jsonb_array_elements(v_item->'addons')
      LOOP
        IF jsonb_typeof(v_addon) <> 'object' THEN
          RAISE EXCEPTION 'Each order item addon entry must be a JSON object';
        END IF;

        IF COALESCE(NULLIF(TRIM(v_addon->>'add_on_id'), ''), '') = '' THEN
          RAISE EXCEPTION 'Each addon entry must specify add_on_id';
        END IF;

        IF NOT (v_addon ? 'quantity') THEN
          v_addon_qty := 1;
        ELSIF jsonb_typeof(v_addon->'quantity') <> 'number'
           OR (v_addon->>'quantity') !~ '^[0-9]+$' THEN
          RAISE EXCEPTION 'Add-on quantity must be a whole integer';
        ELSE
          v_addon_qty := (v_addon->>'quantity')::INTEGER;
        END IF;

        IF v_addon_qty <= 0 OR v_addon_qty > 20 THEN
          RAISE EXCEPTION 'Add-on quantity must be between 1 and 20';
        END IF;

        SELECT pao.additional_price, ao.id AS add_on_id, ao.name AS add_on_name
        INTO v_addon_row
        FROM public.product_add_ons pao
        JOIN public.add_ons ao
          ON ao.id = pao.add_on_id
         AND ao.business_id = p_business_id
        WHERE pao.product_id = v_product.id
          AND pao.business_id = p_business_id
          AND pao.add_on_id = (v_addon->>'add_on_id')::UUID
          AND ao.is_available = TRUE;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Invalid or unavailable add-on for %', v_product.name;
        END IF;

        INSERT INTO public.order_item_addons (
          business_id,
          order_item_id,
          add_on_id,
          add_on_name_snapshot,
          additional_price,
          quantity
        ) VALUES (
          p_business_id,
          v_order_item_id,
          v_addon_row.add_on_id,
          v_addon_row.add_on_name,
          v_addon_row.additional_price,
          v_addon_qty
        );

        v_subtotal := v_subtotal + (v_addon_row.additional_price * v_addon_qty * v_item_qty);
      END LOOP;
    END IF;
  END LOOP;

  -- Validate business-scoped promotion if provided
  IF p_promotion_id IS NOT NULL THEN
    SELECT *
    INTO v_promo
    FROM public.promotions
    WHERE id = p_promotion_id
      AND business_id = p_business_id
      AND is_active = TRUE
      AND NOW() BETWEEN start_date AND end_date
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Promotion is invalid, expired, or belongs to another business';
    END IF;

    IF v_promo.event_id IS NOT NULL THEN
      SELECT *
      INTO v_event
      FROM public.events
      WHERE id = v_promo.event_id
        AND business_id = p_business_id
        AND event_status = 'published'
        AND NOW() BETWEEN start_date AND end_date;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'The event associated with this promotion is not active';
      END IF;
    END IF;

    IF v_promo.usage_limit IS NOT NULL THEN
      SELECT COUNT(*)::INTEGER
      INTO v_redemption_count
      FROM public.promotion_redemptions pr
      JOIN public.orders o
        ON o.id = pr.order_id
       AND o.business_id = pr.business_id
      WHERE pr.promotion_id = v_promo.id
        AND pr.business_id = p_business_id
        AND pr.status = 'active'
        AND o.order_status <> 'Cancelled';

      IF v_redemption_count >= v_promo.usage_limit THEN
        RAISE EXCEPTION 'This promotion has reached its redemption limit';
      END IF;
    END IF;

    IF v_subtotal < v_promo.minimum_order_amount THEN
      RAISE EXCEPTION 'Minimum order amount of % is required for promotion %',
        v_promo.minimum_order_amount, v_promo.name;
    END IF;

    IF v_promo.discount_type = 'percentage' THEN
      v_discount := ROUND((v_subtotal * v_promo.discount_value) / 100.0, 2);
      IF v_promo.maximum_discount IS NOT NULL AND v_discount > v_promo.maximum_discount THEN
        v_discount := v_promo.maximum_discount;
      END IF;
    ELSE
      v_discount := v_promo.discount_value;
    END IF;

    IF v_discount > v_subtotal THEN
      v_discount := v_subtotal;
    END IF;

    UPDATE public.orders
    SET promotion_id = v_promo.id
    WHERE id = v_order_id;
  END IF;

  v_total := v_subtotal - v_discount;

  UPDATE public.orders
  SET subtotal = v_subtotal,
      discount_amount = v_discount,
      total_amount = v_total
  WHERE id = v_order_id;

  IF p_promotion_id IS NOT NULL THEN
    INSERT INTO public.promotion_redemptions (
      business_id,
      promotion_id,
      customer_id,
      order_id,
      discount_amount,
      status,
      released_at
    ) VALUES (
      p_business_id,
      p_promotion_id,
      v_customer_id,
      v_order_id,
      v_discount,
      'active',
      NULL
    );
  END IF;

  INSERT INTO public.order_status_history (
    business_id,
    order_id,
    changed_by,
    old_status,
    new_status,
    notes
  ) VALUES (
    p_business_id,
    v_order_id,
    v_customer_id,
    NULL,
    'Pending',
    'Order placed via SonatCoffee pickup checkout'
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'business_id', p_business_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'discount_amount', v_discount,
    'total_amount', v_total
  );
END;
$$;

-- 6. Business-Scoped Atomic Inventory Stock-In / Adjustment RPC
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

-- 7. Request Business Ownership Transfer (Current Owner -> Eligible Active Member)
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

  -- Mark any expired pending transfers first so stale requests do not block a fresh transfer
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

-- 8. Respond to Ownership Transfer (Receiving Member Accepts or Declines Atomically)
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

-- 9. Cancel Pending Ownership Transfer (Current Owner Only)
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

-- 10. Permanently Close Business Without Deleting Records or Personal Accounts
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
-- ENABLE ROW LEVEL SECURITY (RLS) ON ALL 23 APPLICATION TABLES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.add_ons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_add_ons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_item_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotion_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_borders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_borders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_ownership_transfers ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS POLICIES (STRICT TENANT & ROLE ISOLATION)
-- ============================================================================

-- 1. PROFILES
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

CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 2. BUSINESSES
CREATE POLICY "Public reads approved active businesses"
  ON public.businesses FOR SELECT
  TO anon, authenticated
  USING (business_status = 'approved' AND is_active = TRUE);

CREATE POLICY "Owners and business members read their businesses"
  ON public.businesses FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.is_business_member(id)
  );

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

CREATE POLICY "Business owners update own business details"
  ON public.businesses FOR UPDATE
  TO authenticated
  USING (public.is_business_owner(id) AND public.is_business_open_for_management(id))
  WITH CHECK (public.is_business_owner(id) AND public.is_business_open_for_management(id));

-- 3. BUSINESS MEMBERSHIPS (INSERT only via business creation trigger or accept_staff_invitation RPC)
CREATE POLICY "Members see own memberships and business rosters"
  ON public.business_memberships FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_business_member(business_id)
  );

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

CREATE POLICY "Owners remove non-owner memberships"
  ON public.business_memberships FOR DELETE
  TO authenticated
  USING (
    public.is_business_owner(business_id)
    AND public.is_business_open_for_management(business_id)
    AND member_role <> 'owner'
  );

CREATE POLICY "Managers remove barista and staff memberships"
  ON public.business_memberships FOR DELETE
  TO authenticated
  USING (
    public.get_business_member_role(business_id) = 'manager'
    AND member_role IN ('barista', 'staff')
    AND user_id <> auth.uid()
    AND public.is_business_open_for_management(business_id)
  );

-- 4. STAFF INVITATIONS
CREATE POLICY "Owners and managers view business invitations"
  ON public.staff_invitations FOR SELECT
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id));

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

-- 5. CATEGORIES
CREATE POLICY "Public reads active categories of approved businesses"
  ON public.categories FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE AND public.is_business_publicly_visible(business_id));

CREATE POLICY "Business members read all categories"
  ON public.categories FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage categories"
  ON public.categories FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 6. EVENTS
CREATE POLICY "Public reads published events of approved businesses"
  ON public.events FOR SELECT
  TO anon, authenticated
  USING (event_status = 'published' AND public.is_business_publicly_visible(business_id));

CREATE POLICY "Business members read all events"
  ON public.events FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage events"
  ON public.events FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 7. PRODUCTS
CREATE POLICY "Public reads products of approved businesses"
  ON public.products FOR SELECT
  TO anon, authenticated
  USING (public.is_business_publicly_visible(business_id));

CREATE POLICY "Business members read all products"
  ON public.products FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage products"
  ON public.products FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 8. PRODUCT SIZES
CREATE POLICY "Public reads sizes of approved businesses"
  ON public.product_sizes FOR SELECT
  TO anon, authenticated
  USING (public.is_business_publicly_visible(business_id));

CREATE POLICY "Business members read all product sizes"
  ON public.product_sizes FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage product sizes"
  ON public.product_sizes FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 9. ADD-ONS
CREATE POLICY "Public reads active add-ons of approved businesses"
  ON public.add_ons FOR SELECT
  TO anon, authenticated
  USING (is_available = TRUE AND public.is_business_publicly_visible(business_id));

CREATE POLICY "Business members read all add-ons"
  ON public.add_ons FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage add-ons"
  ON public.add_ons FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 10. PRODUCT ADD-ONS
CREATE POLICY "Public reads product add-ons of approved businesses"
  ON public.product_add_ons FOR SELECT
  TO anon, authenticated
  USING (public.is_business_publicly_visible(business_id));

CREATE POLICY "Business members read all product add-ons"
  ON public.product_add_ons FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage product add-ons"
  ON public.product_add_ons FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 11. PROMOTIONS
CREATE POLICY "Public reads active promotions of approved businesses"
  ON public.promotions FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE AND public.is_business_publicly_visible(business_id));

CREATE POLICY "Business members read all promotions"
  ON public.promotions FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage promotions"
  ON public.promotions FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 12. ORDERS (Mutations strictly restricted to place_customer_order & transition_order_status RPCs)
CREATE POLICY "Customers read own orders; business members read shop orders"
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.is_business_member(business_id)
  );

-- 13. ORDER ITEMS (Inserts strictly restricted to place_customer_order RPC)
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

-- 14. ORDER ITEM ADD-ONS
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

-- 15. ORDER STATUS HISTORY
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

-- 16. INGREDIENTS (Strictly scoped to active business members)
CREATE POLICY "Business members read business ingredients"
  ON public.ingredients FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage business ingredients"
  ON public.ingredients FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 17. PRODUCT INGREDIENTS
CREATE POLICY "Business members read product recipes"
  ON public.product_ingredients FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage product recipes"
  ON public.product_ingredients FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 18. INVENTORY TRANSACTIONS
CREATE POLICY "Business members read business inventory ledger"
  ON public.inventory_transactions FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

-- 19. PROMOTION REDEMPTIONS
CREATE POLICY "Customers read own redemptions; owners/managers read shop redemptions"
  ON public.promotion_redemptions FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.is_business_manager_or_owner(business_id)
  );

-- 20. PROFILE BORDERS
CREATE POLICY "Public reads active visible borders"
  ON public.profile_borders FOR SELECT
  TO anon, authenticated
  USING (
    is_active = TRUE
    AND (
      business_id IS NULL
      OR public.is_business_publicly_visible(business_id)
    )
  );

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

-- 21. EVENT REWARDS
CREATE POLICY "Public reads event rewards of published approved businesses"
  ON public.event_rewards FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id
        AND e.event_status = 'published'
        AND public.is_business_publicly_visible(e.business_id)
    )
  );

CREATE POLICY "Business members read all event rewards"
  ON public.event_rewards FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and managers manage business event rewards"
  ON public.event_rewards FOR ALL
  TO authenticated
  USING (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id))
  WITH CHECK (public.is_business_manager_or_owner(business_id) AND public.is_business_open_for_management(business_id));

-- 22. USER BORDERS (Permanent Collectible Ownership)
CREATE POLICY "Users read own collected borders"
  ON public.user_borders FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 23. BUSINESS OWNERSHIP TRANSFERS (Mutations strictly via lifecycle RPCs)
CREATE POLICY "Owners and designated recipients read ownership transfers"
  ON public.business_ownership_transfers FOR SELECT
  TO authenticated
  USING (
    from_owner_id = auth.uid()
    OR to_user_id = auth.uid()
    OR public.is_business_owner(business_id)
  );

-- ============================================================================
-- SONATCOFFEE LEAST-PRIVILEGE POSTGRESQL GRANTS PATCH (CORRECTED)
-- Preserves service_role & platform schema usage, all RLS policies, triggers,
-- SECURITY DEFINER behavior, and RPC permissions.
-- ============================================================================

BEGIN;

-- 1. Schema privileges: block CREATE on public; preserve USAGE for platform roles
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 2. Reset explicit privileges on the 23 tables and 2 views before re-granting
REVOKE ALL ON TABLE
  public.profiles,
  public.businesses,
  public.business_memberships,
  public.staff_invitations,
  public.categories,
  public.events,
  public.products,
  public.product_sizes,
  public.add_ons,
  public.product_add_ons,
  public.promotions,
  public.orders,
  public.order_items,
  public.order_item_addons,
  public.order_status_history,
  public.ingredients,
  public.product_ingredients,
  public.inventory_transactions,
  public.promotion_redemptions,
  public.profile_borders,
  public.event_rewards,
  public.user_borders,
  public.business_ownership_transfers
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON
  public.business_sales_summary,
  public.business_best_selling_products
FROM PUBLIC, anon, authenticated;

-- 3. ANON: strictly SELECT on the 10 public catalog/storefront tables (filtered by RLS)
GRANT SELECT ON TABLE
  public.businesses,
  public.categories,
  public.events,
  public.products,
  public.product_sizes,
  public.add_ons,
  public.product_add_ons,
  public.promotions,
  public.profile_borders,
  public.event_rewards
TO anon;

-- 4. AUTHENTICATED: strictly scoped per table to match RLS and app queries
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.businesses TO authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.business_memberships TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.staff_invitations TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.categories,
  public.events,
  public.products,
  public.product_sizes,
  public.add_ons,
  public.promotions,
  public.ingredients,
  public.profile_borders
TO authenticated;

GRANT SELECT, INSERT, DELETE ON TABLE
  public.product_add_ons,
  public.product_ingredients,
  public.event_rewards
TO authenticated;

-- Mutated strictly via SECURITY DEFINER RPCs and triggers
GRANT SELECT ON TABLE
  public.orders,
  public.order_items,
  public.order_item_addons,
  public.order_status_history,
  public.inventory_transactions,
  public.promotion_redemptions,
  public.user_borders,
  public.business_ownership_transfers
TO authenticated;

-- 5. REPORTING VIEWS (security_invoker = true; filtered by caller RLS + view filters)
GRANT SELECT ON
  public.business_sales_summary,
  public.business_best_selling_products
TO authenticated;

-- 6. RPC & HELPER FUNCTION PERMISSIONS (unchanged from schema.sql)
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_business_membership() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clear_event_links_before_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_order_item_addon() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_promotion_redemption() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_event_reward_border_scope() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_privilege_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_business_status_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_business_membership_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_staff_invitation_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_ingredient_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_initial_ingredient_stock() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_border_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.deduct_inventory_for_order(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.evaluate_customer_event_rewards(UUID, UUID) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.is_business_publicly_visible(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_business_publicly_visible(UUID) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.is_business_open_for_management(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_business_open_for_management(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_business_member_role(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_business_member(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_business_manager_or_owner(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_business_owner(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_member_role(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_business_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_business_manager_or_owner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_business_owner(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.accept_staff_invitation(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_order_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.place_customer_order(UUID, JSONB, UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_inventory_transaction(UUID, UUID, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_business_ownership_transfer(UUID, UUID, TEXT, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_business_ownership_transfer(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_business_ownership_transfer(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.close_business(UUID, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.accept_staff_invitation(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_order_status(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.place_customer_order(UUID, JSONB, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_inventory_transaction(UUID, UUID, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_business_ownership_transfer(UUID, UUID, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_business_ownership_transfer(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_business_ownership_transfer(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_business(UUID, TEXT) TO authenticated;

COMMIT;
