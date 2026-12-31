-- Add dashboard visibility & feature toggle permissions to RBAC.
-- Allows turning "Go to Admin Panel" and dashboard areas (Scan, Rooms,
-- History, Job Orders, Tasks) on/off per role in /admin/roles.

INSERT INTO public.permissions (permission_key, description) VALUES
  ('dashboard.admin_panel', 'Show the "Go to Admin Panel" button on the dashboard'),
  ('dashboard.scan', 'Show Scan Checkpoint action, Scan tab, and recent scans on the dashboard'),
  ('dashboard.rooms', 'Show Rooms (Daily Room Checklist) in the dashboard'),
  ('dashboard.history', 'Show History tab in the dashboard'),
  ('dashboard.job_orders', 'Show Job Orders in the dashboard'),
  ('dashboard.tasks', 'Show Tasks section and File a Task action on the dashboard')
ON CONFLICT (permission_key) DO NOTHING;

-- Super Administrator & Property Administrator: all dashboard toggles ON
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE lower(r.name) IN ('super administrator', 'property administrator', 'maintenance supervisor')
  AND p.permission_key IN (
    'dashboard.admin_panel',
    'dashboard.scan',
    'dashboard.rooms',
    'dashboard.history',
    'dashboard.job_orders',
    'dashboard.tasks'
  )
ON CONFLICT DO NOTHING;

-- Field roles: all dashboard areas ON, Admin Panel OFF by default (toggleable in RBAC)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE lower(r.name) IN ('maintenance personnel', 'technician')
  AND p.permission_key IN (
    'dashboard.scan',
    'dashboard.rooms',
    'dashboard.history',
    'dashboard.job_orders',
    'dashboard.tasks'
  )
ON CONFLICT DO NOTHING;
