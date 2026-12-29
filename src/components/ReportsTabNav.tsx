"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building2,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FolderKanban,
  Hammer,
  History,
  SlidersHorizontal,
  Wind,
  Zap,
} from "lucide-react";

const REPORT_TABS = [
  { href: "/admin/reports/insights", label: "Insights", icon: BarChart3 },
  { href: "/admin/reports/inspections", label: "Inspections", icon: FileText },
  { href: "/admin/reports/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/admin/reports/equipment", label: "Equipment", icon: Activity },
  {
    href: "/admin/reports/equipment-history",
    label: "Equipment History",
    icon: History,
  },
  {
    href: "/admin/reports/job-orders",
    label: "Job Orders",
    icon: ClipboardList,
  },
  { href: "/admin/reports/utilities", label: "Utilities", icon: Zap },
  { href: "/admin/reports/hvac", label: "HVAC Maintenance", icon: Wind },
  { href: "/admin/reports/projects", label: "Projects", icon: FolderKanban },
  {
    href: "/admin/reports/repairs-maintenance",
    label: "Repairs & Maint.",
    icon: Hammer,
  },
  {
    href: "/admin/reports/room-checklist",
    label: "Rooms Daily",
    icon: ClipboardCheck,
  },
  { href: "/admin/reports/properties", label: "Properties", icon: Building2 },
  {
    href: "/admin/reports/custom",
    label: "Custom Designer",
    icon: SlidersHorizontal,
  },
];

export function ReportsTabNav() {
  const pathname = usePathname();

  return (
    <nav className="-mb-px flex space-x-5 overflow-x-auto">
      {REPORT_TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-1 pb-3.5 text-sm font-medium transition-colors ${
              isActive
                ? "border-emerald-600 text-emerald-600 dark:text-emerald-400"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
