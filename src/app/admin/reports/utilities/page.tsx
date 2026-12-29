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

export default async function UtilitiesReportPage(props: {
  searchParams: Promise<{
    property?: string;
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

  const sp = await props.searchParams;
  const propertyFilter = sp.property || "all";
  const typeFilter = sp.type || "all";
  const startFilter = sp.start || "";
  const endFilter = sp.end || "";

  const supabaseAdmin = createAdminClient();

  let readingsQuery = supabaseAdmin
    .from("utility_readings")
    .select("*")
    .order("recorded_at", { ascending: false });

  if (propertyFilter !== "all") {
    readingsQuery = readingsQuery.eq("property_id", propertyFilter);
  }
  if (startFilter) {
    readingsQuery = readingsQuery.gte("recorded_at", `${startFilter}T00:00:00.000Z`);
  }
  if (endFilter) {
    readingsQuery = readingsQuery.lte("recorded_at", `${endFilter}T23:59:59.999Z`);
  }

  const [
    { data: propertiesData },
    { data: outletsData },
    { data: readingsData },
    { data: profilesData },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("utility_outlets")
      .select("id, property_id, utility_type, outlet_name, meter_number, unit"),
    readingsQuery.limit(1500),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const properties = propertiesData || [];
  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const outletMap = new Map((outletsData || []).map((o) => [o.id, o]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const rows = (readingsData || [])
    .map((r) => {
      const outlet = outletMap.get(r.outlet_id);
      const utilityType = outlet?.utility_type || "Unknown";
      const actualConsumption = Number(r.actual_consumption ?? r.consumption ?? 0);
      return {
        id: r.id,
        recordedAt: r.recorded_at,
        propertyName: propertyMap.get(r.property_id) || "N/A",
        outletName: outlet?.outlet_name || "Unknown",
        meterNumber: outlet?.meter_number || "—",
        utilityType,
        unit: outlet?.unit || (utilityType.toLowerCase().includes("water") ? "m³" : "kWh"),
        previousReading: Number(r.previous_reading ?? 0),
        currentReading: Number(r.current_reading ?? 0),
        multiplier: Number(r.multiplier ?? 1),
        actualConsumption,
        occupancyRate:
          r.occupancy_rate !== null && r.occupancy_rate !== undefined
            ? Number(r.occupancy_rate)
            : null,
        recordedBy: r.recorded_by
          ? profileMap.get(r.recorded_by) || "Unknown"
          : "Unknown",
      };
    })
    .filter((row) => {
      if (typeFilter === "all") return true;
      return row.utilityType.toLowerCase().includes(typeFilter.toLowerCase());
    });

  const totalElectricity = rows
    .filter((r) => r.utilityType.toLowerCase().includes("electr"))
    .reduce((sum, r) => sum + r.actualConsumption, 0);
  const totalWater = rows
    .filter((r) => r.utilityType.toLowerCase().includes("water"))
    .reduce((sum, r) => sum + r.actualConsumption, 0);

  const formatDateTime = (d: string) => {
    try {
      return format(new Date(d), "MMM d, yyyy h:mm a");
    } catch {
      return d.slice(0, 16);
    }
  };

  const filterSummary = [
    `Property: ${
      propertyFilter === "all" ? "All" : propertyMap.get(propertyFilter) || propertyFilter
    }`,
    typeFilter !== "all" ? `Utility: ${typeFilter}` : null,
    startFilter || endFilter
      ? `Dates: ${startFilter || "Start"} to ${endFilter || "Present"}`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const excelData = rows.map((r) => ({
    "Recorded At": formatDateTime(r.recordedAt),
    Property: r.propertyName,
    Outlet: r.outletName,
    "Meter #": r.meterNumber,
    Type: r.utilityType,
    "Prev Reading": r.previousReading,
    "Curr Reading": r.currentReading,
    Multiplier: r.multiplier,
    "Actual Consumption": r.actualConsumption,
    Unit: r.unit,
    "Occupancy (%)": r.occupancyRate !== null ? r.occupancyRate : "",
    "Recorded By": r.recordedBy,
  }));

  const pdfColumns = [
    "Recorded At",
    "Property",
    "Outlet",
    "Type",
    "Prev",
    "Curr",
    "Mult.",
    "Actual",
    "Occ %",
    "Recorded By",
  ];
  const pdfRows = rows.map((r) => [
    formatDateTime(r.recordedAt),
    r.propertyName,
    r.outletName,
    r.utilityType,
    r.previousReading,
    r.currentReading,
    r.multiplier,
    `${r.actualConsumption} ${r.unit}`,
    r.occupancyRate !== null ? `${r.occupancyRate}%` : "—",
    r.recordedBy,
  ]);

  const hasFilters =
    propertyFilter !== "all" ||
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
            <Label className="text-xs">Utility Type</Label>
            <select
              name="type"
              defaultValue={typeFilter}
              className={selectClassName}
            >
              <option value="all">All Utilities</option>
              <option value="Electricity">Electricity</option>
              <option value="Water">Water</option>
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
              href="/admin/reports/utilities"
              className="h-9 px-4 flex items-center justify-center bg-slate-100 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="shrink-0">
          <ExportButtons
            filename="MANTIS_Utilities_Report"
            pdfTitle="MANTIS Utilities Consumption Report"
            pdfColumns={pdfColumns}
            pdfRows={pdfRows}
            excelData={excelData}
            filterSummary={filterSummary}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Readings</CardDescription>
            <CardTitle className="text-2xl">{rows.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Electricity</CardDescription>
            <CardTitle className="text-2xl">
              {totalElectricity.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}{" "}
              <span className="text-sm font-normal text-muted-foreground">kWh</span>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Water</CardDescription>
            <CardTitle className="text-2xl">
              {totalWater.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}{" "}
              <span className="text-sm font-normal text-muted-foreground">m³</span>
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Utility Readings</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Recorded At</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Outlet</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Prev</TableHead>
                <TableHead className="text-right">Curr</TableHead>
                <TableHead className="text-right">Mult.</TableHead>
                <TableHead className="text-right">Actual Cons.</TableHead>
                <TableHead className="text-right">Occupancy</TableHead>
                <TableHead>Recorded By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="text-center text-slate-500 py-8"
                  >
                    No utility readings match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-sm whitespace-nowrap">
                      {formatDateTime(r.recordedAt)}
                    </TableCell>
                    <TableCell className="text-sm">{r.propertyName}</TableCell>
                    <TableCell className="text-sm">
                      <div className="font-medium">{r.outletName}</div>
                      {r.meterNumber !== "—" && (
                        <div className="text-xs text-muted-foreground font-mono">
                          {r.meterNumber}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          r.utilityType.toLowerCase().includes("electr")
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                            : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                        }
                      >
                        {r.utilityType}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {r.previousReading.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {r.currentReading.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {r.multiplier}x
                    </TableCell>
                    <TableCell className="text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                      {r.actualConsumption.toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })}{" "}
                      {r.unit}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {r.occupancyRate !== null ? `${r.occupancyRate}%` : "—"}
                    </TableCell>
                    <TableCell className="text-sm">{r.recordedBy}</TableCell>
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
