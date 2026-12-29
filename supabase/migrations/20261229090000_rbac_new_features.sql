INSERT INTO public.permissions (permission_key, description) VALUES
  ('utilities.view', 'View utility outlets and consumption readings'),
  ('utilities.manage', 'Add, edit, bulk upload, and log utility readings'),
  ('hvac.view', 'View HVAC units and service logs'),
  ('hvac.manage', 'Add, edit, bulk upload, and log HVAC services'),
  ('repairs.view', 'View repairs and maintenance logs'),
  ('repairs.manage', 'Create, update, and delete repairs and maintenance logs'),
  ('projects.view', 'View facility projects and milestones'),
  ('projects.manage', 'Create, edit, delete projects and manage milestones'),
  ('job_orders.view', 'View job order requests and history'),
  ('job_orders.manage', 'Assign, update status, and manage job orders'),
  ('room_checklist.view', 'View daily room checklists and history'),
  ('room_checklist.manage', 'Submit room checks and resolve findings'),
  ('property_manager.view', 'Access the Property Manager portal'),
  ('schedules.view', 'View inspection schedules'),
  ('schedules.manage', 'Create, edit, and delete inspection schedules'),
  ('categories.manage', 'Manage equipment, job order, project categories, and inspection items'),
  ('settings.manage', 'Configure system settings such as sidebar layout'),
  ('reports.insights', 'View graphical analytics insights under Reports'),
  ('reports.custom', 'Use the Custom Reports Designer and manage presets'),
  ('reports.export', 'Export reports to PDF and Excel')
ON CONFLICT (permission_key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE lower(r.name) IN ('admin', 'administrator', 'super admin')
  AND p.permission_key IN (
    'utilities.view', 'utilities.manage',
    'hvac.view', 'hvac.manage',
    'repairs.view', 'repairs.manage',
    'projects.view', 'projects.manage',
    'job_orders.view', 'job_orders.manage',
    'room_checklist.view', 'room_checklist.manage',
    'property_manager.view',
    'schedules.view', 'schedules.manage',
    'categories.manage',
    'settings.manage',
    'reports.insights', 'reports.custom', 'reports.export'
  )
ON CONFLICT DO NOTHING;
