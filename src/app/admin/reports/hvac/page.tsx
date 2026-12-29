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

export default async function HvacReportPage(props: {
  searchParams: Promise<{
    property?: string;
    unit?: string;
    serviceType?: string;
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
  const unitFilter = sp.unit || "all";
  const serviceTypeFilter = sp.serviceType || "all";
  const statusFilter = sp.status || "all";
  const startFilter = sp.start || "";
  const endFilter = sp.end || "";

  const supabaseAdmin = createAdminClient();

  let logsQuery = supabaseAdmin
    .from("hvac_service_logs")
    .select("*")
    .order("service_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (propertyFilter !== "all") logsQuery = logsQuery.eq("property_id", propertyFilter);
  if (unitFilter !== "all") logsQuery = logsQuery.eq("unit_id", unitFilter);
  if (serviceTypeFilter !== "all") logsQuery = logsQuery.eq("service_type", serviceTypeFilter);
  if (statusFilter !== "all") logsQuery = logsQuery.eq("status", statusFilter);
  if (startFilter) logsQuery = logsQuery.gte("service_date", startFilter);
  if (endFilter) logsQuery = logsQuery.lte("service_date", endFilter);

  const [
    { data: propertiesData },
    { data: unitsData },
    { data: logsData },
    { data: profilesData },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("hvac_units")
      .select("id, property_id, unit_code, unit_name, location_room")
      .order("unit_code"),
    logsQuery.limit(1000),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const properties = propertiesData || [];
  const units = unitsData || [];
  const logs = logsData || [];
  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const unitMap = new Map(units.map((u) => [u.id, u]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const distinctServiceTypes = Array.from(
    new Set(logs.map((l) => l.service_type).filter(Boolean) as string[])
  ).sort();

  const totalCost = logs.reduce((sum, l) => sum + (Number(l.cost) || 0), 0);
  const completedCount = logs.filter((l) => l.status === "Completed").length;
  const refrigerantTotal = logs.reduce(
    (sum, l) => sum + (Number(l.refrigerant_added_kg) || 0),
    0
  );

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
    unitFilter !== "all" ? `Unit: ${unitMap.get(unitFilter)?.unit_code || unitFilter}` : null,
    serviceTypeFilter !== "all" ? `Service: ${serviceTypeFilter}` : null,
    statusFilter !== "all" ? `Status: ${statusFilter}` : null,
    startFilter || endFilter
      ? `Dates: ${startFilter || "Start"} to ${endFilter || "Present"}`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const excelData = logs.map((l) => {
    const unit = unitMap.get(l.unit_id);
    return {
      "Service Date": l.service_date || "",
      Unit: unit ? `${unit.unit_code} - ${unit.unit_name}` : "Unknown",
      Property: propertyMap.get(l.property_id) || "N/A",
      "Service Type": l.service_type || "",
      "Supply Temp (°C)": l.supply_temp_c ?? "",
      "Ambient Temp (°C)": l.ambient_temp_c ?? "",
      "Refrigerant (kg)": l.refrigerant_added_kg ?? "",
      Filter: l.filter_condition || "",
      Coil: l.coil_condition || "",
      Drain: l.drain_line_status || "",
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
    "Unit",
    "Property",
    "Service",
    "Supply/Amb",
    "Filter/Coil/Drain",
    "Cost",
    "Performed By",
    "Next Due",
    "Status",
  ];
  const pdfRows = logs.map((l) => {
    const unit = unitMap.get(l.unit_id);
    return [
      formatDate(l.service_date),
      unit ? `${unit.unit_code}` : "—",
      propertyMap.get(l.property_id) || "N/A",
      l.service_type || "",
      `${l.supply_temp_c ?? "—"} / ${l.ambient_temp_c ?? "—"}°C`,
      `${l.filter_condition || "—"} / ${l.coil_condition || "—"} / ${l.drain_line_status || "—"}`,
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

  const visibleUnits =
    propertyFilter === "all"
      ? units
      : units.filter((u) => u.property_id === propertyFilter);

  const hasFilters =
    propertyFilter !== "all" ||
    unitFilter !== "all" ||
    serviceTypeFilter !== "all" ||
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
            <Label className="text-xs">HVAC Unit</Label>
            <select
              name="unit"
              defaultValue={unitFilter}
              className={`${selectClassName} min-w-[170px]`}
            >
              <option value="all">All Units</option>
              {visibleUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.unit_code} — {u.unit_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Service Type</Label>
            <select
              name="serviceType"
              defaultValue={serviceTypeFilter}
              className={selectClassName}
            >
              <option value="all">All Types</option>
              {Array.from(
                new Set([
                  "Cleaning",
                  "Repair",
                  "Preventive Maintenance",
                  "Refrigerant Recharge",
                  "Inspection",
                  ...distinctServiceTypes,
                ])
              ).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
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
              href="/admin/reports/hvac"
              className="h-9 px-4 flex items-center justify-center bg-slate-100 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="shrink-0">
          <ExportButtons
            filename="MANTIS_HVAC_Maintenance"
            pdfTitle="MANTIS HVAC Maintenance Report"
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
            <CardDescription>Total Service Logs</CardDescription>
            <CardTitle className="text-2xl">{logs.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Completed</CardDescription>
            <CardTitle className="text-2xl">{completedCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Refrigerant Added</CardDescription>
            <CardTitle className="text-2xl">
              {refrigerantTotal.toFixed(2)}{" "}
              <span className="text-sm font-normal text-muted-foreground">kg</span>
            </CardTitle>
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
          <CardTitle>HVAC Service Records</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service Date</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Supply / Amb</TableHead>
                <TableHead>Filter / Coil / Drain</TableHead>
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
                    No HVAC maintenance logs match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((l) => {
                  const unit = unitMap.get(l.unit_id);
                  return (
                    <TableRow key={l.id}>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDate(l.service_date)}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="font-medium">{unit?.unit_name || "Unknown"}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {unit?.unit_code || "—"}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {propertyMap.get(l.property_id) || "N/A"}
                      </TableCell>
                      <TableCell className="text-sm">{l.service_type || "—"}</TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {l.supply_temp_c ?? "—"}°C / {l.ambient_temp_c ?? "—"}°C
                      </TableCell>
                      <TableCell className="text-xs">
                        {l.filter_condition || "—"} / {l.coil_condition || "—"} /{" "}
                        {l.drain_line_status || "—"}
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
