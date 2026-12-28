"use client";

import { useState } from "react";
import { AlertCircle, Edit, Loader2, Plus } from "lucide-react";
import { createHvacUnit, updateHvacUnit } from "@/app/admin/hvac/actions";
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

export const HVAC_TYPES = [
  "Split Type",
  "Window Type",
  "Cassette",
  "Floor Standing",
  "VRF / VRV",
  "Chiller",
  "AHU / FCU",
  "Package Unit",
  "Exhaust / Ventilation",
  "Other",
] as const;

export const HVAC_STATUSES = [
  "Operational",
  "Needs Cleaning",
  "Under Repair",
  "Out of Service",
  "Decommissioned",
] as const;

export const HVAC_SERVICE_TYPES = [
  "Filter Cleaning",
  "General Cleaning / Chemical Wash",
  "Freon / Refrigerant Top-Up",
  "Leak Check",
  "Repair / Troubleshooting",
  "Parts Replacement",
  "Preventive Checkup",
] as const;

export type HvacType = (typeof HVAC_TYPES)[number];
export type HvacUnitStatus = (typeof HVAC_STATUSES)[number];
export type HvacServiceType = (typeof HVAC_SERVICE_TYPES)[number];
export type HvacServiceStatus = "Scheduled" | "In Progress" | "Completed" | "Cancelled";

export interface HvacPropertyOption {
  id: string;
  property_name: string;
  property_code?: string | null;
}

export interface HvacPersonnelOption {
  id: string;
  full_name: string;
}

export interface HvacUnitItem {
  id: string;
  property_id: string;
  property_name: string;
  equipment_id: string | null;
  unit_code: string;
  unit_name: string;
  location_room: string | null;
  hvac_type: HvacType;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  cooling_capacity: string | null;
  refrigerant_type: string | null;
  install_date: string | null;
  warranty_expiry: string | null;
  cleaning_interval_days: number;
  last_service_date: string | null;
  next_service_due: string | null;
  status: HvacUnitStatus;
  notes: string | null;
  service_count: number;
  total_service_cost: number;
  total_refrigerant_kg: number;
}

export interface HvacServiceLogItem {
  id: string;
  unit_id: string;
  unit_code: string;
  unit_name: string;
  property_id: string;
  property_name: string;
  service_type: HvacServiceType;
  service_date: string;
  next_due_date: string | null;
  supply_temp_c: number | null;
  ambient_temp_c: number | null;
  refrigerant_added_kg: number | null;
  psi_reading: string | null;
  filter_condition: string | null;
  coil_condition: string | null;
  drain_line_status: string | null;
  performed_by_user_id: string | null;
  performed_by_name: string | null;
  technician_display: string;
  cost: number | null;
  status: HvacServiceStatus;
  findings: string | null;
  photo_url: string | null;
  created_at: string;
}

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export function HvacUnitModal({
  mode,
  properties,
  defaultPropertyId,
  initialUnit,
}: {
  mode: "create" | "edit";
  properties: HvacPropertyOption[];
  defaultPropertyId?: string;
  initialUnit?: HvacUnitItem;
}) {
  const isEdit = mode === "edit" && !!initialUnit;
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [propertyId, setPropertyId] = useState(
    initialUnit?.property_id ||
      (defaultPropertyId && defaultPropertyId !== "all"
        ? defaultPropertyId
        : properties[0]?.id || "")
  );
  const [unitCode, setUnitCode] = useState(initialUnit?.unit_code || "");
  const [unitName, setUnitName] = useState(initialUnit?.unit_name || "");
  const [locationRoom, setLocationRoom] = useState(initialUnit?.location_room || "");
  const [hvacType, setHvacType] = useState<HvacType>(
    initialUnit?.hvac_type || "Split Type"
  );
  const [status, setStatus] = useState<HvacUnitStatus>(
    initialUnit?.status || "Operational"
  );
  const [brand, setBrand] = useState(initialUnit?.brand || "");
  const [model, setModel] = useState(initialUnit?.model || "");
  const [serialNumber, setSerialNumber] = useState(initialUnit?.serial_number || "");
  const [coolingCapacity, setCoolingCapacity] = useState(
    initialUnit?.cooling_capacity || ""
  );
  const [refrigerantType, setRefrigerantType] = useState(
    initialUnit?.refrigerant_type || ""
  );
  const [cleaningInterval, setCleaningInterval] = useState(
    String(initialUnit?.cleaning_interval_days ?? 90)
  );
  const [installDate, setInstallDate] = useState(initialUnit?.install_date || "");
  const [warrantyExpiry, setWarrantyExpiry] = useState(
    initialUnit?.warranty_expiry || ""
  );
  const [lastServiceDate, setLastServiceDate] = useState(
    initialUnit?.last_service_date || ""
  );
  const [nextServiceDue, setNextServiceDue] = useState(
    initialUnit?.next_service_due || ""
  );
  const [notes, setNotes] = useState(initialUnit?.notes || "");

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setError(null);
      setPropertyId(
        initialUnit?.property_id ||
          (defaultPropertyId && defaultPropertyId !== "all"
            ? defaultPropertyId
            : properties[0]?.id || "")
      );
      setUnitCode(initialUnit?.unit_code || "");
      setUnitName(initialUnit?.unit_name || "");
      setLocationRoom(initialUnit?.location_room || "");
      setHvacType(initialUnit?.hvac_type || "Split Type");
      setStatus(initialUnit?.status || "Operational");
      setBrand(initialUnit?.brand || "");
      setModel(initialUnit?.model || "");
      setSerialNumber(initialUnit?.serial_number || "");
      setCoolingCapacity(initialUnit?.cooling_capacity || "");
      setRefrigerantType(initialUnit?.refrigerant_type || "");
      setCleaningInterval(String(initialUnit?.cleaning_interval_days ?? 90));
      setInstallDate(initialUnit?.install_date || "");
      setWarrantyExpiry(initialUnit?.warranty_expiry || "");
      setLastServiceDate(initialUnit?.last_service_date || "");
      setNextServiceDue(initialUnit?.next_service_due || "");
      setNotes(initialUnit?.notes || "");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const payload = {
      property_id: propertyId,
      unit_code: unitCode,
      unit_name: unitName,
      location_room: locationRoom,
      hvac_type: hvacType,
      brand,
      model,
      serial_number: serialNumber,
      cooling_capacity: coolingCapacity,
      refrigerant_type: refrigerantType,
      install_date: installDate,
      warranty_expiry: warrantyExpiry,
      cleaning_interval_days: Number(cleaningInterval || 90),
      last_service_date: lastServiceDate,
      next_service_due: nextServiceDue,
      status,
      notes,
    };

    setIsSubmitting(true);
    const result = isEdit
      ? await updateHvacUnit(initialUnit!.id, payload)
      : await createHvacUnit(payload);
    setIsSubmitting(false);

    if (result && "error" in result && result.error) {
      setError(result.error);
    } else {
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {isEdit ? (
        <DialogTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              title="Edit HVAC Unit"
            />
          }
        >
          <span className="sr-only">Edit</span>
          <Edit className="h-4 w-4" />
        </DialogTrigger>
      ) : (
        <DialogTrigger
          render={
            <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" />
          }
        >
          <Plus className="mr-2 h-4 w-4" /> Add HVAC Unit
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `Edit HVAC Unit — ${initialUnit!.unit_code}` : "Add HVAC Unit"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

            <div className="space-y-1.5">
              <Label>Status *</Label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HvacUnitStatus)}
                className={selectClassName}
              >
                {HVAC_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Unit Code *</Label>
              <Input
                required
                value={unitCode}
                onChange={(e) => setUnitCode(e.target.value)}
                placeholder="e.g. AC-101"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label>Unit Name *</Label>
              <Input
                required
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                placeholder="e.g. Room 101 Split AC"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Location / Room</Label>
              <Input
                value={locationRoom}
                onChange={(e) => setLocationRoom(e.target.value)}
                placeholder="e.g. 2F Room 101, Lobby"
              />
            </div>

            <div className="space-y-1.5">
              <Label>HVAC Type *</Label>
              <select
                value={hvacType}
                onChange={(e) => setHvacType(e.target.value as HvacType)}
                className={selectClassName}
              >
                {HVAC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Brand</Label>
              <Input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Daikin, Carrier"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Model</Label>
              <Input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. FTKC25TVM4"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Serial Number</Label>
              <Input
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="Optional"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Cooling Capacity</Label>
              <Input
                value={coolingCapacity}
                onChange={(e) => setCoolingCapacity(e.target.value)}
                placeholder="e.g. 1.5 HP / 18,000 BTU"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Refrigerant Type</Label>
              <Input
                value={refrigerantType}
                onChange={(e) => setRefrigerantType(e.target.value)}
                placeholder="e.g. R32, R410A"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Cleaning Interval (days)</Label>
              <Input
                type="number"
                min="1"
                required
                value={cleaningInterval}
                onChange={(e) => setCleaningInterval(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label>Install Date</Label>
              <Input
                type="date"
                value={installDate}
                onChange={(e) => setInstallDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Warranty Expiry</Label>
              <Input
                type="date"
                value={warrantyExpiry}
                onChange={(e) => setWarrantyExpiry(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Last Service</Label>
              <Input
                type="date"
                value={lastServiceDate}
                onChange={(e) => setLastServiceDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Next Due</Label>
              <Input
                type="date"
                value={nextServiceDue}
                onChange={(e) => setNextServiceDue(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Location access notes, known issues, vendor contract info..."
              rows={2}
            />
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
              {isEdit ? "Save Changes" : "Add HVAC Unit"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
