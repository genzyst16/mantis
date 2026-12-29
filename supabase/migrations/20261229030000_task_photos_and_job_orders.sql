-- 1. Task multi-photo support (min 3, max 6 photos)
ALTER TABLE public.corrective_actions
  ADD COLUMN IF NOT EXISTS completion_photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE public.corrective_actions
SET completion_photo_urls = jsonb_build_array(completion_photo_url)
WHERE completion_photo_url IS NOT NULL
  AND BTRIM(completion_photo_url) <> ''
  AND jsonb_array_length(completion_photo_urls) = 0;

INSERT INTO storage.buckets (id, name, public)
VALUES ('task-photos', 'task-photos', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Authenticated users can read task-photos'
  ) THEN
    CREATE POLICY "Authenticated users can read task-photos"
      ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id = 'task-photos');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Authenticated users can upload task-photos'
  ) THEN
    CREATE POLICY "Authenticated users can upload task-photos"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'task-photos');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Authenticated users can delete task-photos'
  ) THEN
    CREATE POLICY "Authenticated users can delete task-photos"
      ON storage.objects FOR DELETE TO authenticated
      USING (bucket_id = 'task-photos');
  END IF;
END $$;

-- 2. Job Order Request Categories
CREATE TABLE IF NOT EXISTS public.job_order_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.job_order_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view job_order_categories"
  ON public.job_order_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert job_order_categories"
  ON public.job_order_categories FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update job_order_categories"
  ON public.job_order_categories FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete job_order_categories"
  ON public.job_order_categories FOR DELETE TO authenticated USING (true);

INSERT INTO public.job_order_categories (name, description) VALUES
  ('Electrical', 'Lighting, outlets, breakers, power supply, and wiring issues'),
  ('Plumbing', 'Leaks, faucets, drains, toilets, water pumps, and piping'),
  ('HVAC / Air Conditioning', 'Air conditioning cooling issues, filter cleaning, and ventilation'),
  ('Carpentry & Civil', 'Doors, locks, cabinets, walls, flooring, tiles, and ceiling repairs'),
  ('Housekeeping / General', 'Cleaning, pest control, waste removal, and general requests'),
  ('IT & Communications', 'Internet, Wi-Fi, CCTV, intercom, telephone, and TV issues'),
  ('Safety & Security', 'Fire extinguishers, smoke detectors, signage, and access control')
ON CONFLICT (name) DO NOTHING;

-- 3. Job Orders
CREATE TABLE IF NOT EXISTS public.job_orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  category_id UUID REFERENCES public.job_order_categories(id) ON DELETE SET NULL,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  location_area TEXT,
  priority TEXT NOT NULL DEFAULT 'Medium'
    CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status TEXT NOT NULL DEFAULT 'Submitted'
    CHECK (status IN ('Submitted', 'Approved', 'Assigned', 'In Progress', 'On Hold', 'Completed', 'Closed', 'Rejected')),
  requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date DATE,
  completed_at TIMESTAMP WITH TIME ZONE,
  resolution_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_job_orders_requested_by_created
  ON public.job_orders (requested_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_orders_status_created
  ON public.job_orders (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_orders_property_id
  ON public.job_orders (property_id);

CREATE INDEX IF NOT EXISTS idx_job_orders_category_id
  ON public.job_orders (category_id);

ALTER TABLE public.job_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Requestors can view own job_orders"
  ON public.job_orders FOR SELECT TO authenticated
  USING ((select auth.uid()) = requested_by);

CREATE POLICY "Requestors can insert own job_orders"
  ON public.job_orders FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = requested_by);

-- 4. Job Order History
CREATE TABLE IF NOT EXISTS public.job_order_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_order_id UUID NOT NULL REFERENCES public.job_orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('created', 'updated', 'status_changed', 'assigned', 'completed', 'closed', 'rejected', 'comment')
  ),
  summary TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_job_order_history_order_created
  ON public.job_order_history (job_order_id, created_at DESC);

ALTER TABLE public.job_order_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Requestors can view history of own job_orders"
  ON public.job_order_history FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.job_orders jo
      WHERE jo.id = job_order_id
        AND jo.requested_by = (select auth.uid())
    )
  );

CREATE POLICY "Requestors can insert history on own job_orders"
  ON public.job_order_history FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.job_orders jo
      WHERE jo.id = job_order_id
        AND jo.requested_by = (select auth.uid())
    )
  );
