-- ============================================================================
-- RIDECOFFEE — STARTER PROFILE BORDER & IDEMPOTENT REWARD ASSIGNMENT
-- ============================================================================
-- Reuses existing tables and constraints without adding tables or columns:
--   - public.profile_borders (nullable business_id = NULL for global starter border)
--   - public.user_borders    (permanent ownership, server-side granted only)
--   - public.profiles.equipped_border_id (FK to user_borders)
-- Safe to re-run (idempotent) and non-destructive to existing user collections.
-- ============================================================================

BEGIN;

-- 1. Collision guard + seed the original RideCoffee Starter Border (deterministic UUID)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.profile_borders pb
    WHERE pb.id = '10000000-0000-4000-8000-000000000001'
      AND pb.business_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION
      'Starter border UUID collision: border 10000000-0000-4000-8000-000000000001 is already owned by a business';
  END IF;
END $$;

INSERT INTO public.profile_borders (
  id,
  business_id,
  name,
  description,
  image_url,
  is_active,
  created_by
) VALUES (
  '10000000-0000-4000-8000-000000000001',
  NULL,
  'RideCoffee Starter Border',
  'Complimentary welcome border for every RideCoffee member — crafted in rich espresso brown, toasted caramel, creamy foam swirls, roasted coffee beans, and subtle gold leaf accents.',
  '/borders/ridecoffee-starter-border.svg',
  TRUE,
  NULL
)
ON CONFLICT (id) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      image_url = EXCLUDED.image_url,
      is_active = TRUE
  WHERE public.profile_borders.business_id IS NULL;

-- 2. Upgrade auth signup trigger function to auto-grant & auto-equip once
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
  v_starter_border_id CONSTANT UUID := '10000000-0000-4000-8000-000000000001';
  v_already_owned BOOLEAN := FALSE;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
    'RideCoffee User'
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

  -- Grant and auto-equip starter border once if active and not yet collected
  IF EXISTS (
    SELECT 1
    FROM public.profile_borders pb
    WHERE pb.id = v_starter_border_id
      AND pb.business_id IS NULL
      AND pb.is_active = TRUE
  ) THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.user_borders ub
      WHERE ub.user_id = NEW.id
        AND ub.border_id = v_starter_border_id
    ) INTO v_already_owned;

    IF NOT v_already_owned THEN
      INSERT INTO public.user_borders (user_id, border_id, event_reward_id)
      VALUES (NEW.id, v_starter_border_id, NULL)
      ON CONFLICT (user_id, border_id) DO NOTHING;

      UPDATE public.profiles
      SET equipped_border_id = v_starter_border_id
      WHERE id = NEW.id
        AND equipped_border_id IS NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 3. Idempotent RPC for authenticated existing-account fallback / safe retry
--    Only grants once per user and never overwrites an equipped or explicitly unequipped selection.
CREATE OR REPLACE FUNCTION public.ensure_starter_profile_border()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_starter_border_id CONSTANT UUID := '10000000-0000-4000-8000-000000000001';
  v_already_owned BOOLEAN := FALSE;
  v_equipped_before UUID;
  v_equipped_after UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profile_borders pb
    WHERE pb.id = v_starter_border_id
      AND pb.business_id IS NULL
      AND pb.is_active = TRUE
  ) THEN
    RETURN jsonb_build_object(
      'granted', FALSE,
      'already_owned', FALSE,
      'equipped', FALSE,
      'border_id', v_starter_border_id
    );
  END IF;

  SELECT equipped_border_id
  INTO v_equipped_before
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_borders ub
    WHERE ub.user_id = v_user_id
      AND ub.border_id = v_starter_border_id
  ) INTO v_already_owned;

  IF v_already_owned THEN
    RETURN jsonb_build_object(
      'granted', FALSE,
      'already_owned', TRUE,
      'equipped', FALSE,
      'border_id', v_starter_border_id,
      'equipped_border_id', v_equipped_before
    );
  END IF;

  INSERT INTO public.user_borders (user_id, border_id, event_reward_id)
  VALUES (v_user_id, v_starter_border_id, NULL)
  ON CONFLICT (user_id, border_id) DO NOTHING;

  IF v_equipped_before IS NULL THEN
    UPDATE public.profiles
    SET equipped_border_id = v_starter_border_id
    WHERE id = v_user_id
      AND equipped_border_id IS NULL;
    v_equipped_after := v_starter_border_id;
  ELSE
    v_equipped_after := v_equipped_before;
  END IF;

  RETURN jsonb_build_object(
    'granted', TRUE,
    'already_owned', FALSE,
    'equipped', (v_equipped_before IS NULL),
    'border_id', v_starter_border_id,
    'equipped_border_id', v_equipped_after
  );
END;
$$;

-- 4. One-time idempotent backfill for all existing accounts (preserving equipped borders)
DO $$
DECLARE
  v_starter_border_id CONSTANT UUID := '10000000-0000-4000-8000-000000000001';
  v_profile RECORD;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.profile_borders pb
    WHERE pb.id = v_starter_border_id
      AND pb.business_id IS NULL
      AND pb.is_active = TRUE
  ) THEN
    FOR v_profile IN
      SELECT p.id, p.equipped_border_id
      FROM public.profiles p
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.user_borders ub
        WHERE ub.user_id = p.id
          AND ub.border_id = v_starter_border_id
      )
    LOOP
      INSERT INTO public.user_borders (user_id, border_id, event_reward_id)
      VALUES (v_profile.id, v_starter_border_id, NULL)
      ON CONFLICT (user_id, border_id) DO NOTHING;

      IF v_profile.equipped_border_id IS NULL THEN
        UPDATE public.profiles
        SET equipped_border_id = v_starter_border_id
        WHERE id = v_profile.id
          AND equipped_border_id IS NULL;
      END IF;
    END LOOP;
  END IF;
END $$;

-- 5. Least-privilege function grants
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ensure_starter_profile_border() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_starter_profile_border() TO authenticated;

COMMIT;
