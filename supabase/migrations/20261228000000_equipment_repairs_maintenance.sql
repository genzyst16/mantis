CREATE TABLE IF NOT EXISTS public.equipment_maintenance_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  equipment_id UUID NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  record_type TEXT NOT NULL DEFAULT 'preventive_maintenance'
    CHECK (record_type IN ('repair', 'preventive_maintenance', 'inspection_service', 'replacement')),
  title TEXT NOT NULL,
  description TEXT,
  parts_used TEXT,
  cost NUMERIC(14, 2),
  performed_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  performed_by_name TEXT,
  status TEXT NOT NULL DEFAULT 'Completed'
    CHECK (status IN ('Scheduled', 'In Progress', 'Completed', 'Cancelled')),
  service_date DATE NOT NULL DEFAULT CURRENT_DATE,
  next_due_date DATE,
  photo_url TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_equip_maint_equipment_date
  ON public.equipment_maintenance_logs (equipment_id, service_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_equip_maint_property_date
  ON public.equipment_maintenance_logs (property_id, service_date DESC);

CREATE INDEX IF NOT EXISTS idx_equip_maint_status
  ON public.equipment_maintenance_logs (status);

ALTER TABLE public.equipment_maintenance_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view equipment_maintenance_logs"
  ON public.equipment_maintenance_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert equipment_maintenance_logs"
  ON public.equipment_maintenance_logs FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update equipment_maintenance_logs"
  ON public.equipment_maintenance_logs FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete equipment_maintenance_logs"
  ON public.equipment_maintenance_logs FOR DELETE TO authenticated USING (true);

INSERT INTO storage.buckets (id, name, public)
VALUES ('maintenance-photos', 'maintenance-photos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can read maintenance-photos"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'maintenance-photos');
CREATE POLICY "Authenticated users can upload maintenance-photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'maintenance-photos');
CREATE POLICY "Authenticated users can delete maintenance-photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'maintenance-photos');
