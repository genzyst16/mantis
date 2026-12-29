"use client";

import { useState } from "react";
import Link from "next/link";
import { Edit, Loader2 } from "lucide-react";
import { updateEquipment } from "@/app/actions/phase4";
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
import { isGeneratorSetsCategory } from "@/lib/equipment";

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export function EditEquipmentModal({
  equipment,
  properties,
  categories,
  rooms = [],
}: {
  equipment: any;
  properties: { id: string; property_name: string }[];
  categories: { id: string; name: string }[];
  rooms?: { id: string; property_id: string; room_number: string; room_name?: string | null }[];
}) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [code, setCode] = useState(equipment.equipment_code || "");
  const [name, setName] = useState(equipment.equipment_name || "");
  const [category, setCategory] = useState(equipment.equipment_category || "");
  const [propertyId, setPropertyId] = useState(equipment.property_id || "");
  const [roomId, setRoomId] = useState(equipment.room_id || "");
  const [loadCapacity, setLoadCapacity] = useState(equipment.load_capacity || "");
  const [status, setStatus] = useState(equipment.status || "Active");

  const showLoadCapacity = isGeneratorSetsCategory(category);
  const propertyRooms = rooms.filter((r) => r.property_id === propertyId);

  const handleOpenChange = (val: boolean) => {
    setOpen(val);
    if (val) {
      setCode(equipment.equipment_code || "");
      setName(equipment.equipment_name || "");
      setCategory(equipment.equipment_category || "");
      setPropertyId(equipment.property_id || "");
      setRoomId(equipment.room_id || "");
      setLoadCapacity(equipment.load_capacity || "");
      setStatus(equipment.status || "Active");
    }
  };

  const handleCategoryChange = (value: string) => {
    setCategory(value);
    if (!isGeneratorSetsCategory(value)) {
      setLoadCapacity("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId) {
      alert("Please select a property");
      return;
    }

    setIsSubmitting(true);
    const result = await updateEquipment(equipment.id, {
      equipment_code: code,
      equipment_name: name,
      equipment_category: category,
      property_id: propertyId,
      room_id: roomId || null,
      load_capacity: showLoadCapacity ? loadCapacity : undefined,
      status,
    });
    setIsSubmitting(false);

    if (result && "error" in result && result.error) {
      alert(result.error);
    } else {
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            title="Edit Equipment"
          />
        }
      >
        <span className="sr-only">Edit</span>
        <Edit className="h-4 w-4" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Equipment</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label htmlFor={`edit-eq-property-${equipment.id}`}>Property</Label>
            <select
              id={`edit-eq-property-${equipment.id}`}
              value={propertyId}
              onChange={(e) => {
                setPropertyId(e.target.value);
                setRoomId("");
              }}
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

          <div className="space-y-2">
            <Label htmlFor={`edit-eq-room-${equipment.id}`}>
              Installed in Room (optional)
            </Label>
            <select
              id={`edit-eq-room-${equipment.id}`}
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              disabled={!propertyId || propertyRooms.length === 0}
              className={selectClassName}
            >
              {!propertyId ? (
                <option value="">Select a property first...</option>
              ) : propertyRooms.length === 0 ? (
                <option value="">No rooms added for this property</option>
              ) : (
                <>
                  <option value="">Not installed in a specific room</option>
                  {propertyRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      Room {r.room_number}
                      {r.room_name ? ` — ${r.room_name}` : ""}
                    </option>
                  ))}
                </>
              )}
            </select>
            {propertyId && propertyRooms.length === 0 && (
              <p className="text-[11px] text-muted-foreground">
                No rooms configured yet.{" "}
                <Link
                  href="/admin/properties"
                  className="text-emerald-600 hover:underline"
                >
                  Manage rooms in Properties
                </Link>
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-eq-code-${equipment.id}`}>
              Equipment Code / Tag Number
            </Label>
            <Input
              id={`edit-eq-code-${equipment.id}`}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. GEN-001"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-eq-name-${equipment.id}`}>Equipment Name</Label>
            <Input
              id={`edit-eq-name-${equipment.id}`}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Main Generator"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-eq-category-${equipment.id}`}>Category</Label>
            <select
              id={`edit-eq-category-${equipment.id}`}
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className={selectClassName}
            >
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {showLoadCapacity && (
            <div className="space-y-2">
              <Label htmlFor={`edit-eq-load-${equipment.id}`}>Load Capacity</Label>
              <Input
                id={`edit-eq-load-${equipment.id}`}
                value={loadCapacity}
                onChange={(e) => setLoadCapacity(e.target.value)}
                placeholder="e.g. 500 kVA or 400 kW"
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor={`edit-eq-status-${equipment.id}`}>Status</Label>
            <select
              id={`edit-eq-status-${equipment.id}`}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={selectClassName}
            >
              <option value="Active">Active</option>
              <option value="Archived">Archived</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save Changes
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
