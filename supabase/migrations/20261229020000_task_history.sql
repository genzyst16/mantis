CREATE TABLE IF NOT EXISTS public.task_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES public.corrective_actions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('created', 'updated', 'status_changed', 'endorsed', 'taken', 'completed', 'closed', 'comment')
  ),
  summary TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_task_history_task_created
  ON public.task_history (task_id, created_at DESC);

ALTER TABLE public.task_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view task_history"
  ON public.task_history FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert task_history"
  ON public.task_history FOR INSERT TO authenticated WITH CHECK (true);

-- Backfill baseline 'created' entries for existing tasks
INSERT INTO public.task_history (task_id, event_type, summary, details, actor_id, created_at)
SELECT
  ca.id,
  'created',
  'Task created (' || COALESCE(ca.severity, 'Medium') || ')',
  jsonb_build_object(
    'severity', ca.severity,
    'status', ca.status,
    'assigned_user_id', ca.assigned_user_id
  ),
  ca.created_by,
  COALESCE(ca.created_at, timezone('utc', now()))
FROM public.corrective_actions ca
WHERE NOT EXISTS (
  SELECT 1 FROM public.task_history th
  WHERE th.task_id = ca.id AND th.event_type = 'created'
);

-- Backfill 'completed' entries for already-completed/closed tasks
INSERT INTO public.task_history (task_id, event_type, summary, details, actor_id, created_at)
SELECT
  ca.id,
  'completed',
  'Task marked as Completed',
  jsonb_build_object(
    'to_status', ca.status,
    'remarks', ca.completion_remarks,
    'photo_url', ca.completion_photo_url
  ),
  ca.assigned_user_id,
  ca.completed_at
FROM public.corrective_actions ca
WHERE ca.completed_at IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.task_history th
    WHERE th.task_id = ca.id AND th.event_type = 'completed'
  );
