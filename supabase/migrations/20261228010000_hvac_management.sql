CREATE TABLE IF NOT EXISTS public.hvac_units (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  equipment_id UUID REFERENCES public.equipment(id) ON DELETE SET NULL,
  unit_code TEXT NOT NULL,
  unit_name TEXT NOT NULL,
  location_room TEXT,
  hvac_type TEXT NOT NULL DEFAULT 'Split Type'
    CHECK (hvac_type IN (
      'Split Type', 'Window Type', 'Cassette', 'Floor Standing',
      'VRF / VRV', 'Chiller', 'AHU / FCU', 'Package Unit',
      'Exhaust / Ventilation', 'Other'
    )),
  brand TEXT,
  model TEXT,
  serial_number TEXT,
  cooling_capacity TEXT,
  refrigerant_type TEXT,
  install_date DATE,
  warranty_expiry DATE,
  cleaning_interval_days INTEGER NOT NULL DEFAULT 90,
  last_service_date DATE,
  next_service_due DATE,
  status TEXT NOT NULL DEFAULT 'Operational'
    CHECK (status IN ('Operational', 'Needs Cleaning', 'Under Repair', 'Out of Service', 'Decommissioned')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (property_id, unit_code)
);

CREATE INDEX IF NOT EXISTS idx_hvac_units_property_status
  ON public.hvac_units (property_id, status);

CREATE INDEX IF NOT EXISTS idx_hvac_units_next_due
  ON public.hvac_units (next_service_due);

CREATE TABLE IF NOT EXISTS public.hvac_service_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id UUID NOT NULL REFERENCES public.hvac_units(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  service_type TEXT NOT NULL
    CHECK (service_type IN (
      'Filter Cleaning', 'General Cleaning / Chemical Wash',
      'Freon / Refrigerant Top-Up', 'Leak Check',
      'Repair / Troubleshooting', 'Parts Replacement', 'Preventive Checkup'
    )),
  service_date DATE NOT NULL DEFAULT CURRENT_DATE,
  next_due_date DATE,
  supply_temp_c NUMERIC(5, 2),
  ambient_temp_c NUMERIC(5, 2),
  refrigerant_added_kg NUMERIC(6, 2),
  psi_reading TEXT,
  filter_condition TEXT CHECK (filter_condition IS NULL OR filter_condition IN ('Clean', 'Dusty', 'Heavily Soiled', 'Replaced')),
  coil_condition TEXT CHECK (coil_condition IS NULL OR coil_condition IN ('Clean', 'Dirty', 'Corroded', 'Cleaned')),
  drain_line_status TEXT CHECK (drain_line_status IS NULL OR drain_line_status IN ('Clear', 'Clogged', 'Flushed')),
  performed_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  performed_by_name TEXT,
  cost NUMERIC(14, 2),
  status TEXT NOT NULL DEFAULT 'Completed'
    CHECK (status IN ('Scheduled', 'In Progress', 'Completed', 'Cancelled')),
  findings TEXT,
  photo_url TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_hvac_logs_unit_date
  ON public.hvac_service_logs (unit_id, service_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_hvac_logs_property_date
  ON public.hvac_service_logs (property_id, service_date DESC);

ALTER TABLE public.hvac_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hvac_service_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view hvac_units"
  ON public.hvac_units FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert hvac_units"
  ON public.hvac_units FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update hvac_units"
  ON public.hvac_units FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete hvac_units"
  ON public.hvac_units FOR DELETE TO authenticated USING (true);

CREATE POLICY "Authenticated users can view hvac_service_logs"
  ON public.hvac_service_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert hvac_service_logs"
  ON public.hvac_service_logs FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update hvac_service_logs"
  ON public.hvac_service_logs FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete hvac_service_logs"
  ON public.hvac_service_logs FOR DELETE TO authenticated USING (true);

INSERT INTO storage.buckets (id, name, public)
VALUES ('hvac-photos', 'hvac-photos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can read hvac-photos"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'hvac-photos');
CREATE POLICY "Authenticated users can upload hvac-photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'hvac-photos');
CREATE POLICY "Authenticated users can delete hvac-photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'hvac-photos');
