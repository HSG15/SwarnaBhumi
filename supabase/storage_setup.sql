-- ============================================================================
-- SwarnaBhumi Supabase Storage Setup (Free Tier: 1 GB Storage, <= 5 MB/object)
-- Run in Supabase Dashboard SQL Editor after migrations 0001..0004.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'listing-media',
    'listing-media',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'partner-documents',
    'partner-documents',
    false,
    5242880,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'property-documents',
    'property-documents',
    false,
    5242880,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access for published product & property imagery
DROP POLICY IF EXISTS "Public read listing media" ON storage.objects;
CREATE POLICY "Public read listing media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'listing-media');

-- Vertical-scoped upload policy for listing-media
DROP POLICY IF EXISTS "Authorized vertical upload listing media" ON storage.objects;
CREATE POLICY "Authorized vertical upload listing media"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'listing-media'
    AND auth.uid() IS NOT NULL
    AND (
      public.has_role('admin')
      OR (
        name LIKE 'swarna/%'
        AND (public.has_role('swarna_admin') OR public.has_role('gold_partner'))
      )
      OR (
        name LIKE 'bhumi/%'
        AND (public.has_role('bhumi_admin') OR public.has_role('property_partner'))
      )
    )
  );

DROP POLICY IF EXISTS "Authorized vertical delete listing media" ON storage.objects;
CREATE POLICY "Authorized vertical delete listing media"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'listing-media'
    AND (
      public.has_role('admin')
      OR (name LIKE 'swarna/%' AND (public.has_role('swarna_admin') OR public.has_role('gold_partner')))
      OR (name LIKE 'bhumi/%' AND (public.has_role('bhumi_admin') OR public.has_role('property_partner')))
    )
  );

-- Private document access (owner + relevant vertical admin)
DROP POLICY IF EXISTS "Owner or admin read private documents" ON storage.objects;
CREATE POLICY "Owner or admin read private documents"
  ON storage.objects FOR SELECT
  USING (
    bucket_id IN ('partner-documents', 'property-documents')
    AND (
      owner = auth.uid()
      OR public.has_role('admin')
      OR (bucket_id = 'property-documents' AND public.has_role('bhumi_admin'))
    )
  );

DROP POLICY IF EXISTS "Owner or admin upload private documents" ON storage.objects;
CREATE POLICY "Owner or admin upload private documents"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id IN ('partner-documents', 'property-documents')
    AND auth.uid() IS NOT NULL
    AND (
      public.has_role('admin')
      OR public.has_role('gold_partner')
      OR public.has_role('property_partner')
      OR (bucket_id = 'property-documents' AND public.has_role('bhumi_admin'))
    )
  );
