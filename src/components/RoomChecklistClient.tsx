"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { addDays, format, subDays } from "date-fns";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  DoorOpen,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  deleteRoomChecklist,
  markRoomNotUsed,
  saveRoomDailyChecklist,
} from "@/app/admin/room-checklist/actions";
import { ClearRoomFindingModal } from "@/components/ClearRoomFindingModal";
import { ExportButtons } from "@/components/ExportButtons";
import {
  RoomChecklistHistoryModal,
  type RoomChecklistHistoryEntry,
} from "@/components/RoomChecklistHistoryModal";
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
import { Textarea } from "@/components/ui/textarea";

export interface ChecklistPropertyOption {
  id: string;
  property_name: string;
}

export interface RoomEquipmentBadge {
  id: string;
  equipment_code: string;
  equipment_name: string;
}

export interface ChecklistRoomItem {
  id: string;
  property_id: string;
  property_name: string;
  room_number: string;
  room_name: string | null;
  floor: string | null;
  room_type: string;
  status: string;
  equipment: RoomEquipmentBadge[];
}

export interface ChecklistEntryItem {
  key: string;
  label: string;
  kind: "standard" | "equipment";
  status: "Pass" | "Issue" | "N/A";
  note?: string;
}

export interface RoomChecklistRecord {
  id: string;
  room_id: string;
  room_number: string;
  room_name: string | null;
  property_id: string;
  property_name: string;
  check_date: string;
  was_used: boolean;
  overall_status: "Passed" | "Needs Attention" | "Out of Order" | "Not Used";
  checklist_items_json: ChecklistEntryItem[];
  remarks: string | null;
  photo_url: string | null;
  checked_by_name: string;
  checked_at: string;
  resolved_at: string | null;
  resolved_by_name: string | null;
  resolution_notes: string | null;
}

export interface RoomInspectionItemOption {
  key: string;
  label: string;
}

const STANDARD_ITEMS: RoomInspectionItemOption[] = [
  { key: "lighting_electrical", label: "Lighting & Electrical" },
  { key: "hvac_ac", label: "Air Conditioning / HVAC" },
  { key: "plumbing_water", label: "Plumbing & Water Pressure" },
  { key: "bathroom_drainage", label: "Bathroom & Drainage" },
  { key: "doors_locks_windows", label: "Doors, Locks & Windows" },
  { key: "tv_wifi_appliances", label: "TV, Wi-Fi & Appliances" },
  { key: "safety_smoke_detector", label: "Safety & Smoke Detector" },
];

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
          const baseName = file.name.replace(/\.[^/.]+$/, "") || "room";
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

function buildDefaultItems(
  room: ChecklistRoomItem,
  existing?: RoomChecklistRecord,
  inspectionItems?: RoomInspectionItemOption[]
): ChecklistEntryItem[] {
  const existingMap = new Map<string, ChecklistEntryItem>();
  if (existing && Array.isArray(existing.checklist_items_json)) {
    for (const item of existing.checklist_items_json) {
      if (item?.key) existingMap.set(item.key, item);
    }
  }

  const baseItems =
    inspectionItems && inspectionItems.length > 0
      ? inspectionItems
      : STANDARD_ITEMS;

  const standard: ChecklistEntryItem[] = baseItems.map((s) => {
    const prev = existingMap.get(s.key);
    return {
      key: s.key,
      label: s.label,
      kind: "standard",
      status: prev?.status || "Pass",
      note: prev?.note || "",
    };
  });

  const equipItems: ChecklistEntryItem[] = room.equipment.map((eq) => {
    const key = `eq_${eq.id}`;
    const prev = existingMap.get(key);
    return {
      key,
      label: `${eq.equipment_name} (${eq.equipment_code})`,
      kind: "equipment",
      status: prev?.status || "Pass",
      note: prev?.note || "",
    };
  });

  return [...standard, ...equipItems];
}

function getConditionBadge(status: RoomChecklistRecord["overall_status"]) {
  switch (status) {
    case "Passed":
      return (
        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          Passed
        </Badge>
      );
    case "Needs Attention":
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          Needs Attention
        </Badge>
      );
    case "Out of Order":
      return <Badge variant="destructive">Out of Order</Badge>;
    default:
      return <Badge variant="secondary">Not Used</Badge>;
  }
}

function RoomCheckModal({
  room,
  checkDate,
  existing,
  inspectionItems,
}: {
  room: ChecklistRoomItem;
  checkDate: string;
  existing?: RoomChecklistRecord;
  inspectionItems?: RoomInspectionItemOption[];
}) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [wasUsed, setWasUsed] = useState(existing ? existing.was_used : true);
  const [overallStatus, setOverallStatus] = useState<
    "Passed" | "Needs Attention" | "Out of Order"
  >(
    existing && existing.overall_status !== "Not Used"
      ? existing.overall_status
      : "Passed"
  );
  const [items, setItems] = useState<ChecklistEntryItem[]>(() =>
    buildDefaultItems(room, existing, inspectionItems)
  );
  const [remarks, setRemarks] = useState(existing?.remarks || "");
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(
    existing?.photo_url || null
  );
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const clearNewPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setError(null);
      setWasUsed(existing ? existing.was_used : true);
      setOverallStatus(
        existing && existing.overall_status !== "Not Used"
          ? existing.overall_status
          : "Passed"
      );
      setItems(buildDefaultItems(room, existing, inspectionItems));
      setRemarks(existing?.remarks || "");
      setExistingPhotoUrl(existing?.photo_url || null);
      setRemovePhoto(false);
      clearNewPhoto();
    } else {
      clearNewPhoto();
    }
  };

  const updateItemStatus = (key: string, status: ChecklistEntryItem["status"]) => {
    setItems((prev) => {
      const next = prev.map((it) => (it.key === key ? { ...it, status } : it));
      if (status === "Issue" && overallStatus === "Passed") {
        setOverallStatus("Needs Attention");
      }
      return next;
    });
  };

  const updateItemNote = (key: string, note: string) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, note } : it)));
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
    setRemovePhoto(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("room_id", room.id);
      formData.append("check_date", checkDate);
      formData.append("was_used", String(wasUsed));
      formData.append("overall_status", wasUsed ? overallStatus : "Not Used");
      formData.append("checklist_items_json", JSON.stringify(wasUsed ? items : []));
      formData.append("remarks", remarks.trim());
      if (removePhoto) formData.append("remove_photo", "true");
      if (photoFile) formData.append("photo", photoFile);

      const res = await saveRoomDailyChecklist(formData);
      if (res && "error" in res && res.error) {
        setError(res.error);
        return;
      }

      setOpen(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save room check.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const activePreviewUrl = photoPreview || (!removePhoto ? existingPhotoUrl : null);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            size="sm"
            variant={existing ? "outline" : "default"}
            className={
              existing
                ? undefined
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }
          />
        }
      >
        <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
        {existing ? "Update Check" : "Check Room"}
      </DialogTrigger>

      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DoorOpen className="h-5 w-5 text-emerald-600" />
            Room {room.room_number}
            {room.room_name ? ` — ${room.room_name}` : ""} ({room.property_name})
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-4 pr-1 pt-1">
          <div className="rounded-lg border bg-muted/40 px-3 py-2 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Check Date: <strong className="text-foreground">{checkDate}</strong>
            </span>
            <span className="text-muted-foreground">
              {room.room_type}
              {room.floor ? ` · ${room.floor}` : ""}
            </span>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Was room used? */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold">
              Was this room used on {checkDate}?
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWasUsed(true)}
                className={`rounded-lg border-2 p-2.5 text-sm font-medium transition-colors ${
                  wasUsed
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700"
                }`}
              >
                Yes — Room Was Used
              </button>
              <button
                type="button"
                onClick={() => setWasUsed(false)}
                className={`rounded-lg border-2 p-2.5 text-sm font-medium transition-colors ${
                  !wasUsed
                    ? "border-slate-500 bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                    : "border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700"
                }`}
              >
                No — Not Used
              </button>
            </div>
          </div>

          {wasUsed && (
            <>
              {/* Checklist Items */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Inspection Items</Label>
                <div className="space-y-2 rounded-lg border p-3 bg-muted/20">
                  {items.map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-col gap-1.5 pb-2 border-b last:border-b-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-sm">
                          <span className="font-medium">{item.label}</span>
                          {item.kind === "equipment" && (
                            <Badge variant="outline" className="text-[10px]">
                              Tagged Equipment
                            </Badge>
                          )}
                        </div>
                        <div className="flex gap-1">
                          {(["Pass", "Issue", "N/A"] as const).map((st) => (
                            <Button
                              key={st}
                              type="button"
                              size="sm"
                              variant={item.status === st ? "default" : "outline"}
                              className={
                                item.status === st
                                  ? st === "Pass"
                                    ? "h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                    : st === "Issue"
                                      ? "h-7 px-2.5 text-xs bg-red-600 hover:bg-red-700 text-white"
                                      : "h-7 px-2.5 text-xs bg-slate-600 hover:bg-slate-700 text-white"
                                  : "h-7 px-2.5 text-xs"
                              }
                              onClick={() => updateItemStatus(item.key, st)}
                            >
                              {st}
                            </Button>
                          ))}
                        </div>
                      </div>
                      {item.status === "Issue" && (
                        <Input
                          value={item.note || ""}
                          onChange={(e) => updateItemNote(item.key, e.target.value)}
                          placeholder="Describe the issue..."
                          className="h-7 text-xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Overall Condition */}
              <div className="space-y-1.5">
                <Label>Overall Room Condition</Label>
                <select
                  value={overallStatus}
                  onChange={(e) =>
                    setOverallStatus(
                      e.target.value as "Passed" | "Needs Attention" | "Out of Order"
                    )
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <option value="Passed">Passed</option>
                  <option value="Needs Attention">Needs Attention</option>
                  <option value="Out of Order">Out of Order</option>
                </select>
              </div>
            </>
          )}

          {/* Remarks */}
          <div className="space-y-1.5">
            <Label>Remarks (optional)</Label>
            <Textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Housekeeping or maintenance notes..."
              rows={2}
            />
          </div>

          {/* Photo */}
          <div className="space-y-2">
            <Label>Photo Attachment (optional)</Label>
            {activePreviewUrl ? (
              <div className="relative rounded-md border overflow-hidden bg-slate-950">
                <img
                  src={activePreviewUrl}
                  alt="Room check"
                  className="w-full max-h-48 object-contain"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="absolute top-2 right-2 h-7 px-2"
                  onClick={() => {
                    if (photoPreview) clearNewPhoto();
                    else setRemovePhoto(true);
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

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Room Check
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RoomChecklistClient({
  properties,
  rooms,
  checklists,
  history = [],
  inspectionItems = [],
  initialDate,
}: {
  properties: ChecklistPropertyOption[];
  rooms: ChecklistRoomItem[];
  checklists: RoomChecklistRecord[];
  history?: RoomChecklistHistoryEntry[];
  inspectionItems?: RoomInspectionItemOption[];
  initialDate: string;
}) {
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [selectedPropertyId, setSelectedPropertyId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  const needle = searchQuery.trim().toLowerCase();

  const shiftDate = (days: number) => {
    const base = new Date(`${selectedDate}T00:00:00`);
    const next = days >= 0 ? addDays(base, days) : subDays(base, Math.abs(days));
    setSelectedDate(format(next, "yyyy-MM-dd"));
  };

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (selectedPropertyId !== "all" && r.property_id !== selectedPropertyId) {
        return false;
      }
      if (needle) {
        const hay = [
          r.room_number,
          r.room_name || "",
          r.property_name,
          r.room_type,
          ...r.equipment.map((e) => `${e.equipment_code} ${e.equipment_name}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [rooms, selectedPropertyId, needle]);

  const checklistByRoomForDate = useMemo(() => {
    const map = new Map<string, RoomChecklistRecord>();
    for (const c of checklists) {
      if (c.check_date === selectedDate) {
        map.set(c.room_id, c);
      }
    }
    return map;
  }, [checklists, selectedDate]);

  const unresolvedPriorByRoom = useMemo(() => {
    const map = new Map<string, RoomChecklistRecord>();
    for (const c of checklists) {
      if (
        c.check_date < selectedDate &&
        c.overall_status === "Needs Attention" &&
        !c.resolved_at
      ) {
        const existing = map.get(c.room_id);
        if (!existing || c.check_date > existing.check_date) {
          map.set(c.room_id, c);
        }
      }
    }
    return map;
  }, [checklists, selectedDate]);

  const historyByRoom = useMemo(() => {
    const map = new Map<string, RoomChecklistHistoryEntry[]>();
    for (const h of history) {
      const arr = map.get(h.room_id) || [];
      arr.push(h);
      map.set(h.room_id, arr);
    }
    return map;
  }, [history]);

  const filteredHistory = useMemo(() => {
    return checklists.filter((c) => {
      if (selectedPropertyId !== "all" && c.property_id !== selectedPropertyId) {
        return false;
      }
      if (needle) {
        const hay = [
          c.room_number,
          c.room_name || "",
          c.property_name,
          c.checked_by_name,
          c.remarks || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [checklists, selectedPropertyId, needle]);

  const kpiStats = useMemo(() => {
    let usedChecked = 0;
    let issuesCount = 0;
    let pendingCount = 0;
    let notUsedCount = 0;

    for (const r of filteredRooms) {
      const rec = checklistByRoomForDate.get(r.id);
      if (!rec) {
        pendingCount += 1;
      } else if (!rec.was_used) {
        notUsedCount += 1;
      } else {
        usedChecked += 1;
        if (
          rec.overall_status === "Needs Attention" ||
          rec.overall_status === "Out of Order"
        ) {
          issuesCount += 1;
        }
      }
    }

    return {
      totalRooms: filteredRooms.length,
      usedChecked,
      issuesCount,
      pendingCount,
      notUsedCount,
    };
  }, [filteredRooms, checklistByRoomForDate]);

  const handleMarkNotUsed = async (room: ChecklistRoomItem) => {
    setMarkingId(room.id);
    const res = await markRoomNotUsed(room.id, selectedDate);
    setMarkingId(null);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    if (!confirm("Delete this room checklist record?")) return;
    setDeletingId(id);
    const res = await deleteRoomChecklist(id);
    setDeletingId(null);
    if (res && "error" in res && res.error) alert(res.error);
  };

  // Exports
  const excelData = filteredHistory.map((c) => ({
    Date: c.check_date,
    Property: c.property_name,
    Room: c.room_name ? `${c.room_number} - ${c.room_name}` : c.room_number,
    Used: c.was_used ? "Yes" : "No",
    Condition: c.overall_status,
    "Checked By": c.checked_by_name,
    "Checked At": format(new Date(c.checked_at), "yyyy-MM-dd HH:mm"),
    Remarks: c.remarks || "",
  }));

  const pdfColumns = ["Date", "Property", "Room", "Used", "Status", "Checked By"];
  const pdfRows = filteredHistory.map((c) => [
    c.check_date,
    c.property_name,
    c.room_name ? `${c.room_number} - ${c.room_name}` : c.room_number,
    c.was_used ? "Yes" : "No",
    c.overall_status,
    c.checked_by_name,
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardCheck className="h-7 w-7 text-emerald-600" />
            Daily Room Checklist
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Check rooms daily whenever used, including tagged in-room equipment.
          </p>
        </div>

        <Link href="/admin/properties">
          <Button variant="outline">
            <DoorOpen className="mr-2 h-4 w-4" /> Manage Rooms
          </Button>
        </Link>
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

      {/* Date Navigation & Search */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9"
              onClick={() => shiftDate(-1)}
              title="Previous day"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="h-9 w-40"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9"
              onClick={() => shiftDate(1)}
              title="Next day"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setSelectedDate(initialDate)}
            >
              Today
            </Button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search room or equipment..."
              className="pl-8 h-9"
            />
          </div>
        </div>

        <ExportButtons
          filename="MANTIS_Room_Checklists"
          pdfTitle="MANTIS Daily Room Checklist Report"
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
              <span>Total Rooms</span>
              <DoorOpen className="h-4 w-4 text-slate-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.totalRooms}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Used &amp; Checked</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {kpiStats.usedChecked}
              {kpiStats.notUsedCount > 0 && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  ({kpiStats.notUsedCount} not used)
                </span>
              )}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Needs Attention / OOO</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.issuesCount}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Pending Check</span>
              <Clock className="h-4 w-4 text-sky-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpiStats.pendingCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="daily" className="w-full space-y-4">
        <TabsList>
          <TabsTrigger value="daily">Daily Room Check</TabsTrigger>
          <TabsTrigger value="history">Checklist History</TabsTrigger>
        </TabsList>

        {/* Tab 1: Daily Check */}
        <TabsContent value="daily" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Rooms for {selectedDate}</CardTitle>
              <CardDescription>
                Click &ldquo;Check Room&rdquo; for used rooms to inspect standard items and any tagged equipment.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Property</TableHead>
                    <TableHead>Room</TableHead>
                    <TableHead>Floor / Type</TableHead>
                    <TableHead>Installed Equipment</TableHead>
                    <TableHead>Used?</TableHead>
                    <TableHead>Condition</TableHead>
                    <TableHead>Checked By</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRooms.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-slate-500 py-8">
                        No rooms found. Add rooms under{" "}
                        <Link href="/admin/properties" className="text-emerald-600 underline">
                          Properties → Rooms
                        </Link>
                        .
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRooms.map((room) => {
                      const record = checklistByRoomForDate.get(room.id);
                      const unresolvedPrior = unresolvedPriorByRoom.get(room.id);
                      const roomLabel = room.room_name
                        ? `Room ${room.room_number} (${room.room_name})`
                        : `Room ${room.room_number}`;
                      return (
                        <TableRow
                          key={room.id}
                          className={
                            unresolvedPrior
                              ? "bg-amber-50/40 dark:bg-amber-950/15"
                              : undefined
                          }
                        >
                          <TableCell className="text-sm">{room.property_name}</TableCell>
                          <TableCell>
                            <div className="font-medium">Room {room.room_number}</div>
                            {room.room_name && (
                              <div className="text-xs text-muted-foreground">
                                {room.room_name}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {room.floor ? `${room.floor} · ` : ""}
                            {room.room_type}
                          </TableCell>
                          <TableCell>
                            {room.equipment.length === 0 ? (
                              <span className="text-xs text-muted-foreground">—</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {room.equipment.slice(0, 3).map((eq) => (
                                  <Badge
                                    key={eq.id}
                                    variant="outline"
                                    className="text-[10px] font-normal"
                                  >
                                    {eq.equipment_code}
                                  </Badge>
                                ))}
                                {room.equipment.length > 3 && (
                                  <span className="text-[10px] text-muted-foreground">
                                    +{room.equipment.length - 3} more
                                  </span>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {!record ? (
                              <Badge variant="outline" className="text-muted-foreground">
                                Pending
                              </Badge>
                            ) : record.was_used ? (
                              <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                Used
                              </Badge>
                            ) : (
                              <Badge variant="secondary">Not Used</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {record ? getConditionBadge(record.overall_status) : "—"}
                            {unresolvedPrior && (
                              <div className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                Clear prior finding ({unresolvedPrior.check_date})
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {record ? (
                              <div>
                                <div>{record.checked_by_name}</div>
                                <div className="text-[11px] text-muted-foreground">
                                  {format(new Date(record.checked_at), "h:mm a")}
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <RoomChecklistHistoryModal
                                roomLabel={roomLabel}
                                propertyName={room.property_name}
                                selectedDate={selectedDate}
                                history={historyByRoom.get(room.id) || []}
                              />
                              {unresolvedPrior ? (
                                <ClearRoomFindingModal
                                  roomLabel={roomLabel}
                                  finding={unresolvedPrior}
                                />
                              ) : (
                                <>
                                  <RoomCheckModal
                                    room={room}
                                    checkDate={selectedDate}
                                    existing={record}
                                    inspectionItems={inspectionItems}
                                  />
                                  {(!record || record.was_used) && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="text-xs text-slate-500"
                                      disabled={markingId === room.id}
                                      onClick={() => handleMarkNotUsed(room)}
                                    >
                                      Not Used
                                    </Button>
                                  )}
                                </>
                              )}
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

        {/* Tab 2: History */}
        <TabsContent value="history" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Checklist History</CardTitle>
              <CardDescription>
                Chronological log of all daily room checks across dates.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Room</TableHead>
                    <TableHead>Used?</TableHead>
                    <TableHead>Condition</TableHead>
                    <TableHead>Checked By</TableHead>
                    <TableHead>Remarks</TableHead>
                    <TableHead>Photo</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHistory.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-slate-500 py-8">
                        No room checklists recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredHistory.map((rec) => (
                      <TableRow key={rec.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {rec.check_date}
                        </TableCell>
                        <TableCell className="text-sm">{rec.property_name}</TableCell>
                        <TableCell className="text-sm font-medium">
                          Room {rec.room_number}
                          {rec.room_name ? ` (${rec.room_name})` : ""}
                        </TableCell>
                        <TableCell>
                          {rec.was_used ? (
                            <Badge className="bg-emerald-100 text-emerald-800">Used</Badge>
                          ) : (
                            <Badge variant="secondary">Not Used</Badge>
                          )}
                        </TableCell>
                        <TableCell>{getConditionBadge(rec.overall_status)}</TableCell>
                        <TableCell className="text-xs">{rec.checked_by_name}</TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">
                          {rec.remarks || "—"}
                        </TableCell>
                        <TableCell>
                          {rec.photo_url ? (
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  url: rec.photo_url!,
                                  title: `Room ${rec.room_number} — ${rec.check_date}`,
                                })
                              }
                            >
                              <img
                                src={rec.photo_url}
                                alt={`Room ${rec.room_number}`}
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
                            disabled={deletingId === rec.id}
                            onClick={() => handleDeleteRecord(rec.id)}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
