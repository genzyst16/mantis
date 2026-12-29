import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Hammer,
  MapPin,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default function HelpPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-8 mt-4 sm:mt-0">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
              <BookOpen className="h-8 w-8 text-emerald-600" />
              Help &amp; Guides
            </h1>
            <p className="text-slate-500 mt-2">
              Learn how to navigate and use MANTIS v2.0.0 effectively.
            </p>
          </div>
          <Link href="/dashboard">
            <Button variant="outline" className="hidden sm:flex">
              Back to Dashboard
            </Button>
          </Link>
        </div>

        {/* Content */}
        <div className="space-y-4">
          <details className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm open:shadow-md transition-all">
            <summary className="flex items-center gap-3 p-5 font-bold text-lg cursor-pointer text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50 list-none [&::-webkit-details-marker]:hidden">
              <div className="bg-emerald-100 text-emerald-700 p-2 rounded-lg">
                <MapPin className="h-5 w-5" />
              </div>
              How to Perform an Inspection
              <span className="ml-auto transition-transform group-open:rotate-180">▼</span>
            </summary>
            <div className="p-5 pt-0 text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800">
              <ol className="list-decimal pl-5 space-y-2 mt-3 text-sm sm:text-base">
                <li>Go to your <strong>Dashboard</strong> on your mobile device.</li>
                <li>Tap on the large <strong>Scan QR Code</strong> button at the top.</li>
                <li>Point your camera at the QR code located at the checkpoint.</li>
                <li>Fill out all mandatory checks. If you encounter any defects, tap <strong>&ldquo;Log Defect&rdquo;</strong> to create a corrective task.</li>
                <li>Tap <strong>Submit Report</strong> at the bottom of the page when done.</li>
              </ol>
            </div>
          </details>

          <details className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm open:shadow-md transition-all">
            <summary className="flex items-center gap-3 p-5 font-bold text-lg cursor-pointer text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50 list-none [&::-webkit-details-marker]:hidden">
              <div className="bg-amber-100 text-amber-700 p-2 rounded-lg">
                <Wrench className="h-5 w-5" />
              </div>
              Managing Tasks, Photos &amp; History
              <span className="ml-auto transition-transform group-open:rotate-180">▼</span>
            </summary>
            <div className="p-5 pt-0 text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800">
              <ul className="list-disc pl-5 space-y-2 mt-3 text-sm sm:text-base">
                <li><strong>Assigned &amp; Unassigned:</strong> View assigned tasks under <em>My Tasks</em> or claim open tasks via <strong>Take Task</strong>.</li>
                <li><strong>Endorsing Tasks:</strong> Use the Endorse action inside task details to hand off work to another listed personnel member.</li>
                <li><strong>Completion Photos:</strong> Completing a task requires uploading a <strong>minimum of 3 photos and a maximum of 6 photos</strong> as verification evidence.</li>
                <li><strong>Automatic History Transfer:</strong> Once marked <strong>Completed</strong>, tasks move out of the active Dashboard queue directly into <strong>History</strong> (<code>/dashboard/history</code>).</li>
              </ul>
            </div>
          </details>

          <details className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm open:shadow-md transition-all">
            <summary className="flex items-center gap-3 p-5 font-bold text-lg cursor-pointer text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50 list-none [&::-webkit-details-marker]:hidden">
              <div className="bg-blue-100 text-blue-700 p-2 rounded-lg">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              Daily Room Checklists &amp; Clearing Findings
              <span className="ml-auto transition-transform group-open:rotate-180">▼</span>
            </summary>
            <div className="p-5 pt-0 text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800">
              <ul className="list-disc pl-5 space-y-2 mt-3 text-sm sm:text-base">
                <li>Personnel see only the rooms belonging to their assigned properties under the <strong>Rooms</strong> tab (<code>/dashboard/room-checklist</code>).</li>
                <li>Record whether the room was used, mark each inspection item (configured under <strong>Categories → Inspection Items Setup</strong>), and enter a reason when flagging an issue.</li>
                <li>If a room had a <strong>Needs Attention</strong> status from a previous day, you must clear and resolve the prior finding first before submitting the current day&rsquo;s check.</li>
                <li>Every submission and resolution is preserved in the per-room daily audit history.</li>
              </ul>
            </div>
          </details>

          <details className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm open:shadow-md transition-all">
            <summary className="flex items-center gap-3 p-5 font-bold text-lg cursor-pointer text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50 list-none [&::-webkit-details-marker]:hidden">
              <div className="bg-cyan-100 text-cyan-700 p-2 rounded-lg">
                <ClipboardList className="h-5 w-5" />
              </div>
              Job Orders &amp; Acumatica ERP Portal
              <span className="ml-auto transition-transform group-open:rotate-180">▼</span>
            </summary>
            <div className="p-5 pt-0 text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800">
              <ul className="list-disc pl-5 space-y-2 mt-3 text-sm sm:text-base">
                <li>Requestors file and track only their own requests through the <strong>Job Orders Portal</strong> (<code>/job-orders</code>), which supports <strong>Acumatica ERP SSO</strong> and iframe embedding.</li>
                <li>Administrators dispatch, update statuses, and review full per-order history under <code>/admin/job-orders</code>.</li>
                <li>Job order categories are managed under <strong>Categories → Job Order Categories</strong>.</li>
              </ul>
            </div>
          </details>

          <details className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm open:shadow-md transition-all">
            <summary className="flex items-center gap-3 p-5 font-bold text-lg cursor-pointer text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50 list-none [&::-webkit-details-marker]:hidden">
              <div className="bg-orange-100 text-orange-700 p-2 rounded-lg">
                <Hammer className="h-5 w-5" />
              </div>
              Utilities, HVAC, Repairs &amp; Projects
              <span className="ml-auto transition-transform group-open:rotate-180">▼</span>
            </summary>
            <div className="p-5 pt-0 text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800">
              <ul className="list-disc pl-5 space-y-2 mt-3 text-sm sm:text-base">
                <li><strong>Utilities:</strong> Track Electricity and Water meter outlets per property with starting readings, 3-phase multipliers, occupancy rate %, actual consumption, % change, and meter photos.</li>
                <li><strong>HVAC Management:</strong> Manage HVAC units (including bulk add) and log cleaning/service checks with supply/ambient temps, refrigerant added, and next due dates.</li>
                <li><strong>Repairs &amp; Maintenance:</strong> Log repairs and preventive maintenance directly per equipment item with parts used and costs.</li>
                <li><strong>Projects:</strong> Plan renovations and upgrades with milestones (auto-calculating progress %), budgets vs. actual spend, activity notes, and configurable Project Categories.</li>
              </ul>
            </div>
          </details>

          <details className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm open:shadow-md transition-all">
            <summary className="flex items-center gap-3 p-5 font-bold text-lg cursor-pointer text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50 list-none [&::-webkit-details-marker]:hidden">
              <div className="bg-indigo-100 text-indigo-700 p-2 rounded-lg">
                <BarChart3 className="h-5 w-5" />
              </div>
              Reports Suite, Insights &amp; Custom Designer
              <span className="ml-auto transition-transform group-open:rotate-180">▼</span>
            </summary>
            <div className="p-5 pt-0 text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800">
              <ul className="list-disc pl-5 space-y-2 mt-3 text-sm sm:text-base">
                <li><strong>Insights Tab:</strong> View KPI cards and 8 interactive graphs filtered by property and date range (<code>/admin/reports/insights</code>).</li>
                <li><strong>Module Reports:</strong> Access filtered reports for Inspections, Tasks, Equipment, Equipment History, Job Orders, Utilities, HVAC Maintenance, Projects, Repairs &amp; Maintenance, Rooms Daily, and Properties.</li>
                <li><strong>Custom Reports Designer:</strong> Pick any data source, choose and reorder columns, apply filters/sorting, save reusable templates, and export tailored datasets (<code>/admin/reports/custom</code>).</li>
                <li><strong>Report Stamps:</strong> Every screen and PDF/Excel export automatically displays the generation timestamp, logged-in user name, and active filter summary.</li>
              </ul>
            </div>
          </details>

          <details className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm open:shadow-md transition-all">
            <summary className="flex items-center gap-3 p-5 font-bold text-lg cursor-pointer text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50 list-none [&::-webkit-details-marker]:hidden">
              <div className="bg-purple-100 text-purple-700 p-2 rounded-lg">
                <ShieldAlert className="h-5 w-5" />
              </div>
              Administrator Guides (RBAC, Categories &amp; Sidebar)
              <span className="ml-auto transition-transform group-open:rotate-180">▼</span>
            </summary>
            <div className="p-5 pt-0 text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800">
              <ul className="list-disc pl-5 space-y-2 mt-3 text-sm sm:text-base">
                <li><strong>Roles &amp; Permissions (RBAC):</strong> Configure 42 granular permissions grouped by module under <code>/admin/roles</code>, including per-module Select All / Clear toggles.</li>
                <li><strong>Categories Setup:</strong> Manage Equipment Categories, Job Order Categories, Project Categories, and Room Inspection Items under <code>/admin/categories</code>.</li>
                <li><strong>Sidebar Settings:</strong> Customize admin sidebar groups, rename sections, and drag or move pages between groups under <code>/admin/settings/sidebar</code>.</li>
              </ul>
            </div>
          </details>
        </div>

        <div className="flex items-center justify-between pt-2">
          <Link href="/about">
            <Button variant="ghost" className="text-blue-600 dark:text-blue-400">
              View System Documentation &amp; Changelog →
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
