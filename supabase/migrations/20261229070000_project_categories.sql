CREATE TABLE IF NOT EXISTS public.project_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_project_categories_active_name
  ON public.project_categories (is_active, name);

ALTER TABLE public.project_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view project_categories"
  ON public.project_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert project_categories"
  ON public.project_categories FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update project_categories"
  ON public.project_categories FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated users can delete project_categories"
  ON public.project_categories FOR DELETE TO authenticated USING (true);

INSERT INTO public.project_categories (name, description) VALUES
  ('Renovation', 'Room, lobby, and general facility renovations'),
  ('Repair / Rehab', 'Structural repairs and rehabilitation works'),
  ('Electrical Upgrade', 'Panel, wiring, lighting, and generator upgrades'),
  ('Plumbing Upgrade', 'Piping, pumps, water tanks, and drainage upgrades'),
  ('HVAC Retrofit', 'Air conditioning installations and system retrofits'),
  ('IT / Network', 'Wi-Fi, cabling, CCTV, and network infrastructure'),
  ('Safety & Compliance', 'Fire safety, signage, and regulatory compliance works'),
  ('Expansion', 'New room builds, extensions, and capacity expansions'),
  ('Other', 'Miscellaneous capital or operational projects')
ON CONFLICT (name) DO NOTHING;
