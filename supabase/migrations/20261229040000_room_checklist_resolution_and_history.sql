-- 1. Resolution tracking on room_daily_checklists
ALTER TABLE public.room_daily_checklists
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolution_notes TEXT;

-- 2. Per-room per-day checklist audit history
CREATE TABLE IF NOT EXISTS public.room_checklist_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES public.property_rooms(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  check_date DATE NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('checked', 'marked_not_used', 'finding_cleared', 'updated', 'comment')
  ),
  summary TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_room_checklist_history_room_date
  ON public.room_checklist_history (room_id, check_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_room_checklist_history_property_date
  ON public.room_checklist_history (property_id, check_date DESC);

ALTER TABLE public.room_checklist_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view room_checklist_history"
  ON public.room_checklist_history FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert room_checklist_history"
  ON public.room_checklist_history FOR INSERT TO authenticated WITH CHECK (true);

-- Backfill baseline history rows for existing daily checklist records
INSERT INTO public.room_checklist_history (
  room_id, property_id, check_date, event_type, summary, details, actor_id, created_at
)
SELECT
  rc.room_id,
  rc.property_id,
  rc.check_date,
  CASE WHEN rc.was_used THEN 'checked' ELSE 'marked_not_used' END,
  CASE
    WHEN rc.was_used THEN 'Room checked (' || COALESCE(rc.overall_status, 'Passed') || ')'
    ELSE 'Room marked as Not Used'
  END,
  jsonb_build_object(
    'was_used', rc.was_used,
    'overall_status', rc.overall_status,
    'remarks', rc.remarks,
    'photo_url', rc.photo_url,
    'issues', COALESCE(
      (
        SELECT jsonb_agg(item)
        FROM jsonb_array_elements(COALESCE(rc.checklist_items_json, '[]'::jsonb)) item
        WHERE item->>'status' = 'Issue'
      ),
      '[]'::jsonb
    )
  ),
  rc.checked_by,
  COALESCE(rc.checked_at, rc.created_at, timezone('utc', now()))
FROM public.room_daily_checklists rc
WHERE NOT EXISTS (
  SELECT 1 FROM public.room_checklist_history h
  WHERE h.room_id = rc.room_id AND h.check_date = rc.check_date
);
