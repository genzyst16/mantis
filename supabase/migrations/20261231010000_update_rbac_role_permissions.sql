-- Sync RBAC role_permissions for actual role names in the database.
-- Previous migration (20261229090000_rbac_new_features.sql) matched
-- ('admin', 'administrator', 'super admin'), missing 'Super Administrator'
-- and 'Property Administrator'.

-- 1. Super Administrator: grant all permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE lower(r.name) = 'super administrator'
ON CONFLICT DO NOTHING;

-- 2. Property Administrator: full property & operations management
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE lower(r.name) = 'property administrator'
  AND p.permission_key IN (
    'properties.view', 'properties.create', 'properties.edit',
    'checkpoints.view', 'checkpoints.manage',
    'equipment.view', 'equipment.create', 'equipment.edit',
    'tasks.view', 'tasks.create', 'tasks.edit', 'tasks.delete',
    'templates.view', 'templates.manage',
    'reports.view', 'reports.manage', 'reports.insights', 'reports.custom', 'reports.export',
    'schedules.view', 'schedules.manage',
    'utilities.view', 'utilities.manage',
    'hvac.view', 'hvac.manage',
    'repairs.view', 'repairs.manage',
    'projects.view', 'projects.manage',
    'job_orders.view', 'job_orders.manage',
    'room_checklist.view', 'room_checklist.manage',
    'property_manager.view',
    'categories.manage',
    'users.view'
  )
ON CONFLICT DO NOTHING;

-- 3. Maintenance Supervisor: add new operational permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE lower(r.name) = 'maintenance supervisor'
  AND p.permission_key IN (
    'job_orders.view', 'job_orders.manage',
    'room_checklist.view', 'room_checklist.manage',
    'repairs.view', 'repairs.manage',
    'hvac.view', 'hvac.manage',
    'utilities.view', 'utilities.manage',
    'projects.view',
    'schedules.view'
  )
ON CONFLICT DO NOTHING;

-- 4. Maintenance Personnel & Technician: add field operational permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE lower(r.name) IN ('maintenance personnel', 'technician')
  AND p.permission_key IN (
    'room_checklist.view', 'room_checklist.manage',
    'job_orders.view',
    'repairs.view',
    'hvac.view',
    'utilities.view'
  )
ON CONFLICT DO NOTHING;
