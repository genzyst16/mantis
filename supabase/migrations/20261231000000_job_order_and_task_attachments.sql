-- Add attachment_urls column (JSONB array of { name, url, content_type, size } objects)
-- to job_orders and corrective_actions, and configure 50 MB per-file storage limits.

ALTER TABLE public.job_orders
  ADD COLUMN IF NOT EXISTS attachment_urls JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.corrective_actions
  ADD COLUMN IF NOT EXISTS attachment_urls JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Ensure task-photos bucket allows up to 50 MB per file
UPDATE storage.buckets
SET file_size_limit = 52428800
WHERE id = 'task-photos';

-- Create job-order-attachments bucket (50 MB per file limit)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('job-order-attachments', 'job-order-attachments', true, 52428800)
ON CONFLICT (id) DO UPDATE
SET file_size_limit = EXCLUDED.file_size_limit;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Authenticated users can read job-order-attachments'
  ) THEN
    CREATE POLICY "Authenticated users can read job-order-attachments"
      ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id = 'job-order-attachments');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Authenticated users can upload job-order-attachments'
  ) THEN
    CREATE POLICY "Authenticated users can upload job-order-attachments"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'job-order-attachments');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Authenticated users can delete job-order-attachments'
  ) THEN
    CREATE POLICY "Authenticated users can delete job-order-attachments"
      ON storage.objects FOR DELETE TO authenticated
      USING (bucket_id = 'job-order-attachments');
  END IF;
END $$;
