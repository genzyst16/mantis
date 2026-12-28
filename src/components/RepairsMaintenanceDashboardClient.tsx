"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  Hammer,
  Search,
  Trash2,
} from "lucide-react";
import { deleteMaintenanceLog } from "@/app/admin/repairs-maintenance/actions";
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
  MaintenanceLogModal,
  RECORD_TYPE_LABELS,
  type MaintenanceEquipmentOption,
  type MaintenanceLogItem,
  type MaintenanceRecordType,
  type MaintenanceStatus,
  type PersonnelOption,
} from "./MaintenanceLogModal";

interface PropertyTabOption {
  id: string;
  property_name: string;
}

interface DashboardEquipmentOption extends MaintenanceEquipmentOption {
  equipment_category: string | null;
  status: string | null;
}

function getTypeBadge(type: MaintenanceRecordType) {
  switch (type) {
    case "repair":
      return (
        <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
          {RECORD_TYPE_LABELS[type]}
        </Badge>
      );
    case "preventive_maintenance":
      return (
        <Badge className="bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
          {RECORD_TYPE_LABELS[type]}
        </Badge>
      );
    case "replacement":
      return (
        <Badge className="bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
          {RECORD_TYPE_LABELS[type]}
        </Badge>
      );
    default:
      return <Badge variant="outline">{RECORD_TYPE_LABELS[type] || type}</Badge>;
  }
}

function getStatusBadge(status: MaintenanceStatus) {
  switch (status) {
    case "Completed":
      return (
        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          Completed
        </Badge>
      );
    case "In Progress":
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          In Progress
        </Badge>
      );
    case "Scheduled":
      return (
        <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
          Scheduled
        </Badge>
      );
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

export function RepairsMaintenanceDashboardClient({
  properties,
  equipmentList,
  logs,
  personnelOptions,
}: {
  properties: PropertyTabOption[];
  equipmentList: DashboardEquipmentOption[];
  logs: MaintenanceLogItem[];
  personnelOptions: PersonnelOption[];
}) {
  const [selectedPropertyId, setSelectedPropertyId] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | MaintenanceRecordType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | MaintenanceStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  const needle = searchQuery.trim().toLowerCase();

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (selectedPropertyId !== "all" && log.property_id !== selectedPropertyId) {
        return false;
      }
      if (typeFilter !== "all" && log.record_type !== typeFilter) {
        return false;
      }
      if (statusFilter !== "all" && log.status !== statusFilter) {
        return false;
      }
      if (needle) {
        const hay = [
          log.equipment_code,
          log.equipment_name,
          log.property_name,
          log.title,
          log.parts_used || "",
          log.technician_display,
          log.description || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [logs, selectedPropertyId, typeFilter, statusFilter, needle]);

  const kpiStats = useMemo(() => {
    const openCount = filteredLogs.filter(
      (l) => l.status === "Scheduled" || l.status === "In Progress"
    ).length;
    const completedCount = filteredLogs.filter((l) => l.status === "Completed").length;
    const totalCost = filteredLogs.reduce((sum, l) => sum + (l.cost ?? 0), 0);
    return {
      total: filteredLogs.length,
      openCount,
      completedCount,
      totalCost,
    };
  }, [filteredLogs]);

  const equipmentRollup = useMemo(() => {
    const logsByEq = new Map<string, MaintenanceLogItem[]>();
    for (const log of logs) {
      const arr = logsByEq.get(log.equipment_id) || [];
      arr.push(log);
      logsByEq.set(log.equipment_id, arr);
    }

    return equipmentList
      .filter((eq) => {
        if (selectedPropertyId !== "all" && eq.property_id !== selectedPropertyId) {
          return false;
        }
        if (needle) {
          const hay = [
            eq.equipment_code,
            eq.equipment_name,
            eq.property_name,
            eq.equipment_category || "",
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .map((eq) => {
        const eqLogs = logsByEq.get(eq.id) || [];
        const openCount = eqLogs.filter(
          (l) => l.status === "Scheduled" || l.status === "In Progress"
        ).length;
        const totalCost = eqLogs.reduce((sum, l) => sum + (l.cost ?? 0), 0);
        const lastServiceDate = eqLogs[0]?.service_date || null;
        const upcomingDue = eqLogs
          .map((l) => l.next_due_date)
          .filter((d): d is string => !!d)
          .sort()[0] || null;

        return {
          equipment: eq,
          totalLogs: eqLogs.length,
          openCount,
          lastServiceDate,
          nextDueDate: upcomingDue,
          totalCost,
        };
      });
  }, [equipmentList, logs, selectedPropertyId, needle]);

  const handleDelete = async (log: MaintenanceLogItem) => {
    if (!confirm(`Delete maintenance record "${log.title}"? This cannot be undone.`)) {
      return;
    }
    setDeletingId(log.id);
    const res = await deleteMaintenanceLog(log.id, log.equipment_id);
    setDeletingId(null);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  // Exports
  const excelData = filteredLogs.map((l) => ({
    "Service Date": l.service_date,
    Equipment: `${l.equipment_code} - ${l.equipment_name}`,
    Property: l.property_name,
    Type: RECORD_TYPE_LABELS[l.record_type] || l.record_type,
    Title: l.title,
    Description: l.description || "",
    "Parts Used": l.parts_used || "",
    Cost: l.cost ?? "",
    "Performed By": l.technician_display,
    "Next Due Date": l.next_due_date || "",
    Status: l.status,
  }));

  const pdfColumns = ["Date", "Equipment", "Property", "Type", "Title", "By", "Cost", "Status"];
  const pdfRows = filteredLogs.map((l) => [
    format(new Date(`${l.service_date}T00:00:00`), "MMM d, yyyy"),
    `${l.equipment_code} - ${l.equipment_name}`,
    l.property_name,
    RECORD_TYPE_LABELS[l.record_type] || l.record_type,
    l.title,
    l.technician_display,
    l.cost !== null ? l.cost.toFixed(2) : "—",
    l.status,
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Repairs &amp; Maintenance
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Track repairs, preventive maintenance, parts replacement, and service history across all equipment.
          </p>
        </div>

        <MaintenanceLogModal
          mode="create"
          equipmentOptions={equipmentList}
          personnelOptions={personnelOptions}
          triggerLabel="Log Repair / Maintenance"
        />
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

      {/* Search & Filters */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search equipment, title, parts..."
              className="pl-8 h-9"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as "all" | MaintenanceRecordType)
            }
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">All Types</option>
            <option value="repair">Repair</option>
            <option value="preventive_maintenance">Preventive Maintenance</option>
            <option value="inspection_service">Inspection / Service</option>
            <option value="replacement">Parts Replacement</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | MaintenanceStatus)
            }
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="Scheduled">Scheduled</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <ExportButtons
          filename="MANTIS_Repairs_Maintenance"
          pdfTitle="MANTIS Repairs & Maintenance Report"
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
              <span>Total Records</span>
              <Hammer className="h-4 w-4 text-slate-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.total}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Scheduled / In Progress</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.openCount}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Completed</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.completedCount}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Cost</span>
              <DollarSign className="h-4 w-4 text-sky-600" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {kpiStats.totalCost.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="logs" className="w-full space-y-4">
        <TabsList>
          <TabsTrigger value="logs">All Repairs &amp; Maintenance</TabsTrigger>
          <TabsTrigger value="equipment">By Equipment</TabsTrigger>
        </TabsList>

        {/* All Logs Tab */}
        <TabsContent value="logs" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Maintenance Log</CardTitle>
              <CardDescription>
                Chronological history of all repair and maintenance entries.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Service Date</TableHead>
                    <TableHead>Equipment</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Title &amp; Details</TableHead>
                    <TableHead>Performed By</TableHead>
                    <TableHead>Cost</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Photo</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center text-slate-500 py-8">
                        No repairs or maintenance records found matching your filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          <div>
                            {format(
                              new Date(`${log.service_date}T00:00:00`),
                              "MMM d, yyyy"
                            )}
                          </div>
                          {log.next_due_date && (
                            <div className="text-[11px] text-muted-foreground">
                              Due:{" "}
                              {format(
                                new Date(`${log.next_due_date}T00:00:00`),
                                "MMM d, yyyy"
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/admin/equipment/${log.equipment_id}`}
                            className="font-medium text-sm text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            {log.equipment_name}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {log.equipment_code}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{log.property_name}</TableCell>
                        <TableCell>{getTypeBadge(log.record_type)}</TableCell>
                        <TableCell className="max-w-[240px]">
                          <div className="font-medium text-sm">{log.title}</div>
                          {log.parts_used && (
                            <div className="text-[11px] text-muted-foreground truncate">
                              Parts: {log.parts_used}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">{log.technician_display}</TableCell>
                        <TableCell className="text-xs font-medium whitespace-nowrap">
                          {log.cost !== null
                            ? log.cost.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : "—"}
                        </TableCell>
                        <TableCell>{getStatusBadge(log.status)}</TableCell>
                        <TableCell>
                          {log.photo_url ? (
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  url: log.photo_url!,
                                  title: `${log.equipment_name} — ${log.title}`,
                                })
                              }
                            >
                              <img
                                src={log.photo_url}
                                alt={log.title}
                                className="h-9 w-9 rounded object-cover border hover:opacity-80 transition-opacity"
                              />
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <MaintenanceLogModal
                              mode="edit"
                              equipmentOptions={equipmentList}
                              personnelOptions={personnelOptions}
                              initialLog={log}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                              disabled={deletingId === log.id}
                              onClick={() => handleDelete(log)}
                              title="Delete Record"
                            >
                              <span className="sr-only">Delete</span>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* By Equipment Rollup Tab */}
        <TabsContent value="equipment" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Maintenance Summary by Equipment</CardTitle>
              <CardDescription>
                Quick overview of repairs, service dates, and costs per equipment unit.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Equipment</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Total Logs</TableHead>
                    <TableHead>Open</TableHead>
                    <TableHead>Last Service</TableHead>
                    <TableHead>Next Due</TableHead>
                    <TableHead>Total Cost</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {equipmentRollup.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-slate-500 py-8">
                        No equipment found for this filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    equipmentRollup.map((row) => (
                      <TableRow key={row.equipment.id}>
                        <TableCell>
                          <div className="font-medium text-sm">
                            {row.equipment.equipment_name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.equipment.equipment_code}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {row.equipment.property_name}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {row.equipment.equipment_category || "—"}
                        </TableCell>
                        <TableCell className="text-sm font-medium">{row.totalLogs}</TableCell>
                        <TableCell>
                          {row.openCount > 0 ? (
                            <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              {row.openCount}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">0</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {row.lastServiceDate
                            ? format(
                                new Date(`${row.lastServiceDate}T00:00:00`),
                                "MMM d, yyyy"
                              )
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {row.nextDueDate
                            ? format(
                                new Date(`${row.nextDueDate}T00:00:00`),
                                "MMM d, yyyy"
                              )
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs font-medium whitespace-nowrap">
                          {row.totalCost.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <MaintenanceLogModal
                              mode="create"
                              equipmentOptions={[row.equipment]}
                              personnelOptions={personnelOptions}
                              fixedEquipmentId={row.equipment.id}
                              triggerLabel="Log"
                              triggerVariant="outline"
                            />
                            <Link href={`/admin/equipment/${row.equipment.id}`}>
                              <Button variant="ghost" size="sm" title="View Equipment">
                                <ExternalLink className="h-4 w-4" />
                              </Button>
                            </Link>
                          </div>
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
