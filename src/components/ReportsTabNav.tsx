"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building2,
  CheckSquare,
  FileText,
} from "lucide-react";

const REPORT_TABS = [
  { href: "/admin/reports/insights", label: "Insights", icon: BarChart3 },
  { href: "/admin/reports/inspections", label: "Inspections", icon: FileText },
  { href: "/admin/reports/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/admin/reports/equipment", label: "Equipment", icon: Activity },
  { href: "/admin/reports/properties", label: "Properties", icon: Building2 },
];

export function ReportsTabNav() {
  const pathname = usePathname();

  return (
    <nav className="-mb-px flex space-x-6 overflow-x-auto">
      {REPORT_TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-1 pb-4 text-sm font-medium transition-colors ${
              isActive
                ? "border-emerald-600 text-emerald-600 dark:text-emerald-400"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
