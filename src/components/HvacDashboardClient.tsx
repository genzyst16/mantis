"use client";

import { useMemo, useState } from "react";
import { differenceInCalendarDays, format } from "date-fns";
import {
  AlertTriangle,
  CalendarClock,
  DollarSign,
  Search,
  Trash2,
  Wind,
  Wrench,
} from "lucide-react";
import { deleteHvacServiceLog, deleteHvacUnit } from "@/app/admin/hvac/actions";
import { ExportButtons } from "@/components/ExportButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  HVAC_STATUSES,
  HVAC_TYPES,
  HvacUnitModal,
  type HvacPersonnelOption,
  type HvacPropertyOption,
  type HvacServiceLogItem,
  type HvacUnitItem,
  type HvacUnitStatus,
} from "./HvacUnitModal";
import { BulkAddHvacUnitsModal } from "./BulkAddHvacUnitsModal";
import { HvacUnitHistoryModal } from "./HvacUnitHistoryModal";
import { LogHvacServiceModal } from "./LogHvacServiceModal";

function getUnitStatusBadge(status: HvacUnitStatus) {
  switch (status) {
    case "Operational":
      return (
        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          Operational
        </Badge>
      );
    case "Needs Cleaning":
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          Needs Cleaning
        </Badge>
      );
    case "Under Repair":
      return (
        <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300">
          Under Repair
        </Badge>
      );
    case "Out of Service":
      return <Badge variant="destructive">Out of Service</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

function getDueState(nextDue: string | null): {
  kind: "overdue" | "soon" | "ok" | "unset";
  label: string;
  days: number | null;
} {
  if (!nextDue) return { kind: "unset", label: "Not scheduled", days: null };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${nextDue}T00:00:00`);
  const diff = differenceInCalendarDays(due, today);
  if (diff < 0) {
    return {
      kind: "overdue",
      label: `${Math.abs(diff)}d overdue`,
      days: diff,
    };
  }
  if (diff <= 14) {
    return {
      kind: "soon",
      label: diff === 0 ? "Due today" : `In ${diff}d`,
      days: diff,
    };
  }
  return { kind: "ok", label: `In ${diff}d`, days: diff };
}

export function HvacDashboardClient({
  properties,
  units,
  logs,
  personnelOptions,
}: {
  properties: HvacPropertyOption[];
  units: HvacUnitItem[];
  logs: HvacServiceLogItem[];
  personnelOptions: HvacPersonnelOption[];
}) {
  const [selectedPropertyId, setSelectedPropertyId] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dueOnly, setDueOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingUnitId, setDeletingUnitId] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  const needle = searchQuery.trim().toLowerCase();

  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      if (selectedPropertyId !== "all" && u.property_id !== selectedPropertyId) {
        return false;
      }
      if (typeFilter !== "all" && u.hvac_type !== typeFilter) return false;
      if (statusFilter !== "all" && u.status !== statusFilter) return false;
      if (dueOnly) {
        const due = getDueState(u.next_service_due);
        if (due.kind !== "overdue" && due.kind !== "soon") return false;
      }
      if (needle) {
        const hay = [
          u.unit_code,
          u.unit_name,
          u.location_room || "",
          u.property_name,
          u.brand || "",
          u.model || "",
          u.serial_number || "",
          u.hvac_type,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [units, selectedPropertyId, typeFilter, statusFilter, dueOnly, needle]);

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (selectedPropertyId !== "all" && l.property_id !== selectedPropertyId) {
        return false;
      }
      if (needle) {
        const hay = [
          l.unit_code,
          l.unit_name,
          l.property_name,
          l.service_type,
          l.technician_display,
          l.findings || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [logs, selectedPropertyId, needle]);

  const logsByUnit = useMemo(() => {
    const map = new Map<string, HvacServiceLogItem[]>();
    for (const log of logs) {
      const arr = map.get(log.unit_id) || [];
      arr.push(log);
      map.set(log.unit_id, arr);
    }
    return map;
  }, [logs]);

  const scheduledUnits = useMemo(() => {
    return [...filteredUnits].sort((a, b) => {
      if (!a.next_service_due && !b.next_service_due) return 0;
      if (!a.next_service_due) return 1;
      if (!b.next_service_due) return -1;
      return a.next_service_due.localeCompare(b.next_service_due);
    });
  }, [filteredUnits]);

  const kpiStats = useMemo(() => {
    const operationalCount = filteredUnits.filter((u) => u.status === "Operational").length;
    const dueSoonOrOverdue = filteredUnits.filter((u) => {
      if (u.status === "Decommissioned") return false;
      const due = getDueState(u.next_service_due);
      return due.kind === "overdue" || due.kind === "soon";
    }).length;
    const downCount = filteredUnits.filter(
      (u) => u.status === "Under Repair" || u.status === "Out of Service"
    ).length;
    const totalServiceCost = filteredLogs.reduce((sum, l) => sum + (l.cost ?? 0), 0);

    return {
      totalUnits: filteredUnits.length,
      operationalCount,
      dueSoonOrOverdue,
      downCount,
      totalServiceCost,
    };
  }, [filteredUnits, filteredLogs]);

  const handleDeleteUnit = async (unit: HvacUnitItem) => {
    if (
      !confirm(
        `Delete HVAC unit "${unit.unit_name}" (${unit.unit_code}) and all its service logs?`
      )
    ) {
      return;
    }
    setDeletingUnitId(unit.id);
    const res = await deleteHvacUnit(unit.id);
    setDeletingUnitId(null);
    if (res && "error" in res && res.error) alert(res.error);
  };

  const handleDeleteLog = async (logId: string) => {
    if (!confirm("Delete this service log? This cannot be undone.")) return;
    setDeletingLogId(logId);
    const res = await deleteHvacServiceLog(logId);
    setDeletingLogId(null);
    if (res && "error" in res && res.error) alert(res.error);
  };

  // Exports
  const excelData = filteredUnits.map((u) => ({
    "Unit Code": u.unit_code,
    "Unit Name": u.unit_name,
    Property: u.property_name,
    "Room / Location": u.location_room || "",
    Type: u.hvac_type,
    Brand: u.brand || "",
    Model: u.model || "",
    "Serial #": u.serial_number || "",
    Capacity: u.cooling_capacity || "",
    Refrigerant: u.refrigerant_type || "",
    "Interval (days)": u.cleaning_interval_days,
    "Last Service": u.last_service_date || "",
    "Next Service Due": u.next_service_due || "",
    Status: u.status,
    "Total Services": u.service_count,
    "Total Cost": u.total_service_cost,
  }));

  const pdfColumns = ["Code", "Unit", "Property", "Type", "Capacity", "Next Due", "Status"];
  const pdfRows = filteredUnits.map((u) => [
    u.unit_code,
    u.unit_name,
    u.property_name,
    u.hvac_type,
    u.cooling_capacity || "—",
    u.next_service_due
      ? format(new Date(`${u.next_service_due}T00:00:00`), "MMM d, yyyy")
      : "—",
    u.status,
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Wind className="h-7 w-7 text-sky-500" />
            HVAC Management
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Monitor air-conditioning and ventilation units, cleaning schedules, refrigerant usage, and service history across all properties.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BulkAddHvacUnitsModal
            properties={properties}
            defaultPropertyId={selectedPropertyId}
          />
          <HvacUnitModal
            mode="create"
            properties={properties}
            defaultPropertyId={selectedPropertyId}
          />
        </div>
      </div>

      {/* Property Filter Tabs */}
      <div className="flex space-x-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-px">
        <button
          type="button"
          onClick={() => setSelectedPropertyId("all")}
          className={`px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            selectedPropertyId === "all"
              ? "border-b-2 border-emerald-600 text-emerald-600"
              : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
          }`}
        >
          All Properties
        </button>
        {properties.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedPropertyId(p.id)}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              selectedPropertyId === p.id
                ? "border-b-2 border-emerald-600 text-emerald-600"
                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {p.property_name}
          </button>
        ))}
      </div>

      {/* Filters & Export */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, room, brand..."
              className="pl-8 h-9"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">All Types</option>
            {HVAC_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">All Statuses</option>
            {HVAC_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={dueOnly}
              onChange={(e) => setDueOnly(e.target.checked)}
              className="h-4 w-4 rounded border-input accent-amber-600"
            />
            Due / Overdue Only
          </label>
        </div>

        <ExportButtons
          filename="MANTIS_HVAC_Units"
          pdfTitle="MANTIS HVAC Management Report"
          pdfColumns={pdfColumns}
          pdfRows={pdfRows}
          excelData={excelData}
        />
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total HVAC Units</span>
              <Wind className="h-4 w-4 text-sky-500" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {kpiStats.totalUnits}
              <span className="ml-2 text-xs font-normal text-emerald-600">
                {kpiStats.operationalCount} operational
              </span>
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Overdue / Due Soon</span>
              <CalendarClock className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.dueSoonOrOverdue}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Under Repair / Down</span>
              <AlertTriangle className="h-4 w-4 text-rose-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.downCount}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Service Cost</span>
              <DollarSign className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {kpiStats.totalServiceCost.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Main Content Tabs */}
      <Tabs defaultValue="units" className="w-full space-y-4">
        <TabsList>
          <TabsTrigger value="units">HVAC Units</TabsTrigger>
          <TabsTrigger value="schedule">Cleaning &amp; Service Schedule</TabsTrigger>
          <TabsTrigger value="logs">Service Logs</TabsTrigger>
        </TabsList>

        {/* Tab 1: Units Registry */}
        <TabsContent value="units" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>HVAC Unit Registry</CardTitle>
              <CardDescription>
                All registered AC and ventilation units with capacity, refrigerant, and service dates.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Unit</TableHead>
                    <TableHead>Property / Room</TableHead>
                    <TableHead>Type / Capacity</TableHead>
                    <TableHead>Brand / Model</TableHead>
                    <TableHead>Last Service</TableHead>
                    <TableHead>Next Due</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUnits.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-slate-500 py-8">
                        No HVAC units found. Click &ldquo;Add HVAC Unit&rdquo; to register one.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUnits.map((unit) => {
                      const due = getDueState(unit.next_service_due);
                      const unitLogs = logsByUnit.get(unit.id) || [];

                      return (
                        <TableRow key={unit.id}>
                          <TableCell>
                            <div className="font-medium text-sm">{unit.unit_name}</div>
                            <div className="text-xs text-muted-foreground">{unit.unit_code}</div>
                          </TableCell>
                          <TableCell>
                            <div className="text-sm">{unit.property_name}</div>
                            {unit.location_room && (
                              <div className="text-xs text-muted-foreground">
                                {unit.location_room}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="text-sm">{unit.hvac_type}</div>
                            <div className="text-xs text-muted-foreground">
                              {[unit.cooling_capacity, unit.refrigerant_type]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {[unit.brand, unit.model].filter(Boolean).join(" ") || "—"}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            {unit.last_service_date
                              ? format(
                                  new Date(`${unit.last_service_date}T00:00:00`),
                                  "MMM d, yyyy"
                                )
                              : "Never"}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            {unit.next_service_due ? (
                              <div className="space-y-0.5">
                                <div>
                                  {format(
                                    new Date(`${unit.next_service_due}T00:00:00`),
                                    "MMM d, yyyy"
                                  )}
                                </div>
                                <Badge
                                  variant={
                                    due.kind === "overdue" ? "destructive" : "outline"
                                  }
                                  className={
                                    due.kind === "soon"
                                      ? "border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 text-[10px]"
                                      : due.kind === "ok"
                                        ? "border-emerald-200 text-emerald-700 text-[10px]"
                                        : "text-[10px]"
                                  }
                                >
                                  {due.label}
                                </Badge>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">Not set</span>
                            )}
                          </TableCell>
                          <TableCell>{getUnitStatusBadge(unit.status)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <LogHvacServiceModal
                                unit={unit}
                                personnelOptions={personnelOptions}
                              />
                              <HvacUnitHistoryModal
                                unit={unit}
                                logs={unitLogs}
                                onPreviewPhoto={(url, title) => setLightbox({ url, title })}
                              />
                              <HvacUnitModal
                                mode="edit"
                                properties={properties}
                                initialUnit={unit}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                                disabled={deletingUnitId === unit.id}
                                onClick={() => handleDeleteUnit(unit)}
                                title="Delete Unit"
                              >
                                <span className="sr-only">Delete</span>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Cleaning & Service Schedule */}
        <TabsContent value="schedule" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Cleaning &amp; Preventive Schedule</CardTitle>
              <CardDescription>
                Sorted with overdue and upcoming units first so teams can prioritize cleaning and servicing.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Due Status</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Property / Room</TableHead>
                    <TableHead>Interval</TableHead>
                    <TableHead>Last Service</TableHead>
                    <TableHead>Next Service Due</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scheduledUnits.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-slate-500 py-8">
                        No HVAC units match your filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    scheduledUnits.map((unit) => {
                      const due = getDueState(unit.next_service_due);
                      return (
                        <TableRow
                          key={unit.id}
                          className={
                            due.kind === "overdue"
                              ? "bg-red-50/40 dark:bg-red-950/15"
                              : due.kind === "soon"
                                ? "bg-amber-50/40 dark:bg-amber-950/15"
                                : undefined
                          }
                        >
                          <TableCell>
                            <Badge
                              variant={
                                due.kind === "overdue"
                                  ? "destructive"
                                  : due.kind === "ok"
                                    ? "outline"
                                    : "secondary"
                              }
                              className={
                                due.kind === "soon"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                  : undefined
                              }
                            >
                              {due.label}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-sm">{unit.unit_name}</div>
                            <div className="text-xs text-muted-foreground">{unit.unit_code}</div>
                          </TableCell>
                          <TableCell className="text-sm">
                            {unit.property_name}
                            {unit.location_room ? ` — ${unit.location_room}` : ""}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            Every {unit.cleaning_interval_days} days
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            {unit.last_service_date
                              ? format(
                                  new Date(`${unit.last_service_date}T00:00:00`),
                                  "MMM d, yyyy"
                                )
                              : "Never"}
                          </TableCell>
                          <TableCell className="text-xs font-medium whitespace-nowrap">
                            {unit.next_service_due
                              ? format(
                                  new Date(`${unit.next_service_due}T00:00:00`),
                                  "MMM d, yyyy"
                                )
                              : "—"}
                          </TableCell>
                          <TableCell>{getUnitStatusBadge(unit.status)}</TableCell>
                          <TableCell className="text-right">
                            <LogHvacServiceModal
                              unit={unit}
                              personnelOptions={personnelOptions}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: All Service Logs */}
        <TabsContent value="logs" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>HVAC Service Logs</CardTitle>
              <CardDescription>
                Complete log of cleaning, refrigerant top-ups, repairs, and checkups across all properties.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Service Type</TableHead>
                    <TableHead>Diagnostics</TableHead>
                    <TableHead>Technician</TableHead>
                    <TableHead>Cost</TableHead>
                    <TableHead>Photo</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-slate-500 py-8">
                        <Wrench className="h-6 w-6 mx-auto mb-2 opacity-40" />
                        No HVAC service logs recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {format(new Date(`${log.service_date}T00:00:00`), "MMM d, yyyy")}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{log.unit_name}</div>
                          <div className="text-xs text-muted-foreground">{log.unit_code}</div>
                        </TableCell>
                        <TableCell className="text-sm">{log.property_name}</TableCell>
                        <TableCell>
                          <div className="text-xs font-medium">{log.service_type}</div>
                          {log.findings && (
                            <div className="text-[11px] text-muted-foreground truncate max-w-[180px]">
                              {log.findings}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1 text-[11px]">
                            {log.supply_temp_c !== null && (
                              <span className="rounded bg-muted px-1.5 py-0.5">
                                {log.supply_temp_c}°C
                              </span>
                            )}
                            {log.psi_reading && (
                              <span className="rounded bg-muted px-1.5 py-0.5">
                                {log.psi_reading}
                              </span>
                            )}
                            {log.refrigerant_added_kg !== null && (
                              <span className="rounded bg-muted px-1.5 py-0.5">
                                +{log.refrigerant_added_kg} kg
                              </span>
                            )}
                            {log.filter_condition && (
                              <span className="rounded bg-muted px-1.5 py-0.5">
                                F: {log.filter_condition}
                              </span>
                            )}
                            {log.coil_condition && (
                              <span className="rounded bg-muted px-1.5 py-0.5">
                                C: {log.coil_condition}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">{log.technician_display}</TableCell>
                        <TableCell className="text-xs font-medium whitespace-nowrap">
                          {log.cost !== null ? log.cost.toFixed(2) : "—"}
                        </TableCell>
                        <TableCell>
                          {log.photo_url ? (
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  url: log.photo_url!,
                                  title: `${log.unit_name} — ${log.service_type}`,
                                })
                              }
                            >
                              <img
                                src={log.photo_url}
                                alt={log.service_type}
                                className="h-8 w-8 rounded object-cover border hover:opacity-80"
                              />
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                            disabled={deletingLogId === log.id}
                            onClick={() => handleDeleteLog(log.id)}
                            title="Delete Log"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Photo Lightbox */}
      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{lightbox?.title}</DialogTitle>
          </DialogHeader>
          {lightbox && (
            <div className="space-y-3">
              <div className="rounded-lg overflow-hidden bg-slate-950 flex items-center justify-center">
                <img
                  src={lightbox.url}
                  alt={lightbox.title}
                  className="max-h-[70vh] w-auto object-contain"
                />
              </div>
              <div className="flex justify-end">
                <a
                  href={lightbox.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-emerald-600 hover:underline"
                >
                  Open full image in new tab
                </a>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
