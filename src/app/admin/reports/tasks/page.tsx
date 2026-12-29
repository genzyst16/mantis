import Link from "next/link";
import { format } from "date-fns";
import { ExportButtons } from "@/components/ExportButtons";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function getPhotoCount(task: {
  completion_photo_urls?: unknown;
  completion_photo_url?: string | null;
}): number {
  if (Array.isArray(task.completion_photo_urls) && task.completion_photo_urls.length > 0) {
    return task.completion_photo_urls.length;
  }
  return task.completion_photo_url ? 1 : 0;
}

function formatDateSafe(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  try {
    return format(new Date(value), withTime ? "MMM d, yyyy h:mm a" : "MMM d, yyyy");
  } catch {
    return String(value).slice(0, 10);
  }
}

function getStatusBadge(status: string) {
  switch (status) {
    case "Unassigned":
      return <Badge variant="secondary">{status}</Badge>;
    case "Assigned":
      return <Badge className="bg-blue-500 hover:bg-blue-600 text-white">{status}</Badge>;
    case "On-going":
      return <Badge className="bg-amber-500 hover:bg-amber-600 text-white">{status}</Badge>;
    case "Paused":
      return <Badge className="bg-slate-400 hover:bg-slate-500 text-white">{status}</Badge>;
    case "Endorsed":
      return <Badge className="bg-indigo-500 hover:bg-indigo-600 text-white">{status}</Badge>;
    case "Pending":
      return <Badge className="bg-orange-500 hover:bg-orange-600 text-white">{status}</Badge>;
    case "Completed":
      return <Badge className="bg-emerald-500 hover:bg-emerald-600 text-white">{status}</Badge>;
    case "Closed":
      return <Badge className="bg-red-600 hover:bg-red-700 text-white">{status}</Badge>;
    default:
      return <Badge variant="outline">{status || "—"}</Badge>;
  }
}

function getSeverityBadge(severity: string | null | undefined) {
  switch (severity) {
    case "Critical":
      return <Badge variant="destructive">{severity}</Badge>;
    case "High":
      return <Badge className="bg-orange-500 hover:bg-orange-600 text-white">{severity}</Badge>;
    case "Medium":
      return <Badge className="bg-amber-500 hover:bg-amber-600 text-white">{severity}</Badge>;
    case "Low":
      return <Badge className="bg-emerald-500 hover:bg-emerald-600 text-white">{severity}</Badge>;
    default:
      return <Badge variant="secondary">{severity || "—"}</Badge>;
  }
}

export default async function AdminTasksReportPage(props: {
  searchParams: Promise<{
    property?: string;
    start?: string;
    end?: string;
    dueStart?: string;
    dueEnd?: string;
    status?: string;
    severity?: string;
  }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const searchParams = await props.searchParams;
  const propertyFilter = searchParams.property || "all";
  const startFilter = searchParams.start || "";
  const endFilter = searchParams.end || "";
  const dueStartFilter = searchParams.dueStart || "";
  const dueEndFilter = searchParams.dueEnd || "";
  const statusFilter = searchParams.status || "all";
  const severityFilter = searchParams.severity || "all";

  const supabaseAdmin = createAdminClient();

  let query = supabaseAdmin
    .from("corrective_actions")
    .select(
      "id, finding_description, severity, action_required, status, due_date, assigned_user_id, property_id, created_by, created_at, completed_at, completion_remarks, completion_photo_url, completion_photo_urls"
    )
    .order("created_at", { ascending: false });

  if (propertyFilter !== "all") {
    query = query.eq("property_id", propertyFilter);
  }
  if (statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }
  if (severityFilter !== "all") {
    query = query.eq("severity", severityFilter);
  }

  // Created Date Range (timestamptz)
  if (startFilter) {
    query = query.gte("created_at", `${startFilter}T00:00:00.000Z`);
  }
  if (endFilter) {
    query = query.lte("created_at", `${endFilter}T23:59:59.999Z`);
  }

  // Due Date Range (date column YYYY-MM-DD)
  if (dueStartFilter) {
    query = query.gte("due_date", dueStartFilter);
  }
  if (dueEndFilter) {
    query = query.lte("due_date", dueEndFilter);
  }

  const [{ data: rawTasks }, { data: properties }, { data: personnel }] =
    await Promise.all([
      query.limit(500),
      supabaseAdmin
        .from("properties")
        .select("id, property_name")
        .eq("is_active", true)
        .order("property_name"),
      supabaseAdmin.from("profiles").select("id, full_name, email"),
    ]);

  const personnelMap = new Map(
    (personnel || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );
  const propertyMap = new Map(
    (properties || []).map((p) => [p.id, p.property_name])
  );

  const tasks = (rawTasks || []).map((t) => ({
    ...t,
    property_name: t.property_id ? propertyMap.get(t.property_id) || "N/A" : "N/A",
    owner_name: t.created_by ? personnelMap.get(t.created_by) || "Unknown" : "System",
    assignee_name: t.assigned_user_id
      ? personnelMap.get(t.assigned_user_id) || "Unknown"
      : null,
    photo_count: getPhotoCount(t),
  }));

  const openCount = tasks.filter(
    (t) => t.status !== "Completed" && t.status !== "Closed"
  ).length;
  const completedCount = tasks.filter(
    (t) => t.status === "Completed" || t.status === "Closed"
  ).length;
  const highSeverityCount = tasks.filter(
    (t) => t.severity === "Critical" || t.severity === "High"
  ).length;

  const filterSummary = [
    `Property: ${
      propertyFilter === "all" ? "All" : propertyMap.get(propertyFilter) || propertyFilter
    }`,
    statusFilter !== "all" ? `Status: ${statusFilter}` : null,
    severityFilter !== "all" ? `Severity: ${severityFilter}` : null,
    startFilter || endFilter
      ? `Created: ${startFilter || "Start"} to ${endFilter || "Present"}`
      : null,
    dueStartFilter || dueEndFilter
      ? `Due: ${dueStartFilter || "Start"} to ${dueEndFilter || "Any"}`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const excelData = tasks.map((t) => ({
    Task: t.finding_description || "",
    "Action Required": t.action_required || "",
    Property: t.property_name,
    Owner: t.owner_name,
    Assignee: t.assignee_name || "Unassigned",
    Severity: t.severity || "—",
    Status: t.status || "—",
    "Due Date": t.due_date ? formatDateSafe(t.due_date) : "None",
    Photos: t.photo_count,
    Completed: t.completed_at ? formatDateSafe(t.completed_at, true) : "—",
    "Completion Remarks": t.completion_remarks || "",
    Created: formatDateSafe(t.created_at, true),
  }));

  const pdfColumns = [
    "Task",
    "Property",
    "Owner",
    "Assignee",
    "Severity",
    "Status",
    "Due Date",
    "Photos",
    "Completed",
    "Created",
  ];
  const pdfRows = tasks.map((t) => [
    t.action_required
      ? `${t.finding_description || ""}\n(${t.action_required})`
      : t.finding_description || "",
    t.property_name,
    t.owner_name,
    t.assignee_name || "Unassigned",
    t.severity || "—",
    t.status || "—",
    t.due_date ? formatDateSafe(t.due_date) : "None",
    t.photo_count,
    t.completed_at ? formatDateSafe(t.completed_at) : "—",
    formatDateSafe(t.created_at),
  ]);

  const hasFilters =
    Boolean(startFilter) ||
    Boolean(endFilter) ||
    Boolean(dueStartFilter) ||
    Boolean(dueEndFilter) ||
    statusFilter !== "all" ||
    severityFilter !== "all";

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-end gap-4">
        {/* Filters Form */}
        <form className="flex flex-wrap items-end gap-3 w-full">
          <input type="hidden" name="property" value={propertyFilter} />

          <div className="space-y-1">
            <Label className="text-xs">Status</Label>
            <select
              name="status"
              defaultValue={statusFilter}
              className="flex h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Statuses</option>
              <option value="Unassigned">Unassigned</option>
              <option value="Assigned">Assigned</option>
              <option value="On-going">On-going</option>
              <option value="Paused">Paused</option>
              <option value="Endorsed">Endorsed</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Severity</Label>
            <select
              name="severity"
              defaultValue={severityFilter}
              className="flex h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Created (From)</Label>
            <Input
              type="date"
              name="start"
              defaultValue={startFilter}
              className="h-9 w-36"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Created (To)</Label>
            <Input
              type="date"
              name="end"
              defaultValue={endFilter}
              className="h-9 w-36"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Due (From)</Label>
            <Input
              type="date"
              name="dueStart"
              defaultValue={dueStartFilter}
              className="h-9 w-36"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Due (To)</Label>
            <Input
              type="date"
              name="dueEnd"
              defaultValue={dueEndFilter}
              className="h-9 w-36"
            />
          </div>

          <button
            type="submit"
            className="h-9 px-4 bg-slate-900 text-white rounded-md text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            Filter
          </button>

          {hasFilters && (
            <Link
              href={`/admin/reports/tasks?property=${propertyFilter}`}
              className="h-9 px-4 flex items-center justify-center bg-slate-100 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="shrink-0">
          <ExportButtons
            filename="MANTIS_Tasks_Report"
            pdfTitle="MANTIS Tasks Report"
            pdfColumns={pdfColumns}
            pdfRows={pdfRows}
            excelData={excelData}
            filterSummary={filterSummary}
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Tasks</CardDescription>
            <CardTitle className="text-2xl">{tasks.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Tasks</CardDescription>
            <CardTitle className="text-2xl text-amber-600">{openCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Completed / Closed</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">
              {completedCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Critical / High</CardDescription>
            <CardTitle className="text-2xl text-red-600">
              {highSeverityCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Property Tabs */}
      <div className="flex space-x-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-px">
        <Link
          href={`/admin/reports/tasks?property=all&start=${startFilter}&end=${endFilter}&dueStart=${dueStartFilter}&dueEnd=${dueEndFilter}&status=${statusFilter}&severity=${severityFilter}`}
          className={`px-4 py-2 text-sm font-medium whitespace-nowrap ${
            propertyFilter === "all"
              ? "border-b-2 border-emerald-600 text-emerald-600"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          All Properties
        </Link>
        {properties?.map((p) => (
          <Link
            key={p.id}
            href={`/admin/reports/tasks?property=${p.id}&start=${startFilter}&end=${endFilter}&dueStart=${dueStartFilter}&dueEnd=${dueEndFilter}&status=${statusFilter}&severity=${severityFilter}`}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap ${
              propertyFilter === p.id
                ? "border-b-2 border-emerald-600 text-emerald-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {p.property_name}
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filtered Tasks</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[220px]">Task</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Assignee</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-center">Photos</TableHead>
                <TableHead className="min-w-[160px]">Completed</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tasks.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="text-center text-slate-500 py-8"
                  >
                    No tasks found matching your filters.
                  </TableCell>
                </TableRow>
              ) : (
                tasks.map((task) => (
                  <TableRow key={task.id}>
                    <TableCell>
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {task.finding_description || "—"}
                      </p>
                      {task.action_required && (
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {task.action_required}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {task.property_name}
                    </TableCell>
                    <TableCell className="text-sm">
                      {task.owner_name}
                    </TableCell>
                    <TableCell className="text-sm">
                      {task.assignee_name || (
                        <span className="italic text-slate-400">
                          Unassigned
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{getSeverityBadge(task.severity)}</TableCell>
                    <TableCell>{getStatusBadge(task.status)}</TableCell>
                    <TableCell className="text-slate-500 text-sm whitespace-nowrap">
                      {task.due_date ? formatDateSafe(task.due_date) : "None"}
                    </TableCell>
                    <TableCell className="text-center text-sm tabular-nums">
                      {task.photo_count > 0 ? (
                        <Badge variant="outline">{task.photo_count}</Badge>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {task.completed_at ? (
                        <div>
                          <div className="whitespace-nowrap">
                            {formatDateSafe(task.completed_at)}
                          </div>
                          {task.completion_remarks && (
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                              {task.completion_remarks}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-slate-500 text-sm whitespace-nowrap">
                      {formatDateSafe(task.created_at)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
