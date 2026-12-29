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

export default async function JobOrdersReportPage(props: {
  searchParams: Promise<{
    property?: string;
    status?: string;
    priority?: string;
    category?: string;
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
  const statusFilter = sp.status || "all";
  const priorityFilter = sp.priority || "all";
  const categoryFilter = sp.category || "all";
  const startFilter = sp.start || "";
  const endFilter = sp.end || "";

  const supabaseAdmin = createAdminClient();

  let query = supabaseAdmin
    .from("job_orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (propertyFilter !== "all") query = query.eq("property_id", propertyFilter);
  if (statusFilter !== "all") query = query.eq("status", statusFilter);
  if (priorityFilter !== "all") query = query.eq("priority", priorityFilter);
  if (categoryFilter !== "all") query = query.eq("category_id", categoryFilter);
  if (startFilter) query = query.gte("created_at", `${startFilter}T00:00:00.000Z`);
  if (endFilter) query = query.lte("created_at", `${endFilter}T23:59:59.999Z`);

  const [
    { data: ordersData },
    { data: propertiesData },
    { data: categoriesData },
    { data: profilesData },
  ] = await Promise.all([
    query.limit(1000),
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("job_order_categories")
      .select("id, name")
      .order("name"),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const orders = ordersData || [];
  const properties = propertiesData || [];
  const categories = categoriesData || [];
  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const openCount = orders.filter(
    (o) => !["Completed", "Closed", "Cancelled"].includes(o.status || "")
  ).length;
  const completedCount = orders.filter(
    (o) => o.status === "Completed" || o.status === "Closed"
  ).length;
  const urgentCount = orders.filter(
    (o) => o.priority === "Urgent" || o.priority === "Critical" || o.priority === "High"
  ).length;

  const filterSummary = [
    `Property: ${
      propertyFilter === "all" ? "All" : propertyMap.get(propertyFilter) || propertyFilter
    }`,
    statusFilter !== "all" ? `Status: ${statusFilter}` : null,
    priorityFilter !== "all" ? `Priority: ${priorityFilter}` : null,
    categoryFilter !== "all"
      ? `Category: ${categoryMap.get(categoryFilter) || categoryFilter}`
      : null,
    startFilter || endFilter
      ? `Dates: ${startFilter || "Start"} to ${endFilter || "Present"}`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const formatDate = (d: string | null) => {
    if (!d) return "—";
    try {
      return format(new Date(d), "MMM d, yyyy");
    } catch {
      return d.slice(0, 10);
    }
  };

  const excelData = orders.map((o) => ({
    "Ref #": o.reference_number || "—",
    Title: o.title || "",
    Category: o.category_id ? categoryMap.get(o.category_id) || "N/A" : "N/A",
    Property: o.property_id ? propertyMap.get(o.property_id) || "N/A" : "N/A",
    Location: o.location_area || "",
    Priority: o.priority || "",
    Status: o.status || "",
    "Requested By": o.requested_by
      ? profileMap.get(o.requested_by) || "Unknown"
      : "Unknown",
    "Assigned To": o.assigned_to
      ? profileMap.get(o.assigned_to) || "Unassigned"
      : "Unassigned",
    "Due Date": o.due_date || "",
    "Created At": formatDate(o.created_at),
    "Completed At": formatDate(o.completed_at),
  }));

  const pdfColumns = [
    "Ref #",
    "Title",
    "Category",
    "Property",
    "Priority",
    "Status",
    "Requested By",
    "Assigned To",
    "Created",
  ];
  const pdfRows = orders.map((o) => [
    o.reference_number || "—",
    o.title || "",
    o.category_id ? categoryMap.get(o.category_id) || "N/A" : "N/A",
    o.property_id ? propertyMap.get(o.property_id) || "N/A" : "N/A",
    o.priority || "",
    o.status || "",
    o.requested_by ? profileMap.get(o.requested_by) || "Unknown" : "Unknown",
    o.assigned_to ? profileMap.get(o.assigned_to) || "Unassigned" : "Unassigned",
    formatDate(o.created_at),
  ]);

  const hasFilters =
    propertyFilter !== "all" ||
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    categoryFilter !== "all" ||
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
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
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
              <option value="Urgent">Urgent</option>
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
              <option value="Open">Open</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Closed">Closed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">From Date</Label>
            <Input type="date" name="start" defaultValue={startFilter} className="h-9" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">To Date</Label>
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
              href="/admin/reports/job-orders"
              className="h-9 px-4 flex items-center justify-center bg-slate-100 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="shrink-0">
          <ExportButtons
            filename="MANTIS_Job_Orders"
            pdfTitle="MANTIS Job Orders Report"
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
            <CardDescription>Total Job Orders</CardDescription>
            <CardTitle className="text-2xl">{orders.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open / In Progress</CardDescription>
            <CardTitle className="text-2xl">{openCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Completed / Closed</CardDescription>
            <CardTitle className="text-2xl">{completedCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>High / Urgent</CardDescription>
            <CardTitle className="text-2xl">{urgentCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Job Order Records</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ref #</TableHead>
                <TableHead className="min-w-[180px]">Title</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Requested By</TableHead>
                <TableHead>Assigned To</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={9}
                    className="text-center text-slate-500 py-8"
                  >
                    No job orders match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                      {o.reference_number || "—"}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{o.title}</div>
                      {o.location_area && (
                        <div className="text-xs text-muted-foreground">
                          {o.location_area}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {o.category_id ? categoryMap.get(o.category_id) || "N/A" : "N/A"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {o.property_id ? propertyMap.get(o.property_id) || "N/A" : "N/A"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{o.priority || "—"}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{o.status || "—"}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {o.requested_by ? profileMap.get(o.requested_by) || "Unknown" : "Unknown"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {o.assigned_to ? (
                        profileMap.get(o.assigned_to) || "Unassigned"
                      ) : (
                        <span className="italic text-muted-foreground">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {formatDate(o.created_at)}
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
