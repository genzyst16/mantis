"use client";

import { useMemo, useRef, useState } from "react";
import { addDays, format, subDays } from "date-fns";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  DoorOpen,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  markRoomNotUsed,
  saveRoomDailyChecklist,
} from "@/app/admin/room-checklist/actions";
import { ClearRoomFindingModal } from "@/components/ClearRoomFindingModal";
import {
  RoomChecklistHistoryModal,
  type RoomChecklistHistoryEntry,
} from "@/components/RoomChecklistHistoryModal";
import type {
  ChecklistEntryItem,
  ChecklistPropertyOption,
  ChecklistRoomItem,
  RoomChecklistRecord,
  RoomInspectionItemOption,
} from "@/components/RoomChecklistClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

const STANDARD_ITEMS = [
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
          const baseName = file.name.replace(/\.[^/.]+$/, "") || "room-check";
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

function buildInitialItems(
  room: ChecklistRoomItem,
  existing?: RoomChecklistRecord,
  inspectionItems?: RoomInspectionItemOption[]
): ChecklistEntryItem[] {
  const existingMap = new Map<string, ChecklistEntryItem>();
  for (const item of existing?.checklist_items_json || []) {
    if (item && item.key) existingMap.set(item.key, item);
  }

  const baseItems =
    inspectionItems && inspectionItems.length > 0
      ? inspectionItems
      : STANDARD_ITEMS;

  const standardEntries: ChecklistEntryItem[] = baseItems.map((std) => {
    const prev = existingMap.get(std.key);
    return {
      key: std.key,
      label: std.label,
      kind: "standard",
      status: prev?.status || "Pass",
      note: prev?.note || "",
    };
  });

  const equipmentEntries: ChecklistEntryItem[] = room.equipment.map((eq) => {
    const key = `eq:${eq.id}`;
    const prev = existingMap.get(key);
    return {
      key,
      label: `${eq.equipment_name} (${eq.equipment_code})`,
      kind: "equipment",
      status: prev?.status || "Pass",
      note: prev?.note || "",
    };
  });

  return [...standardEntries, ...equipmentEntries];
}

function getStatusBadge(record?: RoomChecklistRecord) {
  if (!record) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        Pending
      </Badge>
    );
  }
  switch (record.overall_status) {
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

function MobileRoomCheckModal({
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
  const [wasUsed, setWasUsed] = useState<boolean>(existing ? existing.was_used : true);
  const [overallStatus, setOverallStatus] = useState<string>(
    existing && existing.overall_status !== "Not Used"
      ? existing.overall_status
      : "Passed"
  );
  const [items, setItems] = useState<ChecklistEntryItem[]>(() =>
    buildInitialItems(room, existing, inspectionItems)
  );
  const [remarks, setRemarks] = useState(existing?.remarks || "");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    existing?.photo_url || null
  );
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setWasUsed(existing ? existing.was_used : true);
      setOverallStatus(
        existing && existing.overall_status !== "Not Used"
          ? existing.overall_status
          : "Passed"
      );
      setItems(buildInitialItems(room, existing, inspectionItems));
      setRemarks(existing?.remarks || "");
      setPhotoFile(null);
      setPhotoPreview(existing?.photo_url || null);
      setRemovePhoto(false);
      setError(null);
    } else if (photoFile && photoPreview?.startsWith("blob:")) {
      URL.revokeObjectURL(photoPreview);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }
    setError(null);
    const compressed = await compressImage(file);
    if (photoFile && photoPreview?.startsWith("blob:")) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoFile(compressed);
    setPhotoPreview(URL.createObjectURL(compressed));
    setRemovePhoto(false);
  };

  const updateItemStatus = (
    key: string,
    status: "Pass" | "Issue" | "N/A"
  ) => {
    setItems((prev) => {
      const next = prev.map((it) =>
        it.key === key
          ? { ...it, status, note: status === "Issue" ? it.note || "" : "" }
          : it
      );
      const hasIssue = next.some((it) => it.status === "Issue");
      if (hasIssue && overallStatus === "Passed") {
        setOverallStatus("Needs Attention");
      }
      return next;
    });
  };

  const updateItemNote = (key: string, note: string) => {
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, note } : it))
    );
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
      formData.append("remove_photo", String(removePhoto));
      if (photoFile) {
        formData.append("photo", photoFile);
      }

      const res = await saveRoomDailyChecklist(formData);
      if (res && "error" in res && res.error) {
        setError(res.error);
        return;
      }
      handleOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save checklist.");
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
        <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
        {existing ? "Update" : "Check Room"}
      </DialogTrigger>

      <DialogContent className="w-[94vw] max-w-lg max-h-[90vh] overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>
            Room {room.room_number}
            {room.room_name ? ` — ${room.room_name}` : ""}
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            {room.property_name} · {checkDate}
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Used today toggle */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase text-muted-foreground">
              Was this room used today?
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={wasUsed ? "default" : "outline"}
                onClick={() => setWasUsed(true)}
                className={
                  wasUsed ? "bg-emerald-600 hover:bg-emerald-700 text-white" : undefined
                }
              >
                Yes — Used
              </Button>
              <Button
                type="button"
                variant={!wasUsed ? "default" : "outline"}
                onClick={() => setWasUsed(false)}
                className={
                  !wasUsed ? "bg-slate-700 hover:bg-slate-800 text-white" : undefined
                }
              >
                No — Not Used
              </Button>
            </div>
          </div>

          {wasUsed && (
            <>
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase text-muted-foreground">
                  Checklist Items
                </Label>
                <div className="divide-y rounded-lg border">
                  {items.map((item) => (
                    <div key={item.key} className="p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium leading-tight">
                            {item.label}
                          </p>
                          {item.kind === "equipment" && (
                            <span className="text-[10px] text-sky-600">
                              Tagged Equipment
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {(["Pass", "Issue", "N/A"] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => updateItemStatus(item.key, st)}
                              className={`rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
                                item.status === st
                                  ? st === "Pass"
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : st === "Issue"
                                    ? "bg-red-600 text-white border-red-600"
                                    : "bg-slate-600 text-white border-slate-600"
                                  : "bg-background text-muted-foreground border-input"
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                      {item.status === "Issue" && (
                        <Input
                          value={item.note || ""}
                          onChange={(e) => updateItemNote(item.key, e.target.value)}
                          placeholder="Reason / issue details..."
                          className="h-8 text-xs border-red-200 focus-visible:border-red-400"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Overall Status</Label>
                <select
                  value={overallStatus}
                  onChange={(e) => setOverallStatus(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <option value="Passed">Passed</option>
                  <option value="Needs Attention">Needs Attention</option>
                  <option value="Out of Order">Out of Order</option>
                </select>
              </div>
            </>
          )}

          {/* Photo upload */}
          <div className="space-y-2">
            <Label>Photo (optional)</Label>
            {photoPreview ? (
              <div className="relative rounded-md border overflow-hidden bg-slate-950">
                <img
                  src={photoPreview}
                  alt="Room check preview"
                  className="w-full max-h-48 object-contain"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="absolute top-2 right-2 h-7 px-2"
                  onClick={() => {
                    if (photoFile && photoPreview?.startsWith("blob:")) {
                      URL.revokeObjectURL(photoPreview);
                    }
                    setPhotoFile(null);
                    setPhotoPreview(null);
                    setRemovePhoto(true);
                  }}
                >
                  <X className="h-3.5 w-3.5 mr-1" /> Remove
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-dashed border-slate-300 bg-background px-3 text-xs font-medium hover:bg-muted">
                  <Upload className="h-4 w-4" />
                  Upload
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    className="sr-only"
                  />
                </label>
                <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-dashed border-slate-300 bg-background px-3 text-xs font-medium hover:bg-muted">
                  <Camera className="h-4 w-4" />
                  Take Photo
                  <input
                    ref={cameraRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoChange}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Remarks */}
          <div className="space-y-1.5">
            <Label>Remarks (optional)</Label>
            <Textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              placeholder="Notes on room condition or usage..."
            />
          </div>

          <Button
            type="submit"
            className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-white"
            disabled={isSubmitting}
          >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Checklist
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DashboardRoomChecklistClient({
  properties,
  rooms,
  checklists,
  history = [],
  inspectionItems = [],
}: {
  properties: ChecklistPropertyOption[];
  rooms: ChecklistRoomItem[];
  checklists: RoomChecklistRecord[];
  history?: RoomChecklistHistoryEntry[];
  inspectionItems?: RoomInspectionItemOption[];
}) {
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    properties.length === 1 ? properties[0].id : "all"
  );
  const [search, setSearch] = useState("");
  const [markingId, setMarkingId] = useState<string | null>(null);

  const checklistByRoomDate = useMemo(() => {
    const map = new Map<string, RoomChecklistRecord>();
    for (const c of checklists) {
      map.set(`${c.room_id}::${c.check_date}`, c);
    }
    return map;
  }, [checklists]);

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

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (selectedPropertyId !== "all" && r.property_id !== selectedPropertyId) {
        return false;
      }
      if (q) {
        const hay = `${r.room_number} ${r.room_name || ""} ${r.floor || ""} ${r.room_type}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rooms, selectedPropertyId, search]);

  const stats = useMemo(() => {
    let checked = 0;
    let used = 0;
    let issues = 0;
    for (const r of filteredRooms) {
      const rec = checklistByRoomDate.get(`${r.id}::${selectedDate}`);
      if (!rec) continue;
      checked++;
      if (rec.was_used) used++;
      if (
        rec.overall_status === "Needs Attention" ||
        rec.overall_status === "Out of Order"
      ) {
        issues++;
      }
    }
    return { total: filteredRooms.length, checked, used, issues };
  }, [filteredRooms, checklistByRoomDate, selectedDate]);

  const handleQuickNotUsed = async (roomId: string) => {
    setMarkingId(roomId);
    const res = await markRoomNotUsed(roomId, selectedDate);
    setMarkingId(null);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  const shiftDate = (delta: number) => {
    const base = new Date(`${selectedDate}T00:00:00`);
    const next = delta > 0 ? addDays(base, delta) : subDays(base, Math.abs(delta));
    setSelectedDate(format(next, "yyyy-MM-dd"));
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-emerald-600" />
          Room Checklist
        </h2>
        <p className="text-xs text-muted-foreground">
          {properties.length === 1
            ? `Showing rooms for ${properties[0].property_name}`
            : `Showing rooms for your ${properties.length} tagged properties`}
        </p>
      </div>

      {properties.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="text-center">
            <DoorOpen className="h-10 w-10 text-muted-foreground mx-auto mb-2 opacity-60" />
            <CardTitle className="text-base">No Property Assigned</CardTitle>
            <CardDescription>
              No property is tagged to your account yet. Contact your
              administrator to tag your property.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          {/* Date Switcher */}
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={() => shiftDate(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || todayStr)}
              className="h-9 text-sm"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={() => shiftDate(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            {selectedDate !== todayStr && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => setSelectedDate(todayStr)}
              >
                Today
              </Button>
            )}
          </div>

          {/* Property Pills (when tagged to multiple) */}
          {properties.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedPropertyId("all")}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                  selectedPropertyId === "all"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                All ({properties.length})
              </button>
              {properties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPropertyId(p.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                    selectedPropertyId === p.id
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {p.property_name}
                </button>
              ))}
            </div>
          )}

          {/* 4-Tile Summary */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-lg border bg-white dark:bg-slate-900 p-2">
              <p className="text-[10px] text-muted-foreground">Rooms</p>
              <p className="text-base font-bold">{stats.total}</p>
            </div>
            <div className="rounded-lg border bg-white dark:bg-slate-900 p-2">
              <p className="text-[10px] text-muted-foreground">Checked</p>
              <p className="text-base font-bold text-emerald-600">{stats.checked}</p>
            </div>
            <div className="rounded-lg border bg-white dark:bg-slate-900 p-2">
              <p className="text-[10px] text-muted-foreground">Used</p>
              <p className="text-base font-bold text-sky-600">{stats.used}</p>
            </div>
            <div className="rounded-lg border bg-white dark:bg-slate-900 p-2">
              <p className="text-[10px] text-muted-foreground">Issues</p>
              <p className="text-base font-bold text-amber-600">{stats.issues}</p>
            </div>
          </div>

          {/* Room Search */}
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search room number or name..."
              className="pl-8 h-9"
            />
          </div>

          {/* Room Cards */}
          {filteredRooms.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                <CheckCircle2 className="h-8 w-8 mx-auto mb-2 opacity-40" />
                No rooms found for this selection.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {filteredRooms.map((room) => {
                const record = checklistByRoomDate.get(
                  `${room.id}::${selectedDate}`
                );
                const unresolvedPrior = unresolvedPriorByRoom.get(room.id);
                const roomLabel = room.room_name
                  ? `Room ${room.room_number} (${room.room_name})`
                  : `Room ${room.room_number}`;
                return (
                  <Card
                    key={room.id}
                    className={
                      unresolvedPrior
                        ? "border-amber-300 bg-amber-50/30 dark:border-amber-900/60 dark:bg-amber-950/15"
                        : undefined
                    }
                  >
                    <CardContent className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm">
                            Room {room.room_number}
                            {room.room_name ? ` — ${room.room_name}` : ""}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {properties.length > 1 ? `${room.property_name} · ` : ""}
                            {room.floor ? `${room.floor} · ` : ""}
                            {room.room_type}
                          </p>
                        </div>
                        {getStatusBadge(record)}
                      </div>

                      {unresolvedPrior && (
                        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                          <span>
                            Unresolved <strong>Needs Attention</strong> finding
                            from <strong>{unresolvedPrior.check_date}</strong>.
                            Clear it first before updating {selectedDate}.
                          </span>
                        </div>
                      )}

                      {room.equipment.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {room.equipment.map((eq) => (
                            <Badge
                              key={eq.id}
                              variant="outline"
                              className="text-[10px] font-normal"
                            >
                              {eq.equipment_name}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {record?.remarks && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 bg-muted/50 rounded px-2.5 py-1.5">
                          {record.remarks}
                        </p>
                      )}

                      {record?.photo_url && (
                        <a
                          href={record.photo_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block"
                        >
                          <img
                            src={record.photo_url}
                            alt={`Room ${room.room_number}`}
                            className="h-16 w-16 rounded border object-cover"
                          />
                        </a>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-2 border-t">
                        <RoomChecklistHistoryModal
                          roomLabel={roomLabel}
                          propertyName={room.property_name}
                          selectedDate={selectedDate}
                          history={historyByRoom.get(room.id) || []}
                        />
                        <div className="flex items-center gap-2">
                          {unresolvedPrior ? (
                            <ClearRoomFindingModal
                              roomLabel={roomLabel}
                              finding={unresolvedPrior}
                            />
                          ) : (
                            <>
                              {!record && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={markingId === room.id}
                                  onClick={() => handleQuickNotUsed(room.id)}
                                >
                                  {markingId === room.id && (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                  )}
                                  Not Used
                                </Button>
                              )}
                              <MobileRoomCheckModal
                                room={room}
                                checkDate={selectedDate}
                                existing={record}
                                inspectionItems={inspectionItems}
                              />
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
