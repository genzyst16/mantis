CREATE TABLE IF NOT EXISTS public.room_inspection_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  item_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_room_inspection_items_order
  ON public.room_inspection_items (is_active, sort_order, label);

ALTER TABLE public.room_inspection_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view room_inspection_items"
  ON public.room_inspection_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert room_inspection_items"
  ON public.room_inspection_items FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update room_inspection_items"
  ON public.room_inspection_items FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete room_inspection_items"
  ON public.room_inspection_items FOR DELETE TO authenticated USING (true);

INSERT INTO public.room_inspection_items (item_key, label, description, sort_order) VALUES
  ('lighting_electrical', 'Lighting & Electrical', 'Check switches, bulbs, sockets, and wiring condition', 1),
  ('hvac_ac', 'Air Conditioning / HVAC', 'Check cooling, airflow, remote control, and leaks', 2),
  ('plumbing_water', 'Plumbing & Water Pressure', 'Check faucets, showerheads, supply lines, and pressure', 3),
  ('bathroom_drainage', 'Bathroom & Drainage', 'Check toilet flush, floor drains, sealants, and odor', 4),
  ('doors_locks_windows', 'Doors, Locks & Windows', 'Check door closers, hinges, locks, and window seals', 5),
  ('tv_wifi_appliances', 'TV, Wi-Fi & Appliances', 'Check television, Wi-Fi signal, mini-fridge, and kettle', 6),
  ('safety_smoke_detector', 'Safety & Smoke Detector', 'Check smoke detector, emergency info, and hazards', 7)
ON CONFLICT (item_key) DO NOTHING;
