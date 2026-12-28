"use client";

import { useState } from "react";
import { format } from "date-fns";
import { History, Trash2, Wind } from "lucide-react";
import { deleteHvacServiceLog } from "@/app/admin/hvac/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { HvacServiceLogItem, HvacUnitItem } from "./HvacUnitModal";

export function HvacUnitHistoryModal({
  unit,
  logs,
  onPreviewPhoto,
}: {
  unit: HvacUnitItem;
  logs: HvacServiceLogItem[];
  onPreviewPhoto: (url: string, title: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (logId: string) => {
    if (!confirm("Delete this HVAC service log? This cannot be undone.")) return;
    setDeletingId(logId);
    const res = await deleteHvacServiceLog(logId);
    setDeletingId(null);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" title="Service History" />}>
        <History className="mr-1.5 h-3.5 w-3.5" /> History
      </DialogTrigger>

      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wind className="h-4 w-4 text-sky-500" />
            {unit.unit_name} ({unit.unit_code}) — {unit.property_name}
          </DialogTitle>
        </DialogHeader>

        {/* Unit specs strip */}
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge variant="outline">{unit.hvac_type}</Badge>
          {unit.cooling_capacity && <Badge variant="outline">{unit.cooling_capacity}</Badge>}
          {unit.refrigerant_type && <Badge variant="outline">{unit.refrigerant_type}</Badge>}
          {unit.brand && (
            <Badge variant="outline">
              {unit.brand}
              {unit.model ? ` ${unit.model}` : ""}
            </Badge>
          )}
          {unit.serial_number && <Badge variant="outline">S/N: {unit.serial_number}</Badge>}
          {unit.warranty_expiry && (
            <Badge variant="outline">
              Warranty: {format(new Date(`${unit.warranty_expiry}T00:00:00`), "MMM d, yyyy")}
            </Badge>
          )}
        </div>

        {/* KPI strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Total Services</p>
            <p className="text-base font-semibold">{unit.service_count}</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Total Cost</p>
            <p className="text-base font-semibold">
              {unit.total_service_cost.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Refrigerant Added</p>
            <p className="text-base font-semibold">
              {unit.total_refrigerant_kg.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}{" "}
              kg
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Next Service Due</p>
            <p className="text-base font-semibold">
              {unit.next_service_due
                ? format(new Date(`${unit.next_service_due}T00:00:00`), "MMM d, yyyy")
                : "Not set"}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Service Type</TableHead>
                <TableHead>Diagnostics</TableHead>
                <TableHead>Technician</TableHead>
                <TableHead>Cost</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Photo</TableHead>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    No service logs recorded yet for this HVAC unit.
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs whitespace-nowrap">
                      {format(new Date(`${log.service_date}T00:00:00`), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-xs">{log.service_type}</div>
                      {log.findings && (
                        <div className="text-[11px] text-muted-foreground line-clamp-2 max-w-[180px]">
                          {log.findings}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1 text-[11px]">
                        {log.supply_temp_c !== null && (
                          <span className="rounded bg-muted px-1.5 py-0.5">
                            Sup: {log.supply_temp_c}°C
                          </span>
                        )}
                        {log.ambient_temp_c !== null && (
                          <span className="rounded bg-muted px-1.5 py-0.5">
                            Amb: {log.ambient_temp_c}°C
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
                            Filter: {log.filter_condition}
                          </span>
                        )}
                        {log.coil_condition && (
                          <span className="rounded bg-muted px-1.5 py-0.5">
                            Coil: {log.coil_condition}
                          </span>
                        )}
                        {log.drain_line_status && (
                          <span className="rounded bg-muted px-1.5 py-0.5">
                            Drain: {log.drain_line_status}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">{log.technician_display}</TableCell>
                    <TableCell className="text-xs font-medium whitespace-nowrap">
                      {log.cost !== null ? log.cost.toFixed(2) : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={log.status === "Completed" ? "outline" : "secondary"}>
                        {log.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {log.photo_url ? (
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewPhoto(
                              log.photo_url!,
                              `${unit.unit_name} — ${log.service_type}`
                            )
                          }
                        >
                          <img
                            src={log.photo_url}
                            alt={log.service_type}
                            className="h-8 w-8 rounded object-cover border"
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
                        className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                        disabled={deletingId === log.id}
                        onClick={() => handleDelete(log.id)}
                        title="Delete log"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
