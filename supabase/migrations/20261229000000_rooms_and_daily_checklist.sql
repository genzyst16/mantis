CREATE TABLE IF NOT EXISTS public.property_rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  room_number TEXT NOT NULL,
  room_name TEXT,
  floor TEXT,
  room_type TEXT NOT NULL DEFAULT 'Guest Room',
  status TEXT NOT NULL DEFAULT 'Active'
    CHECK (status IN ('Active', 'Under Maintenance', 'Out of Order', 'Inactive')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (property_id, room_number)
);

CREATE INDEX IF NOT EXISTS idx_property_rooms_property
  ON public.property_rooms (property_id, room_number);

ALTER TABLE public.equipment
  ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.property_rooms(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_equipment_room_id
  ON public.equipment (room_id);

CREATE TABLE IF NOT EXISTS public.room_daily_checklists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES public.property_rooms(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  check_date DATE NOT NULL DEFAULT CURRENT_DATE,
  was_used BOOLEAN NOT NULL DEFAULT true,
  overall_status TEXT NOT NULL DEFAULT 'Passed'
    CHECK (overall_status IN ('Passed', 'Needs Attention', 'Out of Order', 'Not Used')),
  checklist_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  remarks TEXT,
  photo_url TEXT,
  checked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  checked_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (room_id, check_date)
);

CREATE INDEX IF NOT EXISTS idx_room_checklists_property_date
  ON public.room_daily_checklists (property_id, check_date DESC);

CREATE INDEX IF NOT EXISTS idx_room_checklists_room_date
  ON public.room_daily_checklists (room_id, check_date DESC);

ALTER TABLE public.property_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_daily_checklists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view property_rooms"
  ON public.property_rooms FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert property_rooms"
  ON public.property_rooms FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update property_rooms"
  ON public.property_rooms FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete property_rooms"
  ON public.property_rooms FOR DELETE TO authenticated USING (true);

CREATE POLICY "Authenticated users can view room_daily_checklists"
  ON public.room_daily_checklists FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert room_daily_checklists"
  ON public.room_daily_checklists FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update room_daily_checklists"
  ON public.room_daily_checklists FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete room_daily_checklists"
  ON public.room_daily_checklists FOR DELETE TO authenticated USING (true);

INSERT INTO storage.buckets (id, name, public)
VALUES ('room-checklists', 'room-checklists', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can read room-checklists"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'room-checklists');
CREATE POLICY "Authenticated users can upload room-checklists"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'room-checklists');
CREATE POLICY "Authenticated users can delete room-checklists"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'room-checklists');
