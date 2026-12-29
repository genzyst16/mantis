"use client";

import { useState } from "react";
import {
  Check,
  DoorOpen,
  Edit,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  bulkCreatePropertyRooms,
  createPropertyRoom,
  deletePropertyRoom,
  updatePropertyRoom,
} from "@/app/admin/properties/rooms-actions";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface PropertyRoomItem {
  id: string;
  property_id: string;
  room_number: string;
  room_name: string | null;
  floor: string | null;
  room_type: string;
  status: "Active" | "Under Maintenance" | "Out of Order" | "Inactive";
  notes: string | null;
  equipment_count: number;
}

const ROOM_TYPES = [
  "Guest Room",
  "Suite",
  "Villa",
  "Dorm / Glamping",
  "Function / Conference",
  "Office",
  "Spa / Treatment",
  "Utility / Service",
  "Common Area",
  "Other",
];

const ROOM_STATUSES = [
  "Active",
  "Under Maintenance",
  "Out of Order",
  "Inactive",
] as const;

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

/**
 * Expands comma-separated entries and numeric ranges (e.g. "101-105, 201")
 * into an ordered array of unique room numbers.
 */
function parseRoomSpec(raw: string): string[] {
  const result: string[] = [];
  const parts = raw
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (start <= end && end - start <= 200) {
        const padLen =
          rangeMatch[1].startsWith("0") || rangeMatch[2].startsWith("0")
            ? Math.max(rangeMatch[1].length, rangeMatch[2].length)
            : 0;
        for (let n = start; n <= end; n++) {
          result.push(padLen > 0 ? String(n).padStart(padLen, "0") : String(n));
        }
        continue;
      }
    }
    result.push(part);
  }

  return Array.from(new Set(result));
}

function getRoomStatusBadge(status: PropertyRoomItem["status"]) {
  switch (status) {
    case "Active":
      return (
        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          Active
        </Badge>
      );
    case "Under Maintenance":
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          Maintenance
        </Badge>
      );
    case "Out of Order":
      return <Badge variant="destructive">Out of Order</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

export function PropertyRoomsModal({
  property,
  rooms,
  canManage,
}: {
  property: { id: string; property_name: string };
  rooms: PropertyRoomItem[];
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [formMode, setFormMode] = useState<"none" | "single" | "bulk">("none");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Single add fields
  const [roomNumber, setRoomNumber] = useState("");
  const [roomName, setRoomName] = useState("");
  const [floor, setFloor] = useState("");
  const [roomType, setRoomType] = useState("Guest Room");
  const [status, setStatus] = useState<PropertyRoomItem["status"]>("Active");

  // Bulk add fields
  const [bulkSpec, setBulkSpec] = useState("");
  const [bulkFloor, setBulkFloor] = useState("");
  const [bulkRoomType, setBulkRoomType] = useState("Guest Room");

  // Inline edit fields
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNumber, setEditNumber] = useState("");
  const [editName, setEditName] = useState("");
  const [editFloor, setEditFloor] = useState("");
  const [editType, setEditType] = useState("Guest Room");
  const [editStatus, setEditStatus] = useState<PropertyRoomItem["status"]>("Active");

  const startEdit = (room: PropertyRoomItem) => {
    setEditingId(room.id);
    setEditNumber(room.room_number);
    setEditName(room.room_name || "");
    setEditFloor(room.floor || "");
    setEditType(room.room_type || "Guest Room");
    setEditStatus(room.status);
  };

  const handleSingleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await createPropertyRoom({
      property_id: property.id,
      room_number: roomNumber,
      room_name: roomName,
      floor,
      room_type: roomType,
      status,
    });
    setIsSubmitting(false);

    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      setRoomNumber("");
      setRoomName("");
      setFloor("");
      setFormMode("none");
    }
  };

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseRoomSpec(bulkSpec);
    if (parsed.length === 0) {
      alert("Enter room numbers like 101, 102, 103 or a range like 101-110.");
      return;
    }

    setIsSubmitting(true);
    const res = await bulkCreatePropertyRooms(property.id, parsed, {
      floor: bulkFloor,
      room_type: bulkRoomType,
    });
    setIsSubmitting(false);

    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      setBulkSpec("");
      setBulkFloor("");
      setFormMode("none");
    }
  };

  const handleSaveEdit = async (roomId: string) => {
    setIsSubmitting(true);
    const res = await updatePropertyRoom(roomId, {
      room_number: editNumber,
      room_name: editName,
      floor: editFloor,
      room_type: editType,
      status: editStatus,
    });
    setIsSubmitting(false);

    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      setEditingId(null);
    }
  };

  const handleDelete = async (room: PropertyRoomItem) => {
    if (
      !confirm(
        `Delete room "${room.room_number}"? Tagged equipment will be untagged (not deleted).`
      )
    ) {
      return;
    }
    setIsSubmitting(true);
    const res = await deletePropertyRoom(room.id);
    setIsSubmitting(false);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <DoorOpen className="mr-1.5 h-3.5 w-3.5" />
        Rooms ({rooms.length})
      </DialogTrigger>

      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader className="flex flex-row items-center justify-between pr-8">
          <DialogTitle className="flex items-center gap-2">
            <DoorOpen className="h-5 w-5 text-emerald-600" />
            Rooms — {property.property_name}
          </DialogTitle>

          {canManage && (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={formMode === "single" ? "default" : "outline"}
                className={
                  formMode === "single"
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : undefined
                }
                onClick={() =>
                  setFormMode(formMode === "single" ? "none" : "single")
                }
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> Add Room
              </Button>
              <Button
                type="button"
                size="sm"
                variant={formMode === "bulk" ? "default" : "outline"}
                onClick={() =>
                  setFormMode(formMode === "bulk" ? "none" : "bulk")
                }
              >
                Bulk Add Rooms
              </Button>
            </div>
          )}
        </DialogHeader>

        {/* Single Add Form */}
        {canManage && formMode === "single" && (
          <form
            onSubmit={handleSingleAdd}
            className="rounded-lg border bg-muted/30 p-3 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div className="space-y-1">
              <Label className="text-xs">Room # *</Label>
              <Input
                required
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                placeholder="101"
                className="h-9"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Room Name (optional)</Label>
              <Input
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="e.g. Deluxe King"
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Floor</Label>
              <Input
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                placeholder="1F"
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Type</Label>
              <select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                className={selectClassName}
              >
                {ROOM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white h-9"
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </Button>
          </form>
        )}

        {/* Bulk Add Form */}
        {canManage && formMode === "bulk" && (
          <form
            onSubmit={handleBulkAdd}
            className="rounded-lg border bg-muted/30 p-3 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div className="space-y-1 sm:col-span-3">
              <Label className="text-xs">
                Room Numbers or Range * (e.g. `101-110` or `101, 102, 201`)
              </Label>
              <Input
                required
                value={bulkSpec}
                onChange={(e) => setBulkSpec(e.target.value)}
                placeholder="101-110, 201, 202"
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Floor</Label>
              <Input
                value={bulkFloor}
                onChange={(e) => setBulkFloor(e.target.value)}
                placeholder="1F"
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Type</Label>
              <select
                value={bulkRoomType}
                onChange={(e) => setBulkRoomType(e.target.value)}
                className={selectClassName}
              >
                {ROOM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white h-9"
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add Rooms"}
            </Button>
          </form>
        )}

        {/* Rooms List */}
        <div className="flex-1 overflow-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Room #</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Floor</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Equipment</TableHead>
                <TableHead>Status</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rooms.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canManage ? 7 : 6}
                    className="text-center text-muted-foreground py-8"
                  >
                    No rooms registered for this property yet.
                  </TableCell>
                </TableRow>
              ) : (
                rooms.map((room) => {
                  const isEditing = editingId === room.id;
                  return (
                    <TableRow key={room.id}>
                      <TableCell className="font-medium">
                        {isEditing ? (
                          <Input
                            value={editNumber}
                            onChange={(e) => setEditNumber(e.target.value)}
                            className="h-8 w-20"
                          />
                        ) : (
                          room.room_number
                        )}
                      </TableCell>
                      <TableCell>
                        {isEditing ? (
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-8 w-36"
                          />
                        ) : (
                          room.room_name || "—"
                        )}
                      </TableCell>
                      <TableCell>
                        {isEditing ? (
                          <Input
                            value={editFloor}
                            onChange={(e) => setEditFloor(e.target.value)}
                            className="h-8 w-16"
                          />
                        ) : (
                          room.floor || "—"
                        )}
                      </TableCell>
                      <TableCell>
                        {isEditing ? (
                          <select
                            value={editType}
                            onChange={(e) => setEditType(e.target.value)}
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          >
                            {ROOM_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-sm">{room.room_type}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {room.equipment_count} item
                          {room.equipment_count === 1 ? "" : "s"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {isEditing ? (
                          <select
                            value={editStatus}
                            onChange={(e) =>
                              setEditStatus(
                                e.target.value as PropertyRoomItem["status"]
                              )
                            }
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          >
                            {ROOM_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        ) : (
                          getRoomStatusBadge(room.status)
                        )}
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          {isEditing ? (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-emerald-600"
                                disabled={isSubmitting}
                                onClick={() => handleSaveEdit(room.id)}
                                title="Save"
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-slate-500"
                                onClick={() => setEditingId(null)}
                                title="Cancel"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0"
                                onClick={() => startEdit(room)}
                                title="Edit Room"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                                disabled={isSubmitting}
                                onClick={() => handleDelete(room)}
                                title="Delete Room"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
