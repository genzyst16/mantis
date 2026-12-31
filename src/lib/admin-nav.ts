export interface AdminNavItemDef {
  href: string;
  label: string;
  iconKey: string;
  defaultGroupId: string;
  /** Any one of these permissions grants visibility; omitted means always visible. */
  requiredPermissions?: string[];
}

export interface SidebarGroupConfig {
  id: string;
  title: string;
  items: string[];
}

export interface ResolvedSidebarGroup {
  id: string;
  title: string;
  items: AdminNavItemDef[];
}

export const ADMIN_NAV_ITEMS: AdminNavItemDef[] = [
  // Overview
  { href: "/admin", label: "Dashboard", iconKey: "layout-dashboard", defaultGroupId: "overview" },
  { href: "/property-manager", label: "Property Manager", iconKey: "building-2", defaultGroupId: "overview", requiredPermissions: ["property_manager.view"] },
  { href: "/admin/map", label: "Map Reports", iconKey: "map", defaultGroupId: "overview", requiredPermissions: ["reports.view", "reports.manage"] },

  // Facilities
  { href: "/admin/properties", label: "Properties", iconKey: "building", defaultGroupId: "facilities", requiredPermissions: ["properties.view", "properties.create", "properties.edit", "properties.delete"] },
  { href: "/admin/room-checklist", label: "Room Checklist", iconKey: "clipboard-check", defaultGroupId: "facilities", requiredPermissions: ["room_checklist.view", "room_checklist.manage"] },
  { href: "/admin/equipment", label: "Equipment", iconKey: "settings", defaultGroupId: "facilities", requiredPermissions: ["equipment.view", "equipment.create", "equipment.edit", "equipment.delete"] },
  { href: "/admin/repairs-maintenance", label: "Repairs & Maintenance", iconKey: "hammer", defaultGroupId: "facilities", requiredPermissions: ["repairs.view", "repairs.manage"] },
  { href: "/admin/projects", label: "Projects", iconKey: "folder-kanban", defaultGroupId: "facilities", requiredPermissions: ["projects.view", "projects.manage"] },
  { href: "/admin/utilities", label: "Utilities", iconKey: "zap", defaultGroupId: "facilities", requiredPermissions: ["utilities.view", "utilities.manage"] },
  { href: "/admin/hvac", label: "HVAC Management", iconKey: "wind", defaultGroupId: "facilities", requiredPermissions: ["hvac.view", "hvac.manage"] },

  // Inspections
  { href: "/admin/checkpoints", label: "Checkpoints", iconKey: "map-pin", defaultGroupId: "inspections", requiredPermissions: ["checkpoints.view", "checkpoints.manage"] },
  { href: "/admin/tasks", label: "Tasks", iconKey: "wrench", defaultGroupId: "inspections", requiredPermissions: ["tasks.view", "tasks.create", "tasks.edit", "tasks.delete"] },
  { href: "/admin/job-orders", label: "Job Orders", iconKey: "clipboard-list", defaultGroupId: "inspections", requiredPermissions: ["job_orders.view", "job_orders.manage"] },
  { href: "/admin/schedules", label: "Schedules", iconKey: "clock", defaultGroupId: "inspections", requiredPermissions: ["schedules.view", "schedules.manage"] },

  // System & Data
  { href: "/admin/reports", label: "Reports", iconKey: "file-text", defaultGroupId: "system-data", requiredPermissions: ["reports.view", "reports.manage", "reports.insights", "reports.custom", "reports.export"] },
  { href: "/admin/templates", label: "Templates", iconKey: "file-code", defaultGroupId: "system-data", requiredPermissions: ["templates.view", "templates.manage"] },
  { href: "/admin/categories", label: "Categories", iconKey: "list-tree", defaultGroupId: "system-data", requiredPermissions: ["categories.manage"] },
  { href: "/admin/personnel", label: "Users", iconKey: "users", defaultGroupId: "system-data", requiredPermissions: ["users.view", "users.manage"] },
  { href: "/admin/roles", label: "Roles", iconKey: "shield", defaultGroupId: "system-data", requiredPermissions: ["roles.view", "roles.manage"] },
  { href: "/admin/audit-logs", label: "Audit Logs", iconKey: "activity", defaultGroupId: "system-data", requiredPermissions: ["reports.view", "reports.manage"] },
  { href: "/admin/settings/sidebar", label: "Sidebar Settings", iconKey: "panel-left", defaultGroupId: "system-data", requiredPermissions: ["settings.manage"] },

  // Help & Info
  { href: "/help", label: "Help & Guides", iconKey: "book-open", defaultGroupId: "help-info" },
  { href: "/about", label: "Documentation", iconKey: "info", defaultGroupId: "help-info" },
];

const NAV_ITEM_BY_HREF = new Map(
  ADMIN_NAV_ITEMS.map((item) => [item.href, item])
);

export const DEFAULT_SIDEBAR_GROUPS: SidebarGroupConfig[] = [
  {
    id: "overview",
    title: "Overview",
    items: ["/admin", "/property-manager", "/admin/map"],
  },
  {
    id: "facilities",
    title: "Facilities",
    items: [
      "/admin/properties",
      "/admin/room-checklist",
      "/admin/equipment",
      "/admin/repairs-maintenance",
      "/admin/projects",
      "/admin/utilities",
      "/admin/hvac",
    ],
  },
  {
    id: "inspections",
    title: "Inspections",
    items: [
      "/admin/checkpoints",
      "/admin/tasks",
      "/admin/job-orders",
      "/admin/schedules",
    ],
  },
  {
    id: "system-data",
    title: "System & Data",
    items: [
      "/admin/reports",
      "/admin/templates",
      "/admin/categories",
      "/admin/personnel",
      "/admin/roles",
      "/admin/audit-logs",
      "/admin/settings/sidebar",
    ],
  },
  {
    id: "help-info",
    title: "Help & Info",
    items: ["/help", "/about"],
  },
];

function cloneDefaultGroups(): SidebarGroupConfig[] {
  return DEFAULT_SIDEBAR_GROUPS.map((group) => ({
    id: group.id,
    title: group.title,
    items: [...group.items],
  }));
}

function slugifyGroupId(title: string, fallbackIndex: number): string {
  const slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || `group-${fallbackIndex + 1}`;
}

export function normalizeSidebarConfig(saved: unknown): SidebarGroupConfig[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return cloneDefaultGroups();
  }

  const usedGroupIds = new Set<string>();
  const placedHrefs = new Set<string>();
  const groups: SidebarGroupConfig[] = [];

  saved.forEach((rawGroup, index) => {
    if (!rawGroup || typeof rawGroup !== "object") return;
    const candidate = rawGroup as {
      id?: unknown;
      title?: unknown;
      items?: unknown;
    };

    const title =
      typeof candidate.title === "string" ? candidate.title.trim() : "";
    if (!title) return;

    const rawId =
      typeof candidate.id === "string" && candidate.id.trim()
        ? candidate.id.trim()
        : slugifyGroupId(title, index);

    let id = rawId;
    let suffix = 2;
    while (usedGroupIds.has(id)) {
      id = `${rawId}-${suffix}`;
      suffix += 1;
    }
    usedGroupIds.add(id);

    const items: string[] = [];
    if (Array.isArray(candidate.items)) {
      for (const href of candidate.items) {
        if (
          typeof href === "string" &&
          NAV_ITEM_BY_HREF.has(href) &&
          !placedHrefs.has(href)
        ) {
          items.push(href);
          placedHrefs.add(href);
        }
      }
    }

    groups.push({ id, title, items });
  });

  if (groups.length === 0) {
    return cloneDefaultGroups();
  }

  // Ensure any newly introduced pages are always placed into a group
  const groupById = new Map(groups.map((g) => [g.id, g]));
  for (const item of ADMIN_NAV_ITEMS) {
    if (!placedHrefs.has(item.href)) {
      const target =
        groupById.get(item.defaultGroupId) || groups[groups.length - 1];
      target.items.push(item.href);
      placedHrefs.add(item.href);
    }
  }

  return groups;
}

export function resolveSidebarGroups(saved: unknown): ResolvedSidebarGroup[] {
  const normalized = normalizeSidebarConfig(saved);
  return normalized.map((group) => ({
    id: group.id,
    title: group.title,
    items: group.items
      .map((href) => NAV_ITEM_BY_HREF.get(href))
      .filter((item): item is AdminNavItemDef => Boolean(item)),
  }));
}
