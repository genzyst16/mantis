"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Loader2,
  Upload,
  Wind,
  Wrench,
  X,
} from "lucide-react";
import { createHvacServiceLog } from "@/app/admin/hvac/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  HVAC_SERVICE_TYPES,
  HVAC_STATUSES,
  type HvacPersonnelOption,
  type HvacServiceStatus,
  type HvacServiceType,
  type HvacUnitItem,
} from "./HvacUnitModal";

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

const MAX_IMAGE_DIMENSION = 1280;
const IMAGE_QUALITY = 0.8;

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

function getToday(): string {
  return new Date().toISOString().split("T")[0];
}

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 350 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
        if (width >= height) {
          height = Math.round((height * MAX_IMAGE_DIMENSION) / width);
          width = MAX_IMAGE_DIMENSION;
        } else {
          width = Math.round((width * MAX_IMAGE_DIMENSION) / height);
          height = MAX_IMAGE_DIMENSION;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, "") || "hvac";
          resolve(
            new File([blob], `${baseName}.jpg`, {
              type: "image/jpeg",
              lastModified: Date.now(),
            })
          );
        },
        "image/jpeg",
        IMAGE_QUALITY
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function LogHvacServiceModal({
  unit,
  personnelOptions,
}: {
  unit: HvacUnitItem;
  personnelOptions: HvacPersonnelOption[];
}) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [serviceType, setServiceType] = useState<HvacServiceType>("Filter Cleaning");
  const [status, setStatus] = useState<HvacServiceStatus>("Completed");
  const [serviceDate, setServiceDate] = useState(getToday());
  const [nextDueDate, setNextDueDate] = useState(() =>
    addDays(getToday(), unit.cleaning_interval_days || 90)
  );
  const [unitStatusAfter, setUnitStatusAfter] = useState("Operational");

  const [supplyTemp, setSupplyTemp] = useState("");
  const [ambientTemp, setAmbientTemp] = useState("");
  const [psiReading, setPsiReading] = useState("");
  const [refrigerantAdded, setRefrigerantAdded] = useState("");
  const [filterCondition, setFilterCondition] = useState("");
  const [coilCondition, setCoilCondition] = useState("");
  const [drainLineStatus, setDrainLineStatus] = useState("");

  const [performedByUserId, setPerformedByUserId] = useState("");
  const [performedByName, setPerformedByName] = useState("");
  const [cost, setCost] = useState("");
  const [findings, setFindings] = useState("");

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const resetForm = () => {
    const today = getToday();
    setError(null);
    setServiceType("Filter Cleaning");
    setStatus("Completed");
    setServiceDate(today);
    setNextDueDate(addDays(today, unit.cleaning_interval_days || 90));
    setUnitStatusAfter("Operational");
    setSupplyTemp("");
    setAmbientTemp("");
    setPsiReading("");
    setRefrigerantAdded("");
    setFilterCondition("");
    setCoilCondition("");
    setDrainLineStatus("");
    setPerformedByUserId("");
    setPerformedByName("");
    setCost("");
    setFindings("");
    clearPhoto();
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      resetForm();
    } else {
      clearPhoto();
    }
  };

  const handleServiceDateChange = (val: string) => {
    setServiceDate(val);
    if (val) {
      setNextDueDate(addDays(val, unit.cleaning_interval_days || 90));
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }
    const compressed = await compressImage(file);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(compressed);
    setPhotoPreview(URL.createObjectURL(compressed));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("unit_id", unit.id);
      formData.append("service_type", serviceType);
      formData.append("status", status);
      formData.append("service_date", serviceDate);
      formData.append("next_due_date", nextDueDate);
      formData.append("unit_status_after", status === "Completed" ? unitStatusAfter : "");
      formData.append("supply_temp_c", supplyTemp.trim());
      formData.append("ambient_temp_c", ambientTemp.trim());
      formData.append("psi_reading", psiReading.trim());
      formData.append("refrigerant_added_kg", refrigerantAdded.trim());
      formData.append("filter_condition", filterCondition);
      formData.append("coil_condition", coilCondition);
      formData.append("drain_line_status", drainLineStatus);
      formData.append("performed_by_user_id", performedByUserId);
      formData.append("performed_by_name", performedByName.trim());
      formData.append("cost", cost.trim());
      formData.append("findings", findings.trim());
      if (photoFile) {
        formData.append("photo", photoFile);
      }

      const result = await createHvacServiceLog(formData);
      if (result && "error" in result && result.error) {
        setError(result.error);
        return;
      }

      setOpen(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save service log.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          />
        }
      >
        <Wrench className="mr-1.5 h-3.5 w-3.5" /> Log Service
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wind className="h-4 w-4 text-sky-500" />
            Log HVAC Service
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
            <p className="font-semibold">
              {unit.unit_name}{" "}
              <span className="font-normal text-muted-foreground">({unit.unit_code})</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {unit.property_name}
              {unit.location_room ? ` · ${unit.location_room}` : ""}
              {unit.refrigerant_type ? ` · ${unit.refrigerant_type}` : ""}
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Service Type *</Label>
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value as HvacServiceType)}
                className={selectClassName}
              >
                {HVAC_SERVICE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Log Status *</Label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HvacServiceStatus)}
                className={selectClassName}
              >
                <option value="Completed">Completed</option>
                <option value="In Progress">In Progress</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Service Date *</Label>
              <Input
                type="date"
                required
                value={serviceDate}
                onChange={(e) => handleServiceDateChange(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Next Service Due</Label>
              <Input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Unit Status After</Label>
              <select
                value={unitStatusAfter}
                onChange={(e) => setUnitStatusAfter(e.target.value)}
                className={selectClassName}
                disabled={status !== "Completed"}
              >
                {HVAC_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Diagnostics */}
          <div className="rounded-lg border p-3 space-y-3 bg-muted/20">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              HVAC Diagnostics (Optional)
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Supply Temp (°C)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={supplyTemp}
                  onChange={(e) => setSupplyTemp(e.target.value)}
                  placeholder="e.g. 16.5"
                  className="h-8"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Ambient Temp (°C)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={ambientTemp}
                  onChange={(e) => setAmbientTemp(e.target.value)}
                  placeholder="e.g. 26.0"
                  className="h-8"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">PSI Reading</Label>
                <Input
                  value={psiReading}
                  onChange={(e) => setPsiReading(e.target.value)}
                  placeholder="e.g. 120 PSI"
                  className="h-8"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Freon Added (kg)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={refrigerantAdded}
                  onChange={(e) => setRefrigerantAdded(e.target.value)}
                  placeholder="0.00"
                  className="h-8"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Filter Condition</Label>
                <select
                  value={filterCondition}
                  onChange={(e) => setFilterCondition(e.target.value)}
                  className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="">—</option>
                  <option value="Clean">Clean</option>
                  <option value="Dusty">Dusty</option>
                  <option value="Heavily Soiled">Heavily Soiled</option>
                  <option value="Replaced">Replaced</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Coil Condition</Label>
                <select
                  value={coilCondition}
                  onChange={(e) => setCoilCondition(e.target.value)}
                  className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="">—</option>
                  <option value="Clean">Clean</option>
                  <option value="Dirty">Dirty</option>
                  <option value="Corroded">Corroded</option>
                  <option value="Cleaned">Cleaned</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Drain Line</Label>
                <select
                  value={drainLineStatus}
                  onChange={(e) => setDrainLineStatus(e.target.value)}
                  className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="">—</option>
                  <option value="Clear">Clear</option>
                  <option value="Clogged">Clogged</option>
                  <option value="Flushed">Flushed</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Internal Technician</Label>
              <select
                value={performedByUserId}
                onChange={(e) => setPerformedByUserId(e.target.value)}
                className={selectClassName}
              >
                <option value="">None / External</option>
                {personnelOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>External Vendor / Tech</Label>
              <Input
                value={performedByName}
                onChange={(e) => setPerformedByName(e.target.value)}
                placeholder="Optional"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Cost</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Findings / Remarks</Label>
            <Textarea
              value={findings}
              onChange={(e) => setFindings(e.target.value)}
              placeholder="Any leaks, unusual noise, voltage checks, or recommendations..."
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label>Photo Attachment (optional)</Label>
            {photoPreview ? (
              <div className="relative rounded-md border overflow-hidden bg-slate-950">
                <img
                  src={photoPreview}
                  alt="HVAC preview"
                  className="w-full max-h-48 object-contain"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="absolute top-2 right-2 h-7 px-2"
                  onClick={clearPhoto}
                >
                  <X className="h-3.5 w-3.5 mr-1" /> Remove
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-dashed border-slate-300 bg-background px-3 text-xs font-medium text-slate-700 hover:bg-muted dark:border-slate-700 dark:text-slate-200">
                  <Upload className="h-4 w-4" />
                  Upload Image
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="sr-only"
                  />
                </label>

                <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-dashed border-slate-300 bg-background px-3 text-xs font-medium text-slate-700 hover:bg-muted dark:border-slate-700 dark:text-slate-200">
                  <Camera className="h-4 w-4" />
                  Take Photo
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileSelect}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </div>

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
              Save Service Log
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
