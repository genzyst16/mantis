import Link from "next/link";
import {
  BarChart3,
  Building2,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  Code,
  Cpu,
  FolderKanban,
  Hammer,
  History,
  Info,
  Layers,
  MapPin,
  MonitorPlay,
  Shield,
  SlidersHorizontal,
  Wrench,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const TECH_STACK = [
  "Next.js 16",
  "React 19",
  "TypeScript 5",
  "Supabase (PostgreSQL & RLS)",
  "Tailwind CSS v4",
  "Recharts",
  "Progressive Web App (PWA)",
  "Acumatica ERP OIDC SSO",
];

const SYSTEM_MODULES = [
  {
    title: "QR Inspections & Checkpoints",
    description:
      "Geofenced QR/NFC checkpoint scanning, dynamic inspection templates, and verified submission audit trails.",
    icon: MapPin,
  },
  {
    title: "Tasks & Evidence Photos",
    description:
      "Corrective action tracking with 3–6 required completion photos, endorsement workflow, per-task history, and automatic transfer to History upon completion.",
    icon: Wrench,
  },
  {
    title: "Job Orders & Acumatica Portal",
    description:
      "Dedicated requestor portal with Acumatica ERP OIDC SSO and iframe embedding, status history, and admin dispatch management.",
    icon: ClipboardList,
  },
  {
    title: "Equipment & Repairs",
    description:
      "Equipment registry with bulk upload, Generator Load Capacity tracking, room tagging, real history trends, and repairs/maintenance logs.",
    icon: Hammer,
  },
  {
    title: "Utilities & HVAC",
    description:
      "Electricity and Water monitoring with 3-phase multipliers, occupancy rate %, % consumption change, plus HVAC unit registry and service logs.",
    icon: Zap,
  },
  {
    title: "Rooms & Daily Checklists",
    description:
      "Per-property room registry, configurable Inspection Items Setup, prior-day Needs Attention clearing workflow, and per-room audit history.",
    icon: ClipboardCheck,
  },
  {
    title: "Project Management",
    description:
      "Facility project planning with milestones, budget vs. actual cost tracking, project categories, activity logs, and progress indicators.",
    icon: FolderKanban,
  },
  {
    title: "Property Manager Portal",
    description:
      "Dedicated property manager dashboard scoped to assigned properties with automatic redirect to a mobile-ready view on phones.",
    icon: Building2,
  },
  {
    title: "Reports & Insights Suite",
    description:
      "13 report tabs including Recharts Insights analytics, 7 module reports, Custom Reports Designer with saved presets, and stamped PDF/Excel exports.",
    icon: BarChart3,
  },
  {
    title: "RBAC & Sidebar Customization",
    description:
      "42 granular role permissions across all modules plus an in-app Sidebar Settings editor to create, rename, reorder, and regroup navigation pages.",
    icon: Shield,
  },
];

const VERSION_HISTORY = [
  {
    version: "v2.0.0",
    date: "December 2026",
    label: "Current Production",
    isCurrent: true,
    summary:
      "Major platform release introducing the full analytics & reporting suite, granular RBAC across all new modules, and in-app navigation customization.",
    highlights: [
      "Added Reports Insights tab (/admin/reports/insights) with 6 KPI cards and 8 interactive Recharts visualizations across all modules.",
      "Added 7 new module reports: Equipment History, Job Orders, Utilities, HVAC Maintenance, Projects, Repairs & Maintenance, and Rooms Daily Checklist.",
      "Added Custom Reports Designer (/admin/reports/custom) with 10 data sources, column selection/reordering, filtering, sorting, and saved reusable templates.",
      "Added global report attribution banner and automatic PDF/Excel export stamps showing timestamp, logged-in generator name, and active filter summary.",
      "Expanded RBAC from 22 to 42 granular permissions covering Utilities, HVAC, Repairs, Projects, Job Orders, Room Checklists, Property Manager, Schedules, Categories, Settings, and Reports.",
      "Upgraded Permissions Configuration modal with sorted module groups, readable labels, and per-module Select All / Clear toggles.",
      "Added in-app Sidebar Settings UI (/admin/settings/sidebar) with drag-and-drop page regrouping, custom groups, live preview, and Supabase persistence.",
      "Refreshed login screen layout (right-aligned card with custom hero background) and updated app icon/favicon branding.",
    ],
  },
  {
    version: "v1.8.0",
    date: "December 2026",
    label: "Minor Release",
    isCurrent: false,
    summary:
      "Expanded enterprise workflows with Project Management, Acumatica ERP-connected Job Orders, Property Manager Portal, and photo-verified tasks.",
    highlights: [
      "Launched Project Management module (/admin/projects) with milestones, budget/actual tracking, activity logs, and configurable Project Categories.",
      "Built Job Orders admin console (/admin/job-orders), Job Order Categories setup, and standalone Requestor Portal (/job-orders) with per-order history.",
      "Integrated Acumatica ERP OIDC SSO authentication and iframe embedding support (frame-ancestors & SameSite=None cookies).",
      "Created Property Manager Portal (/property-manager) with automatic redirect to mobile-ready view (/property-manager/mobile) on mobile devices.",
      "Enforced 3–6 required completion photos for tasks and added per-task activity history tracking.",
      "Fixed Endorse Task personnel dropdown and automatically moved Completed tasks from /dashboard to /dashboard/history.",
    ],
  },
  {
    version: "v1.5.0",
    date: "December 2026",
    label: "Minor Release",
    isCurrent: false,
    summary:
      "Introduced dedicated operations modules for Utilities, HVAC, Repairs & Maintenance, Room Checklists, and upgraded Equipment management.",
    highlights: [
      "Launched Utilities Consumption Monitoring (/admin/utilities) with bulk outlet upload, 3-phase meter multipliers, occupancy rate %, actual consumption, and % change calculations.",
      "Launched HVAC Management (/admin/hvac) with unit registry, bulk add, and detailed service logs (temps, refrigerant, filter/coil/drain conditions).",
      "Added Repairs & Maintenance tracking (/admin/repairs-maintenance) with per-equipment service logs and parts/cost history.",
      "Added Rooms Management per property, equipment-to-room tagging, and Daily Room Checklists (admin & personnel dashboard tab scoped to assigned properties).",
      "Implemented prior-day Needs Attention blocking/clearing workflow, inline issue reasons, per-room daily audit history, and configurable Inspection Items Setup.",
      "Upgraded Equipment Registry with bulk adding, Generator Sets Load Capacity column, archive/edit/delete actions, and real database-backed equipment history trends.",
    ],
  },
  {
    version: "v1.0.0",
    date: "July 2026",
    label: "Initial Release",
    isCurrent: false,
    summary:
      "Initial production launch of the MANTIS Maintenance Audit, Notification, Tracking & Inspection System.",
    highlights: [
      "Core QR/NFC Checkpoint Inspection workflow with geofencing, dynamic templates, and photo verification.",
      "Maintenance Personnel Dashboard (/dashboard), task queue, and historical submission tracking (/dashboard/history).",
      "Admin Console for Properties, Equipment Registry, Inspection Schedules, Templates, Categories, Users, and Audit Logs.",
      "Role-Based Access Control (RBAC) foundation with 22 base permissions and customizable system roles.",
      "Core Inspection, Task, Equipment, and Property reports with Excel/PDF exports.",
      "Progressive Web App (PWA) install support and offline-friendly asset caching.",
    ],
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 mt-4 sm:mt-0">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
              <Info className="h-8 w-8 text-blue-600" />
              System Documentation
            </h1>
            <p className="text-slate-500 mt-1.5">
              Technical overview, active modules, and release history for MANTIS.
            </p>
          </div>
          <Link href="/dashboard">
            <Button variant="outline" className="hidden sm:flex">
              Back to Dashboard
            </Button>
          </Link>
        </div>

        {/* Hero / Release Metadata Card */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden rounded-xl">
          <CardContent className="p-0">
            <div className="bg-slate-900 p-8 text-center">
              <div className="inline-flex items-center justify-center p-4 bg-emerald-500/20 rounded-full mb-4">
                <MonitorPlay className="h-10 w-10 text-emerald-400" />
              </div>
              <div className="flex items-center justify-center gap-2 mb-2">
                <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                  v2.0.0 Production
                </Badge>
              </div>
              <h2 className="text-2xl font-bold text-white mb-1">
                MANTIS Inspection &amp; Facility Management System
              </h2>
              <p className="text-slate-400 text-sm">
                Maintenance Audit, Notification, Tracking &amp; Inspection System
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <Layers className="h-4 w-4" /> Current Version
                  </div>
                  <p className="text-slate-900 dark:text-slate-100 font-semibold">
                    2.0.0 (Production)
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <Calendar className="h-4 w-4" /> Initial Release
                  </div>
                  <p className="text-slate-900 dark:text-slate-100 font-medium">
                    July 2026
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <History className="h-4 w-4" /> Latest Update
                  </div>
                  <p className="text-slate-900 dark:text-slate-100 font-medium">
                    December 2026
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <Code className="h-4 w-4" /> Developer
                  </div>
                  <p className="text-slate-900 dark:text-slate-100 font-medium">
                    GenZyst
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <Cpu className="h-4 w-4" /> Developed For
                  </div>
                  <p className="text-slate-900 dark:text-slate-100 font-medium">
                    Property Management and Engineering Group
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <Building2 className="h-4 w-4" /> Owner
                  </div>
                  <p className="text-slate-900 dark:text-slate-100 font-medium">
                    H Hospitality Group Corporation - IT Group
                  </p>
                </div>
              </div>

              <hr className="border-slate-100 dark:border-slate-800" />

              <div>
                <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-3">
                  Technology Stack
                </div>
                <div className="flex flex-wrap gap-2">
                  {TECH_STACK.map((tech) => (
                    <span
                      key={tech}
                      className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium rounded-full"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-4 leading-relaxed">
                  MANTIS is built on a modern server-rendered architecture utilizing
                  Next.js App Router and React 19 for fast, responsive field and
                  desktop operations. It leverages Supabase (PostgreSQL) for data
                  storage, authentication, storage buckets, and Row Level Security
                  (RLS), integrates with Acumatica ERP via OIDC SSO for job order
                  requests, and enforces granular role-based access control across
                  all modules.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* System Modules Overview */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-emerald-600" />
              System Modules Overview
            </CardTitle>
            <CardDescription>
              Core capabilities currently active in MANTIS v2.0.0.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SYSTEM_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.title}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex items-start gap-3"
                  >
                    <div className="p-2 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                        {mod.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Version History Overview */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-blue-600" />
              Version History Overview
            </CardTitle>
            <CardDescription>
              Summary of previous releases and key feature milestones.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {VERSION_HISTORY.map((release) => (
              <div
                key={release.version}
                className={`rounded-xl border p-5 space-y-3 ${
                  release.isCurrent
                    ? "border-emerald-300 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-lg font-bold text-slate-900 dark:text-white">
                      {release.version}
                    </span>
                    <Badge
                      className={
                        release.isCurrent
                          ? "bg-emerald-600 text-white hover:bg-emerald-600"
                          : "bg-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      }
                    >
                      {release.label}
                    </Badge>
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    {release.date}
                  </span>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {release.summary}
                </p>

                <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600 dark:text-slate-400">
                  {release.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="flex items-center justify-between pt-2">
          <Link href="/help">
            <Button variant="ghost" className="text-emerald-700 dark:text-emerald-400">
              View Help &amp; Guides →
            </Button>
          </Link>
          <div className="block sm:hidden">
            <Link href="/dashboard">
              <Button variant="outline">Back to Dashboard</Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
