-- ============================================================================
-- SONATCOFFEE MULTI-BUSINESS PLATFORM — SUPABASE STORAGE POLICIES
-- Bucket Separation:
--   1. sonatcoffee-media (PUBLIC display assets):
--      - avatars/<uid>/*            (User profile pictures)
--      - onboarding-logos/<uid>/*   (Public shop logos uploaded during registration)
--      - businesses/<business_id>/* (Shop logos, product photos, event banners, shop borders)
--   2. sonatcoffee-private (PRIVATE verification/compliance assets):
--      - onboarding-docs/<uid>/*    (Private owner verification/permit documents)
-- ============================================================================

-- 1. PUBLIC DISPLAY MEDIA BUCKET
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'sonatcoffee-media',
  'sonatcoffee-media',
  TRUE,
  5242880, -- 5 MB max
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. PRIVATE VERIFICATION BUCKET
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'sonatcoffee-private',
  'sonatcoffee-private',
  FALSE,
  5242880, -- 5 MB max
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Clean up old policy definitions safely on re-run
DROP POLICY IF EXISTS "Public read access for sonatcoffee media" ON storage.objects;
DROP POLICY IF EXISTS "Users upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users upload own avatar or onboarding logo" ON storage.objects;
DROP POLICY IF EXISTS "Users manage own avatar or onboarding media" ON storage.objects;
DROP POLICY IF EXISTS "Users manage own public display media" ON storage.objects;
DROP POLICY IF EXISTS "Admins manage all sonatcoffee media" ON storage.objects;
DROP POLICY IF EXISTS "Business managers upload scoped business media" ON storage.objects;
DROP POLICY IF EXISTS "Business managers manage scoped business media" ON storage.objects;
DROP POLICY IF EXISTS "Users manage own private onboarding files" ON storage.objects;
DROP POLICY IF EXISTS "Platform admins read private onboarding files" ON storage.objects;

-- PUBLIC BUCKET POLICIES (sonatcoffee-media)
CREATE POLICY "Public read access for sonatcoffee media"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'sonatcoffee-media');

-- Authenticated users can upload/overwrite/delete ONLY their own public avatars and public onboarding logos
CREATE POLICY "Users manage own public display media"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'sonatcoffee-media'
    AND array_length(storage.foldername(name), 1) >= 2
    AND (storage.foldername(name))[1] IN ('avatars', 'onboarding-logos')
    AND (storage.foldername(name))[2] = auth.uid()::TEXT
  )
  WITH CHECK (
    bucket_id = 'sonatcoffee-media'
    AND array_length(storage.foldername(name), 1) >= 2
    AND (storage.foldername(name))[1] IN ('avatars', 'onboarding-logos')
    AND (storage.foldername(name))[2] = auth.uid()::TEXT
  );

-- Business owners/managers manage public business display assets under businesses/<business_id>/*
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

-- PRIVATE BUCKET POLICIES (sonatcoffee-private: zero public/anon access)
-- Users can manage ONLY their own private files under onboarding-docs/<uid>/*
CREATE POLICY "Users manage own private onboarding files"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'sonatcoffee-private'
    AND array_length(storage.foldername(name), 1) >= 2
    AND (storage.foldername(name))[1] = 'onboarding-docs'
    AND (storage.foldername(name))[2] = auth.uid()::TEXT
  )
  WITH CHECK (
    bucket_id = 'sonatcoffee-private'
    AND array_length(storage.foldername(name), 1) >= 2
    AND (storage.foldername(name))[1] = 'onboarding-docs'
    AND (storage.foldername(name))[2] = auth.uid()::TEXT
  );
