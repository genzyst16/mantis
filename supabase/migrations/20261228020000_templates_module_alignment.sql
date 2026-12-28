ALTER TABLE public.inspection_templates
  ADD COLUMN IF NOT EXISTS module_type TEXT NOT NULL DEFAULT 'general'
    CHECK (module_type IN ('general', 'equipment', 'hvac', 'utilities', 'repairs_maintenance')),
  ADD COLUMN IF NOT EXISTS equipment_category TEXT;

CREATE INDEX IF NOT EXISTS idx_inspection_templates_module_type
  ON public.inspection_templates (module_type);
