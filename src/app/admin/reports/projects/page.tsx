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

const selectClassName =
  "flex h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950";

export default async function ProjectsReportPage(props: {
  searchParams: Promise<{
    property?: string;
    category?: string;
    status?: string;
    priority?: string;
    start?: string;
    end?: string;
  }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const sp = await props.searchParams;
  const propertyFilter = sp.property || "all";
  const categoryFilter = sp.category || "all";
  const statusFilter = sp.status || "all";
  const priorityFilter = sp.priority || "all";
  const startFilter = sp.start || "";
  const endFilter = sp.end || "";

  const supabaseAdmin = createAdminClient();

  let projectsQuery = supabaseAdmin
    .from("projects")
    .select("*")
    .order("created_at", { ascending: false });

  if (propertyFilter !== "all") projectsQuery = projectsQuery.eq("property_id", propertyFilter);
  if (categoryFilter !== "all") projectsQuery = projectsQuery.eq("category", categoryFilter);
  if (statusFilter !== "all") projectsQuery = projectsQuery.eq("status", statusFilter);
  if (priorityFilter !== "all") projectsQuery = projectsQuery.eq("priority", priorityFilter);
  if (startFilter) projectsQuery = projectsQuery.gte("start_date", startFilter);
  if (endFilter) projectsQuery = projectsQuery.lte("target_end_date", endFilter);

  const [
    { data: projectsData },
    { data: milestonesData },
    { data: propertiesData },
    { data: profilesData },
    { data: categoriesData },
  ] = await Promise.all([
    projectsQuery.limit(500),
    supabaseAdmin.from("project_milestones").select("project_id, status"),
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
    supabaseAdmin.from("project_categories").select("name").order("name"),
  ]);

  const projects = projectsData || [];
  const properties = propertiesData || [];
  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const milestoneCounts = new Map<string, { total: number; done: number }>();
  for (const m of milestonesData || []) {
    const entry = milestoneCounts.get(m.project_id) || { total: 0, done: 0 };
    entry.total += 1;
    if (m.status === "Completed") entry.done += 1;
    milestoneCounts.set(m.project_id, entry);
  }

  const totalBudget = projects.reduce((s, p) => s + (Number(p.budget) || 0), 0);
  const totalActual = projects.reduce(
    (s, p) => s + (Number(p.actual_cost) || 0),
    0
  );
  const variance = totalBudget - totalActual;

  const formatMoney = (v: number) =>
    v.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const formatDate = (d: string | null) => {
    if (!d) return "—";
    try {
      return format(new Date(d), "MMM d, yyyy");
    } catch {
      return d.slice(0, 10);
    }
  };

  const filterSummary = [
    `Property: ${
      propertyFilter === "all" ? "All" : propertyMap.get(propertyFilter) || propertyFilter
    }`,
    categoryFilter !== "all" ? `Category: ${categoryFilter}` : null,
    statusFilter !== "all" ? `Status: ${statusFilter}` : null,
    priorityFilter !== "all" ? `Priority: ${priorityFilter}` : null,
    startFilter || endFilter
      ? `Dates: ${startFilter || "Start"} to ${endFilter || "Present"}`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const excelData = projects.map((p) => {
    const ms = milestoneCounts.get(p.id) || { total: 0, done: 0 };
    const b = Number(p.budget) || 0;
    const a = Number(p.actual_cost) || 0;
    return {
      Code: p.project_code,
      Project: p.project_name,
      Property: p.property_id
        ? propertyMap.get(p.property_id) || "N/A"
        : "Company-Wide",
      Category: p.category || "",
      Manager: p.manager_id
        ? profileMap.get(p.manager_id) || "Unassigned"
        : "Unassigned",
      "Start Date": p.start_date || "",
      "Target End": p.target_end_date || "",
      Milestones: `${ms.done}/${ms.total}`,
      "Progress (%)": Number(p.progress) || 0,
      Budget: b,
      "Actual Cost": a,
      Variance: b - a,
      Priority: p.priority || "",
      Status: p.status || "",
    };
  });

  const pdfColumns = [
    "Code",
    "Project",
    "Property",
    "Category",
    "Manager",
    "Progress",
    "Budget",
    "Actual",
    "Variance",
    "Status",
  ];
  const pdfRows = projects.map((p) => {
    const b = Number(p.budget) || 0;
    const a = Number(p.actual_cost) || 0;
    return [
      p.project_code,
      p.project_name,
      p.property_id
        ? propertyMap.get(p.property_id) || "N/A"
        : "Company-Wide",
      p.category || "",
      p.manager_id ? profileMap.get(p.manager_id) || "Unassigned" : "Unassigned",
      `${Number(p.progress) || 0}%`,
      formatMoney(b),
      formatMoney(a),
      formatMoney(b - a),
      p.status || "",
    ];
  });

  const categoryOptions = Array.from(
    new Set([
      ...(categoriesData || []).map((c) => c.name),
      ...projects.map((p) => p.category).filter(Boolean),
    ])
  ).sort();

  const hasFilters =
    propertyFilter !== "all" ||
    categoryFilter !== "all" ||
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    Boolean(startFilter) ||
    Boolean(endFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">
        <form className="flex flex-wrap items-end gap-3 w-full">
          <div className="space-y-1">
            <Label className="text-xs">Property</Label>
            <select
              name="property"
              defaultValue={propertyFilter}
              className={`${selectClassName} min-w-[150px]`}
            >
              <option value="all">All Properties</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.property_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Category</Label>
            <select
              name="category"
              defaultValue={categoryFilter}
              className={selectClassName}
            >
              <option value="all">All Categories</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Priority</Label>
            <select
              name="priority"
              defaultValue={priorityFilter}
              className={selectClassName}
            >
              <option value="all">All Priorities</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Critical">Critical</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Status</Label>
            <select
              name="status"
              defaultValue={statusFilter}
              className={selectClassName}
            >
              <option value="all">All Statuses</option>
              <option value="Planning">Planning</option>
              <option value="In Progress">In Progress</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Start From</Label>
            <Input type="date" name="start" defaultValue={startFilter} className="h-9" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Target By</Label>
            <Input type="date" name="end" defaultValue={endFilter} className="h-9" />
          </div>

          <button
            type="submit"
            className="h-9 px-4 bg-slate-900 text-white rounded-md text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            Filter
          </button>

          {hasFilters && (
            <Link
              href="/admin/reports/projects"
              className="h-9 px-4 flex items-center justify-center bg-slate-100 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="shrink-0">
          <ExportButtons
            filename="MANTIS_Projects_Report"
            pdfTitle="MANTIS Project Management Report"
            pdfColumns={pdfColumns}
            pdfRows={pdfRows}
            excelData={excelData}
            filterSummary={filterSummary}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Projects</CardDescription>
            <CardTitle className="text-2xl">{projects.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Budget</CardDescription>
            <CardTitle className="text-xl">{formatMoney(totalBudget)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Actual Cost</CardDescription>
            <CardTitle className="text-xl">{formatMoney(totalActual)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Budget Variance</CardDescription>
            <CardTitle
              className={`text-xl ${
                variance < 0 ? "text-red-600" : "text-emerald-600"
              }`}
            >
              {formatMoney(variance)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Project Report Records</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead className="min-w-[170px]">Project</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Timeline</TableHead>
                <TableHead className="text-center">Milestones</TableHead>
                <TableHead className="text-right">Progress</TableHead>
                <TableHead className="text-right">Budget</TableHead>
                <TableHead className="text-right">Actual</TableHead>
                <TableHead className="text-right">Variance</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={12}
                    className="text-center text-slate-500 py-8"
                  >
                    No projects match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                projects.map((p) => {
                  const ms = milestoneCounts.get(p.id) || { total: 0, done: 0 };
                  const b = Number(p.budget) || 0;
                  const a = Number(p.actual_cost) || 0;
                  const v = b - a;
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                        {p.project_code}
                      </TableCell>
                      <TableCell className="font-medium text-sm">
                        {p.project_name}
                      </TableCell>
                      <TableCell className="text-sm">
                        {p.property_id
                          ? propertyMap.get(p.property_id) || "N/A"
                          : "Company-Wide"}
                      </TableCell>
                      <TableCell className="text-sm">{p.category || "—"}</TableCell>
                      <TableCell className="text-sm">
                        {p.manager_id
                          ? profileMap.get(p.manager_id) || "Unassigned"
                          : "Unassigned"}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        <div>{formatDate(p.start_date)}</div>
                        <div className="text-muted-foreground">
                          to {formatDate(p.target_end_date)}
                        </div>
                      </TableCell>
                      <TableCell className="text-center text-sm tabular-nums">
                        {ms.done}/{ms.total}
                      </TableCell>
                      <TableCell className="text-right text-sm font-semibold tabular-nums">
                        {Number(p.progress) || 0}%
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums whitespace-nowrap">
                        {formatMoney(b)}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums whitespace-nowrap">
                        {formatMoney(a)}
                      </TableCell>
                      <TableCell
                        className={`text-right text-sm font-semibold tabular-nums whitespace-nowrap ${
                          v < 0 ? "text-red-600" : "text-emerald-600"
                        }`}
                      >
                        {formatMoney(v)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{p.status}</Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
