"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Droplets, History, ImageIcon, Trash2, Zap } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { deleteUtilityReading } from "@/app/admin/utilities/actions";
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
import type { UtilityOutletSummary } from "./LogUtilityReadingModal";

export interface UtilityReadingRecord {
  id: string;
  outlet_id: string;
  property_id: string;
  property_name: string;
  outlet_name: string;
  utility_type: "electricity" | "water";
  unit: string;
  previous_reading: number;
  current_reading: number;
  consumption: number;
  photo_url: string | null;
  notes: string | null;
  recorded_by_name: string;
  recorded_at: string;
}

export function UtilityOutletHistoryModal({
  outlet,
  readings,
  onPreviewPhoto,
}: {
  outlet: UtilityOutletSummary;
  readings: UtilityReadingRecord[];
  onPreviewPhoto: (url: string, title: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isElectricity = outlet.utility_type === "electricity";
  const color = isElectricity ? "#f59e0b" : "#0ea5e9";

  const chartData = useMemo(() => {
    return [...readings]
      .reverse()
      .map((r) => ({
        date: format(new Date(r.recorded_at), "MMM d"),
        fullDate: format(new Date(r.recorded_at), "MMM d, yyyy h:mm a"),
        consumption: r.consumption,
        current: r.current_reading,
      }));
  }, [readings]);

  const handleDelete = async (readingId: string) => {
    if (!confirm("Delete this utility reading? This cannot be undone.")) return;
    setDeletingId(readingId);
    const res = await deleteUtilityReading(readingId);
    setDeletingId(null);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" title="View Reading History" />
        }
      >
        <History className="mr-1.5 h-3.5 w-3.5" /> History
      </DialogTrigger>

      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isElectricity ? (
              <Zap className="h-4 w-4 text-amber-500" />
            ) : (
              <Droplets className="h-4 w-4 text-sky-500" />
            )}
            {outlet.outlet_name} — {outlet.property_name}
          </DialogTitle>
        </DialogHeader>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Starting Reading</p>
            <p className="text-base font-semibold">
              {outlet.starting_reading.toLocaleString(undefined, { maximumFractionDigits: 2 })}{" "}
              {outlet.unit}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Latest Reading</p>
            <p className="text-base font-semibold">
              {(outlet.latest_reading ?? outlet.starting_reading).toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}{" "}
              {outlet.unit}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Total Consumption</p>
            <p className="text-base font-semibold text-emerald-600 dark:text-emerald-400">
              {outlet.total_consumption.toLocaleString(undefined, { maximumFractionDigits: 2 })}{" "}
              {outlet.unit}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Readings Logged</p>
            <p className="text-base font-semibold">{outlet.reading_count}</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Consumption Chart */}
          {chartData.length > 0 && (
            <div className="rounded-lg border p-3">
              <p className="text-xs font-medium text-muted-foreground mb-2">
                Consumption Trend ({outlet.unit})
              </p>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id={`util-grad-${outlet.id}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={color} stopOpacity={0.7} />
                        <stop offset="95%" stopColor={color} stopOpacity={0.05} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const pt = payload[0].payload as {
                          fullDate: string;
                          consumption: number;
                          current: number;
                        };
                        return (
                          <div className="rounded-md border bg-background px-2.5 py-1.5 text-xs shadow-md">
                            <p className="font-semibold">
                              Consumption: {pt.consumption.toLocaleString(undefined, { maximumFractionDigits: 2 })} {outlet.unit}
                            </p>
                            <p className="text-muted-foreground">
                              Meter: {pt.current.toLocaleString(undefined, { maximumFractionDigits: 2 })} {outlet.unit}
                            </p>
                            <p className="text-muted-foreground">{pt.fullDate}</p>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="consumption"
                      stroke={color}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill={`url(#util-grad-${outlet.id})`}
                      dot={{ r: 3, fill: color }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Readings Table */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Previous</TableHead>
                  <TableHead>Current</TableHead>
                  <TableHead>Consumption</TableHead>
                  <TableHead>Recorded By</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Photo</TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {readings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-6">
                      No readings logged yet for this outlet.
                    </TableCell>
                  </TableRow>
                ) : (
                  readings.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {format(new Date(r.recorded_at), "MMM d, yyyy h:mm a")}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.previous_reading.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {r.current_reading.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={r.consumption < 0 ? "destructive" : "outline"}
                          className={
                            r.consumption >= 0
                              ? "border-emerald-200 text-emerald-700 dark:text-emerald-300"
                              : undefined
                          }
                        >
                          {r.consumption >= 0 ? "+" : ""}
                          {r.consumption.toLocaleString(undefined, { maximumFractionDigits: 2 })}{" "}
                          {outlet.unit}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">{r.recorded_by_name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[160px] truncate">
                        {r.notes || "—"}
                      </TableCell>
                      <TableCell>
                        {r.photo_url ? (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewPhoto(
                                r.photo_url!,
                                `${outlet.outlet_name} — ${format(
                                  new Date(r.recorded_at),
                                  "MMM d, yyyy h:mm a"
                                )}`
                              )
                            }
                            className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"
                          >
                            <img
                              src={r.photo_url}
                              alt="Meter"
                              className="h-8 w-8 rounded object-cover border"
                            />
                          </button>
                        ) : (
                          <span className="inline-flex items-center text-xs text-muted-foreground">
                            <ImageIcon className="h-3.5 w-3.5 opacity-40" />
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                          disabled={deletingId === r.id}
                          onClick={() => handleDelete(r.id)}
                          title="Delete reading"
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
