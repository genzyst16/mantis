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

export default async function RepairsMaintenanceReportPage(props: {
  searchParams: Promise<{
    property?: string;
    equipment?: string;
    recordType?: string;
    status?: string;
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
  const equipmentFilter = sp.equipment || "all";
  const recordTypeFilter = sp.recordType || "all";
  const statusFilter = sp.status || "all";
  const startFilter = sp.start || "";
  const endFilter = sp.end || "";

  const supabaseAdmin = createAdminClient();

  let logsQuery = supabaseAdmin
    .from("equipment_maintenance_logs")
    .select("*")
    .order("service_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (propertyFilter !== "all") logsQuery = logsQuery.eq("property_id", propertyFilter);
  if (equipmentFilter !== "all") logsQuery = logsQuery.eq("equipment_id", equipmentFilter);
  if (recordTypeFilter !== "all") logsQuery = logsQuery.eq("record_type", recordTypeFilter);
  if (statusFilter !== "all") logsQuery = logsQuery.eq("status", statusFilter);
  if (startFilter) logsQuery = logsQuery.gte("service_date", startFilter);
  if (endFilter) logsQuery = logsQuery.lte("service_date", endFilter);

  const [
    { data: propertiesData },
    { data: equipmentData },
    { data: logsData },
    { data: profilesData },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("equipment")
      .select("id, property_id, equipment_code, equipment_name")
      .order("equipment_name"),
    logsQuery.limit(1000),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const properties = propertiesData || [];
  const equipmentList = equipmentData || [];
  const logs = logsData || [];
  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const equipmentMap = new Map(equipmentList.map((e) => [e.id, e]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const totalCost = logs.reduce((sum, l) => sum + (Number(l.cost) || 0), 0);
  const repairCount = logs.filter((l) =>
    (l.record_type || "").toLowerCase().includes("repair")
  ).length;
  const pmCount = logs.filter(
    (l) => !(l.record_type || "").toLowerCase().includes("repair")
  ).length;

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
    equipmentFilter !== "all"
      ? `Equipment: ${equipmentMap.get(equipmentFilter)?.equipment_name || equipmentFilter}`
      : null,
    recordTypeFilter !== "all" ? `Type: ${recordTypeFilter}` : null,
    statusFilter !== "all" ? `Status: ${statusFilter}` : null,
    startFilter || endFilter
      ? `Dates: ${startFilter || "Start"} to ${endFilter || "Present"}`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const excelData = logs.map((l) => {
    const eq = equipmentMap.get(l.equipment_id);
    return {
      "Service Date": l.service_date || "",
      Property: propertyMap.get(l.property_id) || "N/A",
      Equipment: eq ? `${eq.equipment_code} - ${eq.equipment_name}` : "Unknown",
      "Record Type": l.record_type || "",
      Title: l.title || "",
      "Parts Used": l.parts_used || "",
      Cost: Number(l.cost) || 0,
      "Performed By":
        l.performed_by_name ||
        (l.performed_by_user_id ? profileMap.get(l.performed_by_user_id) : null) ||
        "Unknown",
      "Next Due": l.next_due_date || "",
      Status: l.status || "",
    };
  });

  const pdfColumns = [
    "Date",
    "Property",
    "Equipment",
    "Type",
    "Title",
    "Parts Used",
    "Cost",
    "Performed By",
    "Next Due",
    "Status",
  ];
  const pdfRows = logs.map((l) => {
    const eq = equipmentMap.get(l.equipment_id);
    return [
      formatDate(l.service_date),
      propertyMap.get(l.property_id) || "N/A",
      eq ? `${eq.equipment_code} ${eq.equipment_name}` : "Unknown",
      l.record_type || "",
      l.title || "",
      l.parts_used || "—",
      (Number(l.cost) || 0).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      l.performed_by_name ||
        (l.performed_by_user_id ? profileMap.get(l.performed_by_user_id) : null) ||
        "Unknown",
      formatDate(l.next_due_date),
      l.status || "",
    ];
  });

  const visibleEquipment =
    propertyFilter === "all"
      ? equipmentList
      : equipmentList.filter((e) => e.property_id === propertyFilter);

  const hasFilters =
    propertyFilter !== "all" ||
    equipmentFilter !== "all" ||
    recordTypeFilter !== "all" ||
    statusFilter !== "all" ||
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
            <Label className="text-xs">Equipment</Label>
            <select
              name="equipment"
              defaultValue={equipmentFilter}
              className={`${selectClassName} min-w-[180px]`}
            >
              <option value="all">All Equipment</option>
              {visibleEquipment.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.equipment_code} — {e.equipment_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Record Type</Label>
            <select
              name="recordType"
              defaultValue={recordTypeFilter}
              className={selectClassName}
            >
              <option value="all">All Types</option>
              <option value="Repair">Repair</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Preventive Maintenance">Preventive Maintenance</option>
              <option value="Inspection">Inspection</option>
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
              <option value="Completed">Completed</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Scheduled">Scheduled</option>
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
              href="/admin/reports/repairs-maintenance"
              className="h-9 px-4 flex items-center justify-center bg-slate-100 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="shrink-0">
          <ExportButtons
            filename="MANTIS_Repairs_Maintenance"
            pdfTitle="MANTIS Repairs & Maintenance Report"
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
            <CardDescription>Total Logs</CardDescription>
            <CardTitle className="text-2xl">{logs.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Repairs</CardDescription>
            <CardTitle className="text-2xl">{repairCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Maintenance / PM</CardDescription>
            <CardTitle className="text-2xl">{pmCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Cost</CardDescription>
            <CardTitle className="text-xl">
              {totalCost.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Repairs & Maintenance Records</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service Date</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Equipment</TableHead>
                <TableHead>Record Type</TableHead>
                <TableHead className="min-w-[180px]">Title</TableHead>
                <TableHead>Parts Used</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Performed By</TableHead>
                <TableHead>Next Due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="text-center text-slate-500 py-8"
                  >
                    No repairs or maintenance logs match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((l) => {
                  const eq = equipmentMap.get(l.equipment_id);
                  return (
                    <TableRow key={l.id}>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDate(l.service_date)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {propertyMap.get(l.property_id) || "N/A"}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="font-medium">{eq?.equipment_name || "Unknown"}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {eq?.equipment_code || "—"}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{l.record_type || "—"}</TableCell>
                      <TableCell className="text-sm font-medium">{l.title}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {l.parts_used || "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums whitespace-nowrap">
                        {(Number(l.cost) || 0).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </TableCell>
                      <TableCell className="text-sm">
                        {l.performed_by_name ||
                          (l.performed_by_user_id
                            ? profileMap.get(l.performed_by_user_id)
                            : null) ||
                          "Unknown"}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDate(l.next_due_date)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{l.status || "—"}</Badge>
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
