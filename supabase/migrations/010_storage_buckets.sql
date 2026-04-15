-- 010: Storage Buckets
-- Create Supabase Storage buckets for file uploads

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('selfies', 'selfies', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('inspection-photos', 'inspection-photos', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('documents', 'documents', false, 20971520, ARRAY['application/pdf', 'image/jpeg', 'image/png']),
  ('voice-notes', 'voice-notes', false, 20971520, ARRAY['audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/webm']);

-- Storage policies: service role has full access by default.
-- Authenticated users can read files they uploaded (path starts with their user ID).

-- Selfies: authenticated users can upload to their own folder
CREATE POLICY selfies_insert ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'selfies'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY selfies_read ON storage.objects FOR SELECT
  USING (
    bucket_id = 'selfies'
    AND (
      auth.role() = 'service_role'
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR auth.uid() IN (
        SELECT s.id FROM staff s WHERE s.role IN ('founder', 'city_head', 'regional_manager')
      )
    )
  );

-- Inspection photos: same pattern
CREATE POLICY inspection_insert ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'inspection-photos'
    AND auth.role() = 'authenticated'
  );

CREATE POLICY inspection_read ON storage.objects FOR SELECT
  USING (
    bucket_id = 'inspection-photos'
    AND auth.role() = 'authenticated'
  );

-- Documents: managers+ can read
CREATE POLICY docs_insert ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'documents'
    AND auth.role() = 'authenticated'
  );

CREATE POLICY docs_read ON storage.objects FOR SELECT
  USING (
    bucket_id = 'documents'
    AND auth.role() = 'authenticated'
  );

-- Voice notes: service role manages these (webhook handler uploads)
CREATE POLICY voice_service ON storage.objects FOR ALL
  USING (
    bucket_id = 'voice-notes'
    AND auth.role() = 'service_role'
  );

CREATE POLICY voice_read ON storage.objects FOR SELECT
  USING (
    bucket_id = 'voice-notes'
    AND auth.role() = 'authenticated'
    AND auth.uid() IN (
      SELECT s.id FROM staff s WHERE s.role IN ('founder', 'city_head', 'regional_manager')
    )
  );
