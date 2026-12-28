"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Edit,
  Loader2,
  Plus,
  Upload,
  X,
} from "lucide-react";
import {
  createMaintenanceLog,
  updateMaintenanceLog,
} from "@/app/admin/repairs-maintenance/actions";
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

export type MaintenanceRecordType =
  | "repair"
  | "preventive_maintenance"
  | "inspection_service"
  | "replacement";

export type MaintenanceStatus =
  | "Scheduled"
  | "In Progress"
  | "Completed"
  | "Cancelled";

export interface MaintenanceLogItem {
  id: string;
  equipment_id: string;
  equipment_code: string;
  equipment_name: string;
  property_id: string | null;
  property_name: string;
  record_type: MaintenanceRecordType;
  title: string;
  description: string | null;
  parts_used: string | null;
  cost: number | null;
  performed_by_user_id: string | null;
  performed_by_name: string | null;
  technician_display: string;
  status: MaintenanceStatus;
  service_date: string;
  next_due_date: string | null;
  photo_url: string | null;
  created_at: string;
}

export interface MaintenanceEquipmentOption {
  id: string;
  equipment_code: string;
  equipment_name: string;
  property_id: string | null;
  property_name: string;
}

export interface PersonnelOption {
  id: string;
  full_name: string;
}

export const RECORD_TYPE_LABELS: Record<MaintenanceRecordType, string> = {
  repair: "Repair",
  preventive_maintenance: "Preventive Maintenance",
  inspection_service: "Inspection / Service",
  replacement: "Parts Replacement",
};

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

const MAX_IMAGE_DIMENSION = 1280;
const IMAGE_QUALITY = 0.8;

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
          const baseName = file.name.replace(/\.[^/.]+$/, "") || "maintenance";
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

function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

export function MaintenanceLogModal({
  mode,
  equipmentOptions,
  personnelOptions,
  fixedEquipmentId,
  initialLog,
  triggerLabel,
  triggerVariant = "default",
}: {
  mode: "create" | "edit";
  equipmentOptions: MaintenanceEquipmentOption[];
  personnelOptions: PersonnelOption[];
  fixedEquipmentId?: string;
  initialLog?: MaintenanceLogItem;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost";
}) {
  const isEdit = mode === "edit" && !!initialLog;
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [equipmentId, setEquipmentId] = useState(
    fixedEquipmentId || initialLog?.equipment_id || equipmentOptions[0]?.id || ""
  );
  const [recordType, setRecordType] = useState<MaintenanceRecordType>(
    initialLog?.record_type || "repair"
  );
  const [status, setStatus] = useState<MaintenanceStatus>(
    initialLog?.status || "Completed"
  );
  const [title, setTitle] = useState(initialLog?.title || "");
  const [serviceDate, setServiceDate] = useState(
    initialLog?.service_date || getTodayDateString()
  );
  const [nextDueDate, setNextDueDate] = useState(initialLog?.next_due_date || "");
  const [performedByUserId, setPerformedByUserId] = useState(
    initialLog?.performed_by_user_id || ""
  );
  const [performedByName, setPerformedByName] = useState(
    initialLog?.performed_by_name || ""
  );
  const [partsUsed, setPartsUsed] = useState(initialLog?.parts_used || "");
  const [cost, setCost] = useState(
    initialLog?.cost !== null && initialLog?.cost !== undefined
      ? String(initialLog.cost)
      : ""
  );
  const [description, setDescription] = useState(initialLog?.description || "");

  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(
    initialLog?.photo_url || null
  );
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const clearNewPhoto = () => {
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const resetFormFromProps = () => {
    setError(null);
    setEquipmentId(
      fixedEquipmentId || initialLog?.equipment_id || equipmentOptions[0]?.id || ""
    );
    setRecordType(initialLog?.record_type || "repair");
    setStatus(initialLog?.status || "Completed");
    setTitle(initialLog?.title || "");
    setServiceDate(initialLog?.service_date || getTodayDateString());
    setNextDueDate(initialLog?.next_due_date || "");
    setPerformedByUserId(initialLog?.performed_by_user_id || "");
    setPerformedByName(initialLog?.performed_by_name || "");
    setPartsUsed(initialLog?.parts_used || "");
    setCost(
      initialLog?.cost !== null && initialLog?.cost !== undefined
        ? String(initialLog.cost)
        : ""
    );
    setDescription(initialLog?.description || "");
    setExistingPhotoUrl(initialLog?.photo_url || null);
    setRemovePhoto(false);
    clearNewPhoto();
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      resetFormFromProps();
    } else {
      clearNewPhoto();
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
    setRemovePhoto(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const targetEquipmentId = fixedEquipmentId || equipmentId;
    if (!targetEquipmentId) {
      setError("Please select an equipment item.");
      return;
    }
    if (!title.trim()) {
      setError("Please enter a title describing the repair or maintenance.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      if (isEdit && initialLog) {
        formData.append("id", initialLog.id);
      }
      formData.append("equipment_id", targetEquipmentId);
      formData.append("record_type", recordType);
      formData.append("status", status);
      formData.append("title", title.trim());
      formData.append("service_date", serviceDate);
      formData.append("next_due_date", nextDueDate);
      formData.append("performed_by_user_id", performedByUserId);
      formData.append("performed_by_name", performedByName.trim());
      formData.append("parts_used", partsUsed.trim());
      formData.append("cost", cost.trim());
      formData.append("description", description.trim());
      if (removePhoto) {
        formData.append("remove_photo", "true");
      }
      if (photoFile) {
        formData.append("photo", photoFile);
      }

      const result = isEdit
        ? await updateMaintenanceLog(formData)
        : await createMaintenanceLog(formData);

      if (result && "error" in result && result.error) {
        setError(result.error);
        return;
      }

      setOpen(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to save maintenance record."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const lockedEquipment = fixedEquipmentId
    ? equipmentOptions.find((eq) => eq.id === fixedEquipmentId)
    : null;
  const activePreviewUrl = photoPreview || (!removePhoto ? existingPhotoUrl : null);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {isEdit ? (
        <DialogTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              title="Edit Maintenance Record"
            />
          }
        >
          <span className="sr-only">Edit</span>
          <Edit className="h-4 w-4" />
        </DialogTrigger>
      ) : (
        <DialogTrigger
          render={
            <Button
              variant={triggerVariant}
              size={triggerVariant === "default" ? "default" : "sm"}
              className={
                triggerVariant === "default"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : undefined
              }
            />
          }
        >
          <Plus className="mr-1.5 h-4 w-4" />
          {triggerLabel || "Log Repair / Maintenance"}
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Repair / Maintenance Record" : "Log Repair / Maintenance"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Equipment */}
          {fixedEquipmentId && lockedEquipment ? (
            <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <p className="font-semibold">
                {lockedEquipment.equipment_name}{" "}
                <span className="font-normal text-muted-foreground">
                  ({lockedEquipment.equipment_code})
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {lockedEquipment.property_name}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Equipment *</Label>
              <select
                value={equipmentId}
                onChange={(e) => setEquipmentId(e.target.value)}
                className={selectClassName}
                required
              >
                <option value="">Select equipment...</option>
                {equipmentOptions.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.equipment_code} — {eq.equipment_name} ({eq.property_name})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Record Type *</Label>
              <select
                value={recordType}
                onChange={(e) =>
                  setRecordType(e.target.value as MaintenanceRecordType)
                }
                className={selectClassName}
              >
                <option value="repair">Repair</option>
                <option value="preventive_maintenance">Preventive Maintenance</option>
                <option value="inspection_service">Inspection / Service</option>
                <option value="replacement">Parts Replacement</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Status *</Label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MaintenanceStatus)}
                className={selectClassName}
              >
                <option value="Scheduled">Scheduled</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Title / Summary *</Label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Replaced oil filter and spark plugs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Service Date *</Label>
              <Input
                type="date"
                required
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Next Due Date (optional)</Label>
              <Input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <Label>External Vendor / Name</Label>
              <Input
                value={performedByName}
                onChange={(e) => setPerformedByName(e.target.value)}
                placeholder="e.g. ABC Cooling Services"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Parts Used (optional)</Label>
              <Input
                value={partsUsed}
                onChange={(e) => setPartsUsed(e.target.value)}
                placeholder="e.g. Oil filter, 10W-40 oil"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Cost (optional)</Label>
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
            <Label>Work Done / Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe diagnostics, repair steps, observations, or follow-ups..."
              rows={3}
            />
          </div>

          {/* Photo upload */}
          <div className="space-y-2">
            <Label>Attachment Photo (optional)</Label>
            {activePreviewUrl ? (
              <div className="relative rounded-md border overflow-hidden bg-slate-950">
                <img
                  src={activePreviewUrl}
                  alt="Maintenance attachment"
                  className="w-full max-h-52 object-contain"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="absolute top-2 right-2 h-7 px-2"
                  onClick={() => {
                    if (photoPreview) {
                      clearNewPhoto();
                    } else {
                      setRemovePhoto(true);
                    }
                  }}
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
              {isEdit ? "Save Changes" : "Save Record"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
