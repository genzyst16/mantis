CREATE TABLE IF NOT EXISTS public.utility_outlets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  utility_type TEXT NOT NULL CHECK (utility_type IN ('electricity', 'water')),
  outlet_name TEXT NOT NULL,
  meter_number TEXT,
  unit TEXT NOT NULL,
  reading_frequency TEXT NOT NULL DEFAULT 'daily' CHECK (reading_frequency IN ('daily', 'weekly')),
  starting_reading NUMERIC(14, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (property_id, utility_type, outlet_name)
);

CREATE INDEX IF NOT EXISTS idx_utility_outlets_property_type
  ON public.utility_outlets (property_id, utility_type);

CREATE TABLE IF NOT EXISTS public.utility_readings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  outlet_id UUID NOT NULL REFERENCES public.utility_outlets(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  previous_reading NUMERIC(14, 2) NOT NULL,
  current_reading NUMERIC(14, 2) NOT NULL,
  consumption NUMERIC(14, 2) GENERATED ALWAYS AS (current_reading - previous_reading) STORED,
  photo_url TEXT,
  notes TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  recorded_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_utility_readings_outlet_recorded
  ON public.utility_readings (outlet_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_utility_readings_property_recorded
  ON public.utility_readings (property_id, recorded_at DESC);

ALTER TABLE public.utility_outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.utility_readings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view utility_outlets"
  ON public.utility_outlets FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert utility_outlets"
  ON public.utility_outlets FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update utility_outlets"
  ON public.utility_outlets FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete utility_outlets"
  ON public.utility_outlets FOR DELETE TO authenticated USING (true);

CREATE POLICY "Authenticated users can view utility_readings"
  ON public.utility_readings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert utility_readings"
  ON public.utility_readings FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update utility_readings"
  ON public.utility_readings FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete utility_readings"
  ON public.utility_readings FOR DELETE TO authenticated USING (true);

INSERT INTO storage.buckets (id, name, public)
VALUES ('utility-readings', 'utility-readings', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can read utility-readings"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'utility-readings');
CREATE POLICY "Authenticated users can upload utility-readings"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'utility-readings');
CREATE POLICY "Authenticated users can delete utility-readings"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'utility-readings');
