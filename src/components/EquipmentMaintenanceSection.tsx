"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Hammer, Trash2 } from "lucide-react";
import { deleteMaintenanceLog } from "@/app/admin/repairs-maintenance/actions";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  MaintenanceLogModal,
  RECORD_TYPE_LABELS,
  type MaintenanceEquipmentOption,
  type MaintenanceLogItem,
  type MaintenanceRecordType,
  type MaintenanceStatus,
  type PersonnelOption,
} from "./MaintenanceLogModal";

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

export function EquipmentMaintenanceSection({
  equipment,
  logs,
  personnelOptions,
}: {
  equipment: MaintenanceEquipmentOption;
  logs: MaintenanceLogItem[];
  personnelOptions: PersonnelOption[];
}) {
  const [filter, setFilter] = useState<
    "all" | "repairs" | "preventive" | "open" | "completed"
  >("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  const stats = useMemo(() => {
    const openCount = logs.filter(
      (l) => l.status === "Scheduled" || l.status === "In Progress"
    ).length;
    const totalCost = logs.reduce((sum, l) => sum + (l.cost ?? 0), 0);
    return {
      total: logs.length,
      openCount,
      totalCost,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (filter === "repairs") return l.record_type === "repair";
      if (filter === "preventive") return l.record_type === "preventive_maintenance";
      if (filter === "open") {
        return l.status === "Scheduled" || l.status === "In Progress";
      }
      if (filter === "completed") return l.status === "Completed";
      return true;
    });
  }, [logs, filter]);

  const handleDelete = async (log: MaintenanceLogItem) => {
    if (!confirm(`Delete maintenance record "${log.title}"? This cannot be undone.`)) {
      return;
    }
    setDeletingId(log.id);
    const res = await deleteMaintenanceLog(log.id, equipment.id);
    setDeletingId(null);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Hammer className="h-5 w-5 text-emerald-600" />
            Repairs &amp; Maintenance
          </CardTitle>
          <CardDescription>
            {stats.total} record{stats.total === 1 ? "" : "s"} &middot;{" "}
            {stats.openCount} open &middot; Total cost:{" "}
            {stats.totalCost.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </CardDescription>
        </div>

        <MaintenanceLogModal
          mode="create"
          equipmentOptions={[equipment]}
          personnelOptions={personnelOptions}
          fixedEquipmentId={equipment.id}
          triggerLabel="Log Repair / Maintenance"
        />
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Quick filter pills */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "all", label: "All" },
            { key: "repairs", label: "Repairs" },
            { key: "preventive", label: "Preventive" },
            { key: "open", label: "Open" },
            { key: "completed", label: "Completed" },
          ].map((item) => (
            <Button
              key={item.key}
              type="button"
              size="sm"
              variant={filter === item.key ? "default" : "outline"}
              className={
                filter === item.key
                  ? "h-7 text-xs bg-slate-900 text-white hover:bg-slate-800"
                  : "h-7 text-xs"
              }
              onClick={() => setFilter(item.key as typeof filter)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Service Date</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Title &amp; Work Done</TableHead>
              <TableHead>Performed By</TableHead>
              <TableHead>Parts / Cost</TableHead>
              <TableHead>Next Due</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Photo</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredLogs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-slate-500 py-8">
                  No repairs or maintenance records logged for this equipment yet.
                </TableCell>
              </TableRow>
            ) : (
              filteredLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="text-xs whitespace-nowrap">
                    {format(new Date(`${log.service_date}T00:00:00`), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell>{getTypeBadge(log.record_type)}</TableCell>
                  <TableCell className="max-w-[260px]">
                    <div className="font-medium text-sm">{log.title}</div>
                    {log.description && (
                      <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                        {log.description}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">{log.technician_display}</TableCell>
                  <TableCell className="text-xs">
                    <div>{log.parts_used || "—"}</div>
                    {log.cost !== null && (
                      <div className="font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                        {log.cost.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {log.next_due_date
                      ? format(new Date(`${log.next_due_date}T00:00:00`), "MMM d, yyyy")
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
                            title: `${log.title} — ${equipment.equipment_name}`,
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
                        equipmentOptions={[equipment]}
                        personnelOptions={personnelOptions}
                        fixedEquipmentId={equipment.id}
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
    </Card>
  );
}
