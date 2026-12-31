"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Building,
  Building2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileCode,
  FileText,
  FolderKanban,
  Hammer,
  Info,
  LayoutDashboard,
  ListTree,
  Map,
  MapPin,
  PanelLeft,
  Settings,
  Shield,
  Users,
  Wind,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  resolveSidebarGroups,
  type SidebarGroupConfig,
} from "@/lib/admin-nav";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  "building-2": Building2,
  map: Map,
  building: Building,
  "clipboard-check": ClipboardCheck,
  settings: Settings,
  hammer: Hammer,
  "folder-kanban": FolderKanban,
  zap: Zap,
  wind: Wind,
  "map-pin": MapPin,
  wrench: Wrench,
  "clipboard-list": ClipboardList,
  clock: Clock,
  "file-text": FileText,
  "file-code": FileCode,
  "list-tree": ListTree,
  users: Users,
  shield: Shield,
  activity: Activity,
  "panel-left": PanelLeft,
  "book-open": BookOpen,
  info: Info,
};

export function AdminNavIcon({
  iconKey,
  size = 20,
  className,
}: {
  iconKey: string;
  size?: number;
  className?: string;
}) {
  const Icon = ICON_MAP[iconKey] || Settings;
  return <Icon size={size} className={className} />;
}

export function AdminSidebarNav({
  isCollapsed,
  groupsConfig,
  userPermissions,
  isSuperAdmin = false,
}: {
  isCollapsed?: boolean;
  groupsConfig?: SidebarGroupConfig[] | null;
  userPermissions?: string[];
  isSuperAdmin?: boolean;
}) {
  const pathname = usePathname();
  const canSeeItem = (required?: string[]) => {
    if (isSuperAdmin || !required || required.length === 0) return true;
    if (!userPermissions) return true;
    return required.some((perm) => userPermissions.includes(perm));
  };

  const groups = resolveSidebarGroups(groupsConfig)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canSeeItem(item.requiredPermissions)),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <nav className="flex-1 px-4 py-6 space-y-6 overflow-y-auto">
      {groups.map((group) => (
        <div key={group.id} className="space-y-1">
          {!isCollapsed && (
            <h3 className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              {group.title}
            </h3>
          )}
          <div className="space-y-1">
            {group.items.map((item) => {
              // Exact match for dashboard, prefix match for others to keep active state when viewing details
              const isActive =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-md transition-colors",
                    isCollapsed ? "justify-center" : "",
                    isActive
                      ? "bg-slate-800 text-emerald-400 font-medium"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  )}
                  title={isCollapsed ? item.label : undefined}
                >
                  <AdminNavIcon
                    iconKey={item.iconKey}
                    size={20}
                    className={isActive ? "text-emerald-400" : "text-slate-400"}
                  />
                  {!isCollapsed && item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
