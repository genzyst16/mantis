"use client";

import { useRef, useState } from "react";
import { format } from "date-fns";
import {
  AlertCircle,
  Camera,
  Clock,
  Droplets,
  Loader2,
  PlusCircle,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { logUtilityReading } from "@/app/admin/utilities/actions";
import { Badge } from "@/components/ui/badge";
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

export interface UtilityOutletSummary {
  id: string;
  property_id: string;
  property_name: string;
  utility_type: "electricity" | "water";
  outlet_name: string;
  meter_number: string | null;
  unit: string;
  reading_frequency: "daily" | "weekly";
  starting_reading: number;
  is_three_phase: boolean;
  multiplier: number;
  is_active: boolean;
  latest_reading: number | null;
  latest_recorded_at: string | null;
  last_consumption: number | null;
  last_actual_consumption: number | null;
  total_consumption: number;
  total_actual_consumption: number;
  consumption_change_pct: number | null;
  latest_occupancy_rate: number | null;
  latest_photo_url: string | null;
  reading_count: number;
}

const MAX_IMAGE_DIMENSION = 1280;
const IMAGE_QUALITY = 0.8;

/**
 * Compresses an image client-side so mobile camera photos stay compact for server upload.
 */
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
          const baseName = file.name.replace(/\.[^/.]+$/, "") || "meter";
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

export function LogUtilityReadingModal({ outlet }: { outlet: UtilityOutletSummary }) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentReading, setCurrentReading] = useState("");
  const [occupancyRate, setOccupancyRate] = useState("");
  const [notes, setNotes] = useState("");
  const [allowReset, setAllowReset] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const previousReading =
    outlet.latest_reading !== null ? outlet.latest_reading : outlet.starting_reading;
  const parsedCurrent = currentReading.trim() === "" ? null : Number(currentReading);
  const delta =
    parsedCurrent !== null && Number.isFinite(parsedCurrent)
      ? parsedCurrent - previousReading
      : null;
  const isNegative = delta !== null && delta < 0;
  const effectiveMultiplier =
    outlet.utility_type === "electricity" && outlet.is_three_phase
      ? Number(outlet.multiplier || 1)
      : 1;
  const actualDelta = delta !== null ? delta * effectiveMultiplier : null;

  const clearPhoto = () => {
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const resetForm = () => {
    setCurrentReading("");
    setOccupancyRate("");
    setNotes("");
    setAllowReset(false);
    setError(null);
    clearPhoto();
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      resetForm();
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
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoFile(compressed);
    setPhotoPreview(URL.createObjectURL(compressed));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (parsedCurrent === null || !Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
      setError("Please enter a valid non-negative reading.");
      return;
    }

    if (isNegative && !allowReset) {
      setError(
        `Reading is lower than the previous reading (${previousReading.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${outlet.unit}). Check "Meter reset / rollover" to confirm.`
      );
      return;
    }

    const trimmedOccupancy = occupancyRate.trim();
    if (trimmedOccupancy !== "") {
      const parsedOccupancy = Number(trimmedOccupancy);
      if (
        !Number.isFinite(parsedOccupancy) ||
        parsedOccupancy < 0 ||
        parsedOccupancy > 100
      ) {
        setError("Occupancy rate must be between 0 and 100%.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("outlet_id", outlet.id);
      formData.append("current_reading", String(parsedCurrent));
      if (trimmedOccupancy !== "") {
        formData.append("occupancy_rate", trimmedOccupancy);
      }
      formData.append("notes", notes.trim());
      formData.append("allow_reset", String(allowReset));
      if (photoFile) {
        formData.append("photo", photoFile);
      }

      const result = await logUtilityReading(formData);
      if (result && "error" in result && result.error) {
        setError(result.error);
        return;
      }

      handleOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save reading.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isElectricity = outlet.utility_type === "electricity";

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
        <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Log Reading
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isElectricity ? (
              <Zap className="h-4 w-4 text-amber-500" />
            ) : (
              <Droplets className="h-4 w-4 text-sky-500" />
            )}
            Log Utility Reading
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {/* Outlet Info */}
          <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-sm">{outlet.outlet_name}</p>
                <p className="text-xs text-muted-foreground">{outlet.property_name}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge
                  className={
                    isElectricity
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                      : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                  }
                >
                  {isElectricity ? "Electricity" : "Water"}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  {outlet.reading_frequency}
                </Badge>
                {isElectricity && outlet.is_three_phase && (
                  <Badge className="bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300">
                    3-Phase (×{outlet.multiplier})
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t pt-2 text-xs">
              <span className="text-muted-foreground">
                {outlet.latest_reading !== null ? "Previous reading:" : "Starting reading:"}
              </span>
              <span className="font-semibold">
                {previousReading.toLocaleString(undefined, { maximumFractionDigits: 2 })}{" "}
                {outlet.unit}
                {outlet.latest_recorded_at && (
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    ({format(new Date(outlet.latest_recorded_at), "MMM d, yyyy h:mm a")})
                  </span>
                )}
              </span>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Current Reading */}
          <div className="space-y-2">
            <Label htmlFor={`reading-${outlet.id}`}>
              Current Meter Reading ({outlet.unit}) *
            </Label>
            <Input
              id={`reading-${outlet.id}`}
              type="number"
              step="0.01"
              min="0"
              required
              value={currentReading}
              onChange={(e) => {
                setError(null);
                setCurrentReading(e.target.value);
              }}
              placeholder={`e.g. ${(previousReading + 10).toFixed(2)}`}
            />

            {delta !== null && (
              <div
                className={`rounded-md border px-3 py-2 text-xs space-y-1 ${
                  isNegative
                    ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>Raw consumption:</span>
                  <span className="font-semibold">
                    {delta >= 0 ? "+" : ""}
                    {delta.toLocaleString(undefined, { maximumFractionDigits: 2 })} {outlet.unit}
                  </span>
                </div>
                {(outlet.is_three_phase || effectiveMultiplier !== 1) &&
                  actualDelta !== null && (
                    <div className="flex items-center justify-between border-t border-current/15 pt-1">
                      <span>Actual consumption (×{effectiveMultiplier}):</span>
                      <span className="font-semibold">
                        {actualDelta >= 0 ? "+" : ""}
                        {actualDelta.toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}{" "}
                        {outlet.unit}
                      </span>
                    </div>
                  )}
              </div>
            )}

            {isNegative && (
              <label className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allowReset}
                  onChange={(e) => setAllowReset(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-amber-600"
                />
                Meter reset / rollover (allow reading lower than previous)
              </label>
            )}
          </div>

          {/* Occupancy Rate */}
          <div className="space-y-2">
            <Label htmlFor={`occupancy-${outlet.id}`}>
              Occupancy Rate (%) (optional)
            </Label>
            <Input
              id={`occupancy-${outlet.id}`}
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={occupancyRate}
              onChange={(e) => {
                setError(null);
                setOccupancyRate(e.target.value);
              }}
              placeholder="e.g. 85"
            />
          </div>

          {/* Photo Upload / Camera Capture */}
          <div className="space-y-2">
            <Label>Meter Photo (optional)</Label>
            {photoPreview ? (
              <div className="relative rounded-md border overflow-hidden bg-slate-950">
                <img
                  src={photoPreview}
                  alt="Meter preview"
                  className="w-full max-h-56 object-contain"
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

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor={`notes-${outlet.id}`}>Notes (optional)</Label>
            <Textarea
              id={`notes-${outlet.id}`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Checked during morning rounds"
              rows={2}
            />
          </div>

          {/* Auto timestamp notice */}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            <span>Timestamp: Recorded automatically when saved</span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Reading
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
