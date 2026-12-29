"use client";

import { useMemo, useState } from "react";
import { format, isToday } from "date-fns";
import {
  CalendarCheck2,
  Droplets,
  Edit,
  Gauge,
  Loader2,
  Plus,
  Trash2,
  Zap,
} from "lucide-react";
import {
  createUtilityOutlet,
  deleteUtilityOutlet,
  updateUtilityOutlet,
} from "@/app/admin/utilities/actions";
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
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BulkAddUtilityOutletsModal } from "./BulkAddUtilityOutletsModal";
import {
  LogUtilityReadingModal,
  type UtilityOutletSummary,
} from "./LogUtilityReadingModal";
import {
  UtilityOutletHistoryModal,
  type UtilityReadingRecord,
} from "./UtilityOutletHistoryModal";

export interface UtilityPropertyOption {
  id: string;
  property_name: string;
  property_code?: string | null;
}

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

function formatChangePctText(pct: number | null): string {
  if (pct === null) return "—";
  if (pct === 0) return "0%";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

function renderChangePct(pct: number | null) {
  if (pct === null) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  if (pct > 0) {
    return (
      <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-medium">
        +{pct.toFixed(1)}%
      </Badge>
    );
  }
  if (pct < 0) {
    return (
      <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-medium">
        {pct.toFixed(1)}%
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-muted-foreground font-medium">
      0%
    </Badge>
  );
}

function AddOutletModal({
  properties,
  defaultPropertyId,
}: {
  properties: UtilityPropertyOption[];
  defaultPropertyId: string;
}) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [propertyId, setPropertyId] = useState(defaultPropertyId);
  const [utilityType, setUtilityType] = useState<"electricity" | "water">("electricity");
  const [outletName, setOutletName] = useState("");
  const [meterNumber, setMeterNumber] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekly">("daily");
  const [startingReading, setStartingReading] = useState("0");
  const [unit, setUnit] = useState("kWh");
  const [isThreePhase, setIsThreePhase] = useState(false);
  const [multiplier, setMultiplier] = useState("1");

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setPropertyId(
        defaultPropertyId !== "all" ? defaultPropertyId : properties[0]?.id || ""
      );
      setUtilityType("electricity");
      setOutletName("");
      setMeterNumber("");
      setFrequency("daily");
      setStartingReading("0");
      setUnit("kWh");
      setIsThreePhase(false);
      setMultiplier("1");
    }
  };

  const handleUtilityTypeChange = (next: "electricity" | "water") => {
    setUtilityType(next);
    setUnit(next === "electricity" ? "kWh" : "m³");
    if (next === "water") {
      setIsThreePhase(false);
      setMultiplier("1");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId) {
      alert("Please select a property.");
      return;
    }

    const effectiveIsThreePhase = utilityType === "electricity" && isThreePhase;
    const parsedMultiplier = effectiveIsThreePhase ? Number(multiplier) : 1;
    if (effectiveIsThreePhase && (!Number.isFinite(parsedMultiplier) || parsedMultiplier <= 0)) {
      alert("Multiplier must be a positive number greater than 0.");
      return;
    }

    setIsSubmitting(true);
    const res = await createUtilityOutlet({
      property_id: propertyId,
      utility_type: utilityType,
      outlet_name: outletName,
      meter_number: meterNumber || undefined,
      unit: unit || (utilityType === "electricity" ? "kWh" : "m³"),
      reading_frequency: frequency,
      starting_reading: Number(startingReading || 0),
      is_three_phase: effectiveIsThreePhase,
      multiplier: parsedMultiplier,
    });
    setIsSubmitting(false);

    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" />
        }
      >
        <Plus className="mr-2 h-4 w-4" /> Add Outlet / Meter
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add Utility Outlet / Meter</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>Property *</Label>
            <select
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              className={selectClassName}
              required
            >
              <option value="">Select property...</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.property_name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Utility Type *</Label>
              <select
                value={utilityType}
                onChange={(e) =>
                  handleUtilityTypeChange(
                    e.target.value === "water" ? "water" : "electricity"
                  )
                }
                className={selectClassName}
              >
                <option value="electricity">Electricity</option>
                <option value="water">Water</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Check Frequency *</Label>
              <select
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value === "weekly" ? "weekly" : "daily")
                }
                className={selectClassName}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Outlet / Room Name *</Label>
              <Input
                required
                value={outletName}
                onChange={(e) => setOutletName(e.target.value)}
                placeholder="e.g. Room 1, Main Meter"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Meter # (optional)</Label>
              <Input
                value={meterNumber}
                onChange={(e) => setMeterNumber(e.target.value)}
                placeholder="e.g. MTR-001"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Starting Reading *</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={startingReading}
                onChange={(e) => setStartingReading(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Unit</Label>
              <Input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="kWh or m³"
              />
            </div>
          </div>

          {utilityType === "electricity" && (
            <div className="rounded-md border bg-muted/30 p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isThreePhase}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsThreePhase(checked);
                    if (!checked) setMultiplier("1");
                  }}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                3-Phase Electric Meter (use multiplier)
              </label>

              {isThreePhase && (
                <div className="space-y-1.5">
                  <Label>Multiplier *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={multiplier}
                    onChange={(e) => setMultiplier(e.target.value)}
                    placeholder="e.g. 40"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Actual Consumption = Raw Consumption × Multiplier
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Outlet
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditOutletModal({ outlet }: { outlet: UtilityOutletSummary }) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [outletName, setOutletName] = useState(outlet.outlet_name);
  const [meterNumber, setMeterNumber] = useState(outlet.meter_number || "");
  const [frequency, setFrequency] = useState<"daily" | "weekly">(outlet.reading_frequency);
  const [startingReading, setStartingReading] = useState(String(outlet.starting_reading));
  const [unit, setUnit] = useState(outlet.unit);
  const [isThreePhase, setIsThreePhase] = useState(outlet.is_three_phase);
  const [multiplier, setMultiplier] = useState(String(outlet.multiplier || 1));

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setOutletName(outlet.outlet_name);
      setMeterNumber(outlet.meter_number || "");
      setFrequency(outlet.reading_frequency);
      setStartingReading(String(outlet.starting_reading));
      setUnit(outlet.unit);
      setIsThreePhase(outlet.is_three_phase);
      setMultiplier(String(outlet.multiplier || 1));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveIsThreePhase =
      outlet.utility_type === "electricity" && isThreePhase;
    const parsedMultiplier = effectiveIsThreePhase ? Number(multiplier) : 1;
    if (
      effectiveIsThreePhase &&
      (!Number.isFinite(parsedMultiplier) || parsedMultiplier <= 0)
    ) {
      alert("Multiplier must be a positive number greater than 0.");
      return;
    }

    setIsSubmitting(true);
    const res = await updateUtilityOutlet(outlet.id, {
      outlet_name: outletName,
      meter_number: meterNumber || undefined,
      reading_frequency: frequency,
      starting_reading: Number(startingReading || 0),
      unit,
      is_three_phase: effectiveIsThreePhase,
      multiplier: parsedMultiplier,
    });
    setIsSubmitting(false);

    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Edit Outlet" />
        }
      >
        <span className="sr-only">Edit</span>
        <Edit className="h-4 w-4" />
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Outlet — {outlet.property_name}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>Outlet / Room Name *</Label>
            <Input
              required
              value={outletName}
              onChange={(e) => setOutletName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Meter # (optional)</Label>
              <Input
                value={meterNumber}
                onChange={(e) => setMeterNumber(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Check Frequency</Label>
              <select
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value === "weekly" ? "weekly" : "daily")
                }
                className={selectClassName}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Starting Reading</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={startingReading}
                onChange={(e) => setStartingReading(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Unit</Label>
              <Input value={unit} onChange={(e) => setUnit(e.target.value)} />
            </div>
          </div>

          {outlet.utility_type === "electricity" && (
            <div className="rounded-md border bg-muted/30 p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isThreePhase}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsThreePhase(checked);
                    if (!checked) setMultiplier("1");
                  }}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                3-Phase Electric Meter (use multiplier)
              </label>

              {isThreePhase && (
                <div className="space-y-1.5">
                  <Label>Multiplier *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={multiplier}
                    onChange={(e) => setMultiplier(e.target.value)}
                    placeholder="e.g. 40"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Actual Consumption = Raw Consumption × Multiplier
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteOutletButton({ outlet }: { outlet: UtilityOutletSummary }) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (
      !confirm(
        `Delete "${outlet.outlet_name}" (${outlet.property_name}) and all its recorded readings?`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    const res = await deleteUtilityOutlet(outlet.id);
    setIsDeleting(false);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
      onClick={handleDelete}
      disabled={isDeleting}
      title="Delete Outlet"
    >
      <span className="sr-only">Delete</span>
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}

export function UtilitiesDashboardClient({
  properties,
  outlets,
  readings,
}: {
  properties: UtilityPropertyOption[];
  outlets: UtilityOutletSummary[];
  readings: UtilityReadingRecord[];
}) {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("all");
  const [utilityFilter, setUtilityFilter] = useState<"all" | "electricity" | "water">("all");
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  const filteredOutlets = useMemo(() => {
    return outlets.filter((o) => {
      if (selectedPropertyId !== "all" && o.property_id !== selectedPropertyId) return false;
      if (utilityFilter !== "all" && o.utility_type !== utilityFilter) return false;
      return true;
    });
  }, [outlets, selectedPropertyId, utilityFilter]);

  const filteredReadings = useMemo(() => {
    return readings.filter((r) => {
      if (selectedPropertyId !== "all" && r.property_id !== selectedPropertyId) return false;
      if (utilityFilter !== "all" && r.utility_type !== utilityFilter) return false;
      return true;
    });
  }, [readings, selectedPropertyId, utilityFilter]);

  const readingsByOutlet = useMemo(() => {
    const map = new Map<string, UtilityReadingRecord[]>();
    for (const r of readings) {
      const arr = map.get(r.outlet_id) || [];
      arr.push(r);
      map.set(r.outlet_id, arr);
    }
    return map;
  }, [readings]);

  // KPI metrics
  const kpiStats = useMemo(() => {
    let totalElectricity = 0;
    let totalWater = 0;

    for (const o of filteredOutlets) {
      if (o.utility_type === "electricity") {
        totalElectricity += o.total_actual_consumption;
      } else {
        totalWater += o.total_actual_consumption;
      }
    }

    const todayReadingsCount = filteredReadings.filter((r) =>
      isToday(new Date(r.recorded_at))
    ).length;

    return {
      outletCount: filteredOutlets.length,
      totalElectricity,
      totalWater,
      todayReadingsCount,
    };
  }, [filteredOutlets, filteredReadings]);

  // Export data for History tab
  const excelData = filteredReadings.map((r) => ({
    Timestamp: format(new Date(r.recorded_at), "yyyy-MM-dd HH:mm"),
    Property: r.property_name,
    Outlet: r.outlet_name,
    Utility: r.utility_type === "electricity" ? "Electricity" : "Water",
    Unit: r.unit,
    "Previous Reading": r.previous_reading,
    "Current Reading": r.current_reading,
    Consumption: r.consumption,
    Multiplier: r.utility_type === "electricity" ? r.multiplier : "",
    "Actual Consumption": r.actual_consumption,
    "% Change": formatChangePctText(r.consumption_change_pct),
    "Occupancy Rate (%)": r.occupancy_rate ?? "",
    "Recorded By": r.recorded_by_name,
    Notes: r.notes || "",
  }));

  const pdfColumns = [
    "Timestamp",
    "Property",
    "Outlet",
    "Type",
    "Prev",
    "Current",
    "Used",
    "Mult.",
    "Actual",
    "% Chg",
    "Occ. %",
    "By",
  ];
  const pdfRows = filteredReadings.map((r) => [
    format(new Date(r.recorded_at), "MMM d, yyyy HH:mm"),
    r.property_name,
    r.outlet_name,
    r.utility_type === "electricity" ? "Electricity" : "Water",
    r.previous_reading,
    r.current_reading,
    `${r.consumption} ${r.unit}`,
    r.utility_type === "electricity" ? `×${r.multiplier}` : "—",
    `${r.actual_consumption} ${r.unit}`,
    formatChangePctText(r.consumption_change_pct),
    r.occupancy_rate !== null ? `${r.occupancy_rate}%` : "—",
    r.recorded_by_name,
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Utilities Monitoring
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Track daily and weekly electricity and water meter readings per property and outlet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BulkAddUtilityOutletsModal
            properties={properties}
            defaultPropertyId={selectedPropertyId}
          />
          <AddOutletModal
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

      {/* Utility Type Toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={utilityFilter === "all" ? "default" : "outline"}
          onClick={() => setUtilityFilter("all")}
          className={
            utilityFilter === "all" ? "bg-slate-900 text-white hover:bg-slate-800" : undefined
          }
        >
          All Utilities
        </Button>
        <Button
          type="button"
          size="sm"
          variant={utilityFilter === "electricity" ? "default" : "outline"}
          onClick={() => setUtilityFilter("electricity")}
          className={
            utilityFilter === "electricity"
              ? "bg-amber-500 text-white hover:bg-amber-600"
              : "border-amber-200 text-amber-700 hover:bg-amber-50 dark:text-amber-300"
          }
        >
          <Zap className="mr-1.5 h-3.5 w-3.5" /> Electricity
        </Button>
        <Button
          type="button"
          size="sm"
          variant={utilityFilter === "water" ? "default" : "outline"}
          onClick={() => setUtilityFilter("water")}
          className={
            utilityFilter === "water"
              ? "bg-sky-500 text-white hover:bg-sky-600"
              : "border-sky-200 text-sky-700 hover:bg-sky-50 dark:text-sky-300"
          }
        >
          <Droplets className="mr-1.5 h-3.5 w-3.5" /> Water
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Active Outlets</span>
              <Gauge className="h-4 w-4 text-slate-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.outletCount}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Electricity Used</span>
              <Zap className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {kpiStats.totalElectricity.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}{" "}
              <span className="text-sm font-normal text-muted-foreground">kWh</span>
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Water Used</span>
              <Droplets className="h-4 w-4 text-sky-500" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {kpiStats.totalWater.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}{" "}
              <span className="text-sm font-normal text-muted-foreground">m³</span>
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Readings Logged Today</span>
              <CalendarCheck2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.todayReadingsCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Main Content Tabs */}
      <Tabs defaultValue="outlets" className="w-full space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="outlets">Outlets &amp; Meters</TabsTrigger>
            <TabsTrigger value="history">Reading History Log</TabsTrigger>
          </TabsList>

          <ExportButtons
            filename="MANTIS_Utilities"
            pdfTitle="MANTIS Utilities Consumption Report"
            pdfColumns={pdfColumns}
            pdfRows={pdfRows}
            excelData={excelData}
          />
        </div>

        {/* Outlets & Meters Tab */}
        <TabsContent value="outlets" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Monitored Outlets</CardTitle>
              <CardDescription>
                Add a starting reading once, then log daily or weekly concurrent readings with optional meter photos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Property</TableHead>
                    <TableHead>Outlet / Room</TableHead>
                    <TableHead>Utility</TableHead>
                    <TableHead>Frequency</TableHead>
                    <TableHead>Starting</TableHead>
                    <TableHead>Latest Reading</TableHead>
                    <TableHead>Consumption</TableHead>
                    <TableHead>Multiplier</TableHead>
                    <TableHead>Actual Consumption</TableHead>
                    <TableHead>% Change</TableHead>
                    <TableHead>Occupancy Rate (%)</TableHead>
                    <TableHead>Photo</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOutlets.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center text-slate-500 py-8">
                        No utility outlets found for this filter. Click &ldquo;Add Outlet / Meter&rdquo; to create one.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredOutlets.map((outlet) => {
                      const isElectricity = outlet.utility_type === "electricity";
                      const outletReadings = readingsByOutlet.get(outlet.id) || [];

                      return (
                        <TableRow key={outlet.id}>
                          <TableCell className="text-sm">{outlet.property_name}</TableCell>
                          <TableCell>
                            <div className="font-medium">{outlet.outlet_name}</div>
                            {outlet.meter_number && (
                              <div className="text-xs text-muted-foreground">
                                Meter: {outlet.meter_number}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={
                                isElectricity
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                  : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                              }
                            >
                              {isElectricity ? (
                                <Zap className="mr-1 h-3 w-3" />
                              ) : (
                                <Droplets className="mr-1 h-3 w-3" />
                              )}
                              {isElectricity ? "Electricity" : "Water"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="capitalize">
                              {outlet.reading_frequency}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                            {outlet.starting_reading.toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}{" "}
                            {outlet.unit}
                          </TableCell>
                          <TableCell>
                            {outlet.latest_reading !== null ? (
                              <div>
                                <div className="font-semibold text-sm">
                                  {outlet.latest_reading.toLocaleString(undefined, {
                                    maximumFractionDigits: 2,
                                  })}{" "}
                                  {outlet.unit}
                                </div>
                                {outlet.latest_recorded_at && (
                                  <div className="text-[11px] text-muted-foreground">
                                    {format(
                                      new Date(outlet.latest_recorded_at),
                                      "MMM d, yyyy h:mm a"
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs italic text-muted-foreground">
                                Not read yet
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="text-sm font-medium">
                              {outlet.total_consumption.toLocaleString(undefined, {
                                maximumFractionDigits: 2,
                              })}{" "}
                              {outlet.unit}
                            </div>
                            {outlet.last_consumption !== null && (
                              <div className="text-[11px] text-muted-foreground">
                                Last: {outlet.last_consumption >= 0 ? "+" : ""}
                                {outlet.last_consumption.toLocaleString(undefined, {
                                  maximumFractionDigits: 2,
                                })}{" "}
                                {outlet.unit}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {isElectricity ? (
                              <div className="flex flex-col items-start gap-0.5">
                                <span className="text-sm font-medium whitespace-nowrap">
                                  {outlet.is_three_phase ? `×${outlet.multiplier}` : "1×"}
                                </span>
                                {outlet.is_three_phase && (
                                  <Badge className="bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300 text-[10px] px-1.5 py-0">
                                    3-Phase
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                              {outlet.total_actual_consumption.toLocaleString(undefined, {
                                maximumFractionDigits: 2,
                              })}{" "}
                              {outlet.unit}
                            </div>
                            {outlet.last_actual_consumption !== null && (
                              <div className="text-[11px] text-muted-foreground">
                                Last: {outlet.last_actual_consumption >= 0 ? "+" : ""}
                                {outlet.last_actual_consumption.toLocaleString(undefined, {
                                  maximumFractionDigits: 2,
                                })}{" "}
                                {outlet.unit}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {renderChangePct(outlet.consumption_change_pct)}
                          </TableCell>
                          <TableCell className="text-sm whitespace-nowrap">
                            {outlet.latest_occupancy_rate !== null
                              ? `${outlet.latest_occupancy_rate}%`
                              : "—"}
                          </TableCell>
                          <TableCell>
                            {outlet.latest_photo_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    url: outlet.latest_photo_url!,
                                    title: `${outlet.outlet_name} — ${outlet.property_name}`,
                                  })
                                }
                                title="View latest meter photo"
                              >
                                <img
                                  src={outlet.latest_photo_url}
                                  alt={outlet.outlet_name}
                                  className="h-9 w-9 rounded object-cover border hover:opacity-80 transition-opacity"
                                />
                              </button>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <LogUtilityReadingModal outlet={outlet} />
                              <UtilityOutletHistoryModal
                                outlet={outlet}
                                readings={outletReadings}
                                onPreviewPhoto={(url, title) => setLightbox({ url, title })}
                              />
                              <EditOutletModal outlet={outlet} />
                              <DeleteOutletButton outlet={outlet} />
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

        {/* Full Reading History Log Tab */}
        <TabsContent value="history" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Reading History Log</CardTitle>
              <CardDescription>
                Chronological log of all electricity and water readings matching your selected filters.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Outlet</TableHead>
                    <TableHead>Utility</TableHead>
                    <TableHead>Previous</TableHead>
                    <TableHead>Current</TableHead>
                    <TableHead>Consumption</TableHead>
                    <TableHead>Multiplier</TableHead>
                    <TableHead>Actual Consumption</TableHead>
                    <TableHead>% Change</TableHead>
                    <TableHead>Occupancy Rate (%)</TableHead>
                    <TableHead>Recorded By</TableHead>
                    <TableHead>Photo</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReadings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={14} className="text-center text-slate-500 py-8">
                        No utility readings logged yet for this filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredReadings.map((r) => {
                      const isElectricity = r.utility_type === "electricity";
                      return (
                        <TableRow key={r.id}>
                          <TableCell className="text-xs whitespace-nowrap">
                            {format(new Date(r.recorded_at), "MMM d, yyyy h:mm a")}
                          </TableCell>
                          <TableCell className="text-sm">{r.property_name}</TableCell>
                          <TableCell className="font-medium text-sm">{r.outlet_name}</TableCell>
                          <TableCell>
                            <Badge
                              className={
                                isElectricity
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                  : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                              }
                            >
                              {isElectricity ? "Electricity" : "Water"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {r.previous_reading.toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}
                          </TableCell>
                          <TableCell className="text-xs font-medium">
                            {r.current_reading.toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            {r.consumption >= 0 ? "+" : ""}
                            {r.consumption.toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}{" "}
                            {r.unit}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {isElectricity ? `×${r.multiplier}` : "—"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={r.actual_consumption < 0 ? "destructive" : "outline"}
                              className={
                                r.actual_consumption >= 0
                                  ? "border-emerald-200 text-emerald-700 dark:text-emerald-300"
                                  : undefined
                              }
                            >
                              {r.actual_consumption >= 0 ? "+" : ""}
                              {r.actual_consumption.toLocaleString(undefined, {
                                maximumFractionDigits: 2,
                              })}{" "}
                              {r.unit}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {renderChangePct(r.consumption_change_pct)}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            {r.occupancy_rate !== null ? `${r.occupancy_rate}%` : "—"}
                          </TableCell>
                          <TableCell className="text-xs">{r.recorded_by_name}</TableCell>
                          <TableCell>
                            {r.photo_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    url: r.photo_url!,
                                    title: `${r.outlet_name} — ${format(
                                      new Date(r.recorded_at),
                                      "MMM d, yyyy h:mm a"
                                    )}`,
                                  })
                                }
                              >
                                <img
                                  src={r.photo_url}
                                  alt="Meter"
                                  className="h-8 w-8 rounded object-cover border hover:opacity-80 transition-opacity"
                                />
                              </button>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">
                            {r.notes || "—"}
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
