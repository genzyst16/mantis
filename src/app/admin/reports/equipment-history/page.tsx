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

interface EquipmentHistoryRow {
  id: string;
  eventDate: string;
  eventType: "Inspection" | "Maintenance" | "HVAC";
  propertyName: string;
  equipmentCode: string;
  equipmentName: string;
  summary: string;
  status: string;
  performedBy: string;
  cost: number | null;
}

const selectClassName =
  "flex h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950";

export default async function EquipmentHistoryReportPage(props: {
  searchParams: Promise<{
    property?: string;
    equipment?: string;
    type?: string;
    start?: string;
    end?: string;
  }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const searchParams = await props.searchParams;
  const propertyFilter = searchParams.property || "all";
  const equipmentFilter = searchParams.equipment || "all";
  const typeFilter = searchParams.type || "all";
  const startFilter = searchParams.start || "";
  const endFilter = searchParams.end || "";

  const supabaseAdmin = createAdminClient();

  const [
    { data: propertiesData },
    { data: equipmentData },
    { data: checkpointsData },
    { data: hvacUnitsData },
    { data: inspectionsData },
    { data: maintenanceData },
    { data: hvacLogsData },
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
    supabaseAdmin
      .from("checkpoints")
      .select("id, equipment_id, checkpoint_name")
      .not("equipment_id", "is", null),
    supabaseAdmin
      .from("hvac_units")
      .select("id, equipment_id, unit_code, unit_name")
      .not("equipment_id", "is", null),
    supabaseAdmin
      .from("inspection_reports")
      .select(
        "id, reference_number, checkpoint_id, property_id, user_id, verification_status, remarks, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(1000),
    supabaseAdmin
      .from("equipment_maintenance_logs")
      .select(
        "id, equipment_id, property_id, record_type, title, description, cost, status, performed_by_user_id, performed_by_name, service_date, created_at"
      )
      .order("service_date", { ascending: false })
      .limit(1000),
    supabaseAdmin
      .from("hvac_service_logs")
      .select(
        "id, unit_id, property_id, service_type, findings, cost, status, performed_by_user_id, performed_by_name, service_date, created_at"
      )
      .order("service_date", { ascending: false })
      .limit(1000),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const properties = propertiesData || [];
  const equipmentList = equipmentData || [];
  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const equipmentMap = new Map(equipmentList.map((e) => [e.id, e]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );
  const checkpointMap = new Map(
    (checkpointsData || []).map((c) => [c.id, c])
  );
  const hvacUnitMap = new Map((hvacUnitsData || []).map((u) => [u.id, u]));

  const rows: EquipmentHistoryRow[] = [];

  for (const ins of inspectionsData || []) {
    const cp = checkpointMap.get(ins.checkpoint_id);
    if (!cp?.equipment_id) continue;
    const eq = equipmentMap.get(cp.equipment_id);
    if (!eq) continue;
    if (propertyFilter !== "all" && ins.property_id !== propertyFilter) continue;
    if (equipmentFilter !== "all" && eq.id !== equipmentFilter) continue;
    if (typeFilter !== "all" && typeFilter !== "Inspection") continue;
    const dateKey = (ins.created_at || "").slice(0, 10);
    if (startFilter && dateKey < startFilter) continue;
    if (endFilter && dateKey > endFilter) continue;

    rows.push({
      id: `ins-${ins.id}`,
      eventDate: ins.created_at,
      eventType: "Inspection",
      propertyName: propertyMap.get(ins.property_id) || "N/A",
      equipmentCode: eq.equipment_code || "—",
      equipmentName: eq.equipment_name || "Unknown",
      summary: `${ins.reference_number || "Inspection"} — ${
        cp.checkpoint_name || "Checkpoint"
      }${ins.remarks ? `: ${ins.remarks}` : ""}`,
      status: ins.verification_status || "Unknown",
      performedBy: profileMap.get(ins.user_id) || "Unknown",
      cost: null,
    });
  }

  for (const m of maintenanceData || []) {
    const eq = equipmentMap.get(m.equipment_id);
    if (!eq) continue;
    if (propertyFilter !== "all" && m.property_id !== propertyFilter) continue;
    if (equipmentFilter !== "all" && eq.id !== equipmentFilter) continue;
    if (typeFilter !== "all" && typeFilter !== "Maintenance") continue;
    const rawDate = m.service_date || m.created_at || "";
    const dateKey = rawDate.slice(0, 10);
    if (startFilter && dateKey < startFilter) continue;
    if (endFilter && dateKey > endFilter) continue;

    rows.push({
      id: `mnt-${m.id}`,
      eventDate: rawDate,
      eventType: "Maintenance",
      propertyName: propertyMap.get(m.property_id) || "N/A",
      equipmentCode: eq.equipment_code || "—",
      equipmentName: eq.equipment_name || "Unknown",
      summary: `${m.record_type || "Service"}: ${m.title || "Untitled"}${
        m.description ? ` — ${m.description}` : ""
      }`,
      status: m.status || "Completed",
      performedBy:
        m.performed_by_name ||
        (m.performed_by_user_id ? profileMap.get(m.performed_by_user_id) : null) ||
        "Unknown",
      cost: Number(m.cost) || 0,
    });
  }

  for (const log of hvacLogsData || []) {
    const unit = hvacUnitMap.get(log.unit_id);
    if (!unit?.equipment_id) continue;
    const eq = equipmentMap.get(unit.equipment_id);
    if (!eq) continue;
    if (propertyFilter !== "all" && log.property_id !== propertyFilter) continue;
    if (equipmentFilter !== "all" && eq.id !== equipmentFilter) continue;
    if (typeFilter !== "all" && typeFilter !== "HVAC") continue;
    const rawDate = log.service_date || log.created_at || "";
    const dateKey = rawDate.slice(0, 10);
    if (startFilter && dateKey < startFilter) continue;
    if (endFilter && dateKey > endFilter) continue;

    rows.push({
      id: `hvac-${log.id}`,
      eventDate: rawDate,
      eventType: "HVAC",
      propertyName: propertyMap.get(log.property_id) || "N/A",
      equipmentCode: eq.equipment_code || "—",
      equipmentName: eq.equipment_name || "Unknown",
      summary: `${log.service_type || "HVAC Service"} (${
        unit.unit_code || unit.unit_name
      })${log.findings ? ` — ${log.findings}` : ""}`,
      status: log.status || "Completed",
      performedBy:
        log.performed_by_name ||
        (log.performed_by_user_id
          ? profileMap.get(log.performed_by_user_id)
          : null) ||
        "Unknown",
      cost: Number(log.cost) || 0,
    });
  }

  rows.sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  const inspectionCount = rows.filter((r) => r.eventType === "Inspection").length;
  const maintenanceCount = rows.filter((r) => r.eventType === "Maintenance").length;
  const hvacCount = rows.filter((r) => r.eventType === "HVAC").length;
  const totalCost = rows.reduce((sum, r) => sum + (r.cost || 0), 0);

  const visibleEquipmentOptions =
    propertyFilter === "all"
      ? equipmentList
      : equipmentList.filter((e) => e.property_id === propertyFilter);

  const formatDate = (d: string) => {
    try {
      return format(new Date(d), "MMM d, yyyy");
    } catch {
      return d.slice(0, 10);
    }
  };

  const filterParts = [
    `Property: ${
      propertyFilter === "all" ? "All" : propertyMap.get(propertyFilter) || propertyFilter
    }`,
    `Equipment: ${
      equipmentFilter === "all"
        ? "All"
        : equipmentMap.get(equipmentFilter)?.equipment_name || equipmentFilter
    }`,
    typeFilter !== "all" ? `Type: ${typeFilter}` : null,
    startFilter || endFilter
      ? `Dates: ${startFilter || "Start"} to ${endFilter || "Present"}`
      : null,
  ].filter(Boolean);
  const filterSummary = filterParts.join(" | ");

  const excelData = rows.map((r) => ({
    Date: formatDate(r.eventDate),
    Type: r.eventType,
    Property: r.propertyName,
    "Equipment Code": r.equipmentCode,
    Equipment: r.equipmentName,
    Summary: r.summary,
    Status: r.status,
    "Performed By": r.performedBy,
    Cost: r.cost !== null ? r.cost : "",
  }));

  const pdfColumns = [
    "Date",
    "Type",
    "Property",
    "Equipment",
    "Summary",
    "Status",
    "Performed By",
    "Cost",
  ];
  const pdfRows = rows.map((r) => [
    formatDate(r.eventDate),
    r.eventType,
    r.propertyName,
    `${r.equipmentCode} ${r.equipmentName}`,
    r.summary,
    r.status,
    r.performedBy,
    r.cost !== null ? r.cost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—",
  ]);

  const hasFilters =
    propertyFilter !== "all" ||
    equipmentFilter !== "all" ||
    typeFilter !== "all" ||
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
              className={`${selectClassName} min-w-[160px]`}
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
              className={`${selectClassName} min-w-[200px]`}
            >
              <option value="all">All Equipment</option>
              {visibleEquipmentOptions.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.equipment_code} — {e.equipment_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Event Type</Label>
            <select
              name="type"
              defaultValue={typeFilter}
              className={selectClassName}
            >
              <option value="all">All Types</option>
              <option value="Inspection">Inspections</option>
              <option value="Maintenance">Repairs & Maintenance</option>
              <option value="HVAC">HVAC Service</option>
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
              href="/admin/reports/equipment-history"
              className="h-9 px-4 flex items-center justify-center bg-slate-100 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="shrink-0">
          <ExportButtons
            filename="MANTIS_Equipment_History"
            pdfTitle="MANTIS Equipment History Report"
            pdfColumns={pdfColumns}
            pdfRows={pdfRows}
            excelData={excelData}
            filterSummary={filterSummary}
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Records</CardDescription>
            <CardTitle className="text-2xl">{rows.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Inspections</CardDescription>
            <CardTitle className="text-2xl">{inspectionCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Maintenance Logs</CardDescription>
            <CardTitle className="text-2xl">{maintenanceCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>HVAC Services</CardDescription>
            <CardTitle className="text-2xl">{hvacCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Service Cost</CardDescription>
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
          <CardTitle>Equipment History Timeline</CardTitle>
          <CardDescription>
            Unified inspection, repairs/maintenance, and linked HVAC service logs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Equipment</TableHead>
                <TableHead className="min-w-[240px]">Summary</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Performed By</TableHead>
                <TableHead className="text-right">Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="text-center text-slate-500 py-8"
                  >
                    No equipment history records match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap text-sm">
                      {formatDate(row.eventDate)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          row.eventType === "Inspection"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : row.eventType === "HVAC"
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        }
                      >
                        {row.eventType}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">{row.propertyName}</TableCell>
                    <TableCell className="text-sm">
                      <div className="font-medium">{row.equipmentName}</div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {row.equipmentCode}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-slate-600 dark:text-slate-300">
                      {row.summary}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{row.status}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{row.performedBy}</TableCell>
                    <TableCell className="text-right text-sm whitespace-nowrap">
                      {row.cost !== null
                        ? row.cost.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        : "—"}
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
