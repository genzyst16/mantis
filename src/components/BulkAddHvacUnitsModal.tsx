"use client";

import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import {
  bulkCreateHvacUnits,
  type HvacUnitPayload,
} from "@/app/admin/hvac/actions";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  HVAC_STATUSES,
  HVAC_TYPES,
  type HvacPropertyOption,
  type HvacType,
  type HvacUnitStatus,
} from "./HvacUnitModal";

interface ManualRow {
  id: string;
  unit_code: string;
  unit_name: string;
  location_room: string;
  hvac_type: HvacType;
  cooling_capacity: string;
  refrigerant_type: string;
  brand: string;
  cleaning_interval_days: string;
  property_id: string;
}

interface ParsedUploadRow {
  id: string;
  rowNumber: number;
  unit_code: string;
  unit_name: string;
  raw_property: string;
  location_room: string;
  raw_hvac_type: string;
  brand: string;
  model: string;
  serial_number: string;
  cooling_capacity: string;
  refrigerant_type: string;
  raw_interval: string;
  last_service_date: string;
  next_service_due: string;
  raw_status: string;
  notes: string;
}

interface EvaluatedUploadRow extends ParsedUploadRow {
  resolvedPropertyId: string;
  resolvedPropertyLabel: string;
  resolvedType: HvacType;
  resolvedStatus: HvacUnitStatus;
  resolvedIntervalDays: number;
  error: string | null;
}

const HEADER_ALIASES = {
  unit_code: ["unit_code", "code", "ac_code", "tag_number"],
  unit_name: ["unit_name", "name", "unit", "title"],
  property: ["property_code", "property_name", "property", "property_id", "site"],
  location_room: ["location_room", "room", "location", "area"],
  hvac_type: ["hvac_type", "type", "ac_type"],
  brand: ["brand", "manufacturer", "make"],
  model: ["model"],
  serial_number: ["serial_number", "serial", "sn"],
  cooling_capacity: ["cooling_capacity", "capacity", "hp", "btu"],
  refrigerant_type: ["refrigerant_type", "refrigerant", "freon"],
  interval: ["cleaning_interval_days", "interval", "interval_days", "cleaning_interval"],
  last_service_date: ["last_service_date", "last_service"],
  next_service_due: ["next_service_due", "next_due", "next_due_date"],
  status: ["status"],
  notes: ["notes", "remarks"],
} as const;

const selectClassName =
  "h-8 w-full rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

function createRowId() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeHeader(key: string): string {
  return key.toLowerCase().trim().replace(/[\s-]+/g, "_");
}

function extractField(
  record: Record<string, string>,
  aliases: readonly string[]
): string {
  for (const alias of aliases) {
    if (alias in record && record[alias] !== "") {
      return record[alias];
    }
  }
  return "";
}

function createEmptyManualRow(
  defaultPropertyId = "",
  defaultType: HvacType = "Split Type",
  defaultInterval = "90"
): ManualRow {
  return {
    id: createRowId(),
    unit_code: "",
    unit_name: "",
    location_room: "",
    hvac_type: defaultType,
    cooling_capacity: "",
    refrigerant_type: "",
    brand: "",
    cleaning_interval_days: defaultInterval,
    property_id: defaultPropertyId,
  };
}

function createInitialManualRows(
  count = 3,
  defaultPropertyId = "",
  defaultType: HvacType = "Split Type",
  defaultInterval = "90"
): ManualRow[] {
  return Array.from({ length: count }, () =>
    createEmptyManualRow(defaultPropertyId, defaultType, defaultInterval)
  );
}

function resolvePropertyMatch(
  rawValue: string,
  fallbackPropertyId: string,
  properties: HvacPropertyOption[]
): { id: string; label: string; error: string | null } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    if (!fallbackPropertyId) {
      return { id: "", label: "", error: "Missing property" };
    }
    const found = properties.find((p) => p.id === fallbackPropertyId);
    return {
      id: fallbackPropertyId,
      label: found?.property_name || fallbackPropertyId,
      error: null,
    };
  }

  const needle = trimmed.toLowerCase();
  const matched = properties.find(
    (p) =>
      p.id.toLowerCase() === needle ||
      (p.property_code && p.property_code.trim().toLowerCase() === needle) ||
      p.property_name.trim().toLowerCase() === needle
  );

  if (!matched) {
    return { id: "", label: trimmed, error: `Unknown property "${trimmed}"` };
  }

  return { id: matched.id, label: matched.property_name, error: null };
}

function resolveCanonicalType(
  raw: string,
  fallback: HvacType
): { value: HvacType; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: fallback, error: null };
  const matched = HVAC_TYPES.find(
    (t) => t.toLowerCase() === trimmed.toLowerCase()
  );
  if (!matched) {
    return { value: fallback, error: `Unknown HVAC type "${trimmed}"` };
  }
  return { value: matched, error: null };
}

function resolveCanonicalStatus(
  raw: string
): { value: HvacUnitStatus; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: "Operational", error: null };
  const matched = HVAC_STATUSES.find(
    (s) => s.toLowerCase() === trimmed.toLowerCase()
  );
  if (!matched) {
    return { value: "Operational", error: `Unknown status "${trimmed}"` };
  }
  return { value: matched, error: null };
}

export function BulkAddHvacUnitsModal({
  properties,
  defaultPropertyId,
}: {
  properties: HvacPropertyOption[];
  defaultPropertyId?: string;
}) {
  const initialPropId =
    defaultPropertyId && defaultPropertyId !== "all" ? defaultPropertyId : "";

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("manual");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(false);
  const [banner, setBanner] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  // Defaults
  const [defaultPropId, setDefaultPropId] = useState(initialPropId);
  const [defaultType, setDefaultType] = useState<HvacType>("Split Type");
  const [defaultInterval, setDefaultInterval] = useState("90");

  // Manual entry
  const [manualRows, setManualRows] = useState<ManualRow[]>(() =>
    createInitialManualRows(3, initialPropId, "Split Type", "90")
  );

  // Upload
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsedUploadRows, setParsedUploadRows] = useState<ParsedUploadRow[]>([]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      const prop =
        defaultPropertyId && defaultPropertyId !== "all"
          ? defaultPropertyId
          : "";
      setBanner(null);
      setSkipDuplicates(false);
      setDefaultPropId(prop);
      setDefaultType("Split Type");
      setDefaultInterval("90");
      setManualRows(createInitialManualRows(3, prop, "Split Type", "90"));
    } else {
      setActiveTab("manual");
      setIsSubmitting(false);
      setBanner(null);
      setFileName("");
      setParsedUploadRows([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Manual validation
  const manualValidation = useMemo(() => {
    const activeRows = manualRows.filter(
      (r) =>
        r.unit_code.trim() !== "" ||
        r.unit_name.trim() !== "" ||
        r.location_room.trim() !== ""
    );

    const keyCounts = new Map<string, number>();
    for (const r of activeRows) {
      const code = r.unit_code.trim();
      if (code && r.property_id) {
        const key = `${r.property_id}::${code}`;
        keyCounts.set(key, (keyCounts.get(key) || 0) + 1);
      }
    }

    const rowErrors = new Map<string, string>();
    for (const r of activeRows) {
      const reasons: string[] = [];
      const code = r.unit_code.trim();
      if (!code) reasons.push("Code required");
      else if (r.property_id && (keyCounts.get(`${r.property_id}::${code}`) || 0) > 1) {
        reasons.push("Duplicate code for property");
      }
      if (!r.unit_name.trim()) reasons.push("Name required");
      if (!r.property_id) reasons.push("Property required");
      if (reasons.length > 0) {
        rowErrors.set(r.id, reasons.join(", "));
      }
    }

    return {
      activeRows,
      rowErrors,
      hasErrors: rowErrors.size > 0,
    };
  }, [manualRows]);

  // Upload evaluation
  const evaluatedUploadRows: EvaluatedUploadRow[] = useMemo(() => {
    const parsedTemp = parsedUploadRows.map((row) => {
      const propMatch = resolvePropertyMatch(row.raw_property, defaultPropId, properties);
      const typeMatch = resolveCanonicalType(row.raw_hvac_type, defaultType);
      const statusMatch = resolveCanonicalStatus(row.raw_status);
      const intervalNum = row.raw_interval
        ? Number(row.raw_interval)
        : Number(defaultInterval || 90);
      const intervalValid = Number.isInteger(intervalNum) && intervalNum >= 1;
      return { row, propMatch, typeMatch, statusMatch, intervalNum, intervalValid };
    });

    const keyCounts = new Map<string, number>();
    for (const item of parsedTemp) {
      const code = item.row.unit_code.trim();
      if (code && item.propMatch.id) {
        const key = `${item.propMatch.id}::${code}`;
        keyCounts.set(key, (keyCounts.get(key) || 0) + 1);
      }
    }

    return parsedTemp.map(({ row, propMatch, typeMatch, statusMatch, intervalNum, intervalValid }) => {
      const reasons: string[] = [];
      const code = row.unit_code.trim();
      if (!code) reasons.push("Missing unit code");
      else if (propMatch.id && (keyCounts.get(`${propMatch.id}::${code}`) || 0) > 1) {
        reasons.push("Duplicate code for property in file");
      }
      if (!row.unit_name.trim()) reasons.push("Missing unit name");
      if (propMatch.error) reasons.push(propMatch.error);
      if (typeMatch.error) reasons.push(typeMatch.error);
      if (statusMatch.error) reasons.push(statusMatch.error);
      if (!intervalValid) reasons.push("Invalid interval days");

      return {
        ...row,
        resolvedPropertyId: propMatch.id,
        resolvedPropertyLabel: propMatch.label,
        resolvedType: typeMatch.value,
        resolvedStatus: statusMatch.value,
        resolvedIntervalDays: intervalValid ? intervalNum : 90,
        error: reasons.length > 0 ? reasons.join("; ") : null,
      };
    });
  }, [parsedUploadRows, defaultPropId, defaultType, defaultInterval, properties]);

  const validUploadRows = useMemo(
    () => evaluatedUploadRows.filter((r) => !r.error),
    [evaluatedUploadRows]
  );
  const invalidUploadCount = evaluatedUploadRows.length - validUploadRows.length;

  // Manual row helpers
  const updateManualRow = (
    id: string,
    field: keyof Omit<ManualRow, "id">,
    value: string
  ) => {
    setBanner(null);
    setManualRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const applyDefaultPropertyToAll = () => {
    if (!defaultPropId) return;
    setManualRows((prev) => prev.map((r) => ({ ...r, property_id: defaultPropId })));
  };

  const applyDefaultTypeToAll = () => {
    setManualRows((prev) => prev.map((r) => ({ ...r, hvac_type: defaultType })));
  };

  const applyDefaultIntervalToAll = () => {
    setManualRows((prev) =>
      prev.map((r) => ({ ...r, cleaning_interval_days: defaultInterval || "90" }))
    );
  };

  const handleDownloadTemplate = () => {
    const sampleProperty =
      properties[0]?.property_code || properties[0]?.property_name || "PROP-001";
    const sampleRows = [
      {
        unit_code: "AC-101",
        unit_name: "Room 101 Split AC",
        property_code: sampleProperty,
        location_room: "1F Room 101",
        hvac_type: "Split Type",
        brand: "Daikin",
        model: "FTKC25TVM4",
        serial_number: "SN-10001",
        cooling_capacity: "1.5 HP",
        refrigerant_type: "R32",
        cleaning_interval_days: 90,
        last_service_date: "",
        next_service_due: "",
        status: "Operational",
        notes: "",
      },
      {
        unit_code: "AC-102",
        unit_name: "Lobby Cassette AC",
        property_code: sampleProperty,
        location_room: "Ground Floor Lobby",
        hvac_type: "Cassette",
        brand: "Carrier",
        model: "42QHG",
        serial_number: "SN-10002",
        cooling_capacity: "3 TR",
        refrigerant_type: "R410A",
        cleaning_interval_days: 60,
        last_service_date: "",
        next_service_due: "",
        status: "Operational",
        notes: "",
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "HVAC Units");
    XLSX.writeFile(wb, "hvac_units_bulk_template.xlsx");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBanner(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParsedUploadRows([]);
        setBanner({ type: "error", message: "The uploaded workbook has no sheets." });
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });

      const parsed: ParsedUploadRow[] = [];
      rawRows.forEach((rawObj, idx) => {
        const normalized: Record<string, string> = {};
        for (const [k, v] of Object.entries(rawObj)) {
          normalized[normalizeHeader(k)] = String(v ?? "").trim();
        }

        const unit_code = extractField(normalized, HEADER_ALIASES.unit_code);
        const unit_name = extractField(normalized, HEADER_ALIASES.unit_name);
        const raw_property = extractField(normalized, HEADER_ALIASES.property);
        const location_room = extractField(normalized, HEADER_ALIASES.location_room);
        const raw_hvac_type = extractField(normalized, HEADER_ALIASES.hvac_type);
        const brand = extractField(normalized, HEADER_ALIASES.brand);
        const model = extractField(normalized, HEADER_ALIASES.model);
        const serial_number = extractField(normalized, HEADER_ALIASES.serial_number);
        const cooling_capacity = extractField(normalized, HEADER_ALIASES.cooling_capacity);
        const refrigerant_type = extractField(normalized, HEADER_ALIASES.refrigerant_type);
        const raw_interval = extractField(normalized, HEADER_ALIASES.interval);
        const last_service_date = extractField(normalized, HEADER_ALIASES.last_service_date);
        const next_service_due = extractField(normalized, HEADER_ALIASES.next_service_due);
        const raw_status = extractField(normalized, HEADER_ALIASES.status);
        const notes = extractField(normalized, HEADER_ALIASES.notes);

        if (!unit_code && !unit_name && !raw_property && !location_room) return;

        parsed.push({
          id: createRowId(),
          rowNumber: idx + 2,
          unit_code,
          unit_name,
          raw_property,
          location_room,
          raw_hvac_type,
          brand,
          model,
          serial_number,
          cooling_capacity,
          refrigerant_type,
          raw_interval,
          last_service_date,
          next_service_due,
          raw_status,
          notes,
        });
      });

      if (parsed.length === 0) {
        setParsedUploadRows([]);
        setBanner({ type: "error", message: "No non-empty rows found in file." });
        return;
      }

      setParsedUploadRows(parsed);
    } catch (err: unknown) {
      setParsedUploadRows([]);
      setBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to parse file.",
      });
    }
  };

  const submitBatch = async (
    payload: HvacUnitPayload[],
    onSuccessReset: () => void
  ) => {
    setBanner(null);
    setIsSubmitting(true);
    try {
      const result = await bulkCreateHvacUnits(payload, { skipDuplicates });
      if ("error" in result && result.error) {
        setBanner({ type: "error", message: result.error });
        return;
      }

      const insertedCount =
        "insertedCount" in result ? (result.insertedCount ?? payload.length) : payload.length;
      const skippedCount =
        "skippedCount" in result ? (result.skippedCount ?? 0) : 0;

      if (skippedCount > 0) {
        onSuccessReset();
        setBanner({
          type: "success",
          message: `Added ${insertedCount} HVAC unit(s). Skipped ${skippedCount} existing unit code(s).`,
        });
      } else {
        handleOpenChange(false);
      }
    } catch (err: unknown) {
      setBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Unexpected error occurred.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualSubmit = async () => {
    if (manualValidation.activeRows.length === 0) {
      setBanner({ type: "error", message: "Enter at least one HVAC unit row." });
      return;
    }
    if (manualValidation.hasErrors) {
      setBanner({
        type: "error",
        message: "Please fix highlighted row errors before submitting.",
      });
      return;
    }

    const payload: HvacUnitPayload[] = manualValidation.activeRows.map((r) => ({
      property_id: r.property_id,
      unit_code: r.unit_code.trim(),
      unit_name: r.unit_name.trim(),
      location_room: r.location_room.trim() || undefined,
      hvac_type: r.hvac_type,
      cooling_capacity: r.cooling_capacity.trim() || undefined,
      refrigerant_type: r.refrigerant_type.trim() || undefined,
      brand: r.brand.trim() || undefined,
      cleaning_interval_days: Number(r.cleaning_interval_days || 90),
      status: "Operational",
    }));

    await submitBatch(payload, () => {
      setManualRows(
        createInitialManualRows(3, defaultPropId, defaultType, defaultInterval)
      );
    });
  };

  const handleUploadSubmit = async () => {
    if (validUploadRows.length === 0) {
      setBanner({ type: "error", message: "No valid rows to import." });
      return;
    }

    const payload: HvacUnitPayload[] = validUploadRows.map((r) => ({
      property_id: r.resolvedPropertyId,
      unit_code: r.unit_code.trim(),
      unit_name: r.unit_name.trim(),
      location_room: r.location_room.trim() || undefined,
      hvac_type: r.resolvedType,
      brand: r.brand.trim() || undefined,
      model: r.model.trim() || undefined,
      serial_number: r.serial_number.trim() || undefined,
      cooling_capacity: r.cooling_capacity.trim() || undefined,
      refrigerant_type: r.refrigerant_type.trim() || undefined,
      cleaning_interval_days: r.resolvedIntervalDays,
      last_service_date: r.last_service_date.trim() || undefined,
      next_service_due: r.next_service_due.trim() || undefined,
      status: r.resolvedStatus,
      notes: r.notes.trim() || undefined,
    }));

    await submitBatch(payload, () => {
      setParsedUploadRows([]);
      setFileName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:border-emerald-500/50 dark:hover:bg-emerald-950/50"
          />
        }
      >
        <FileSpreadsheet className="mr-2 h-4 w-4" /> Bulk Add
      </DialogTrigger>

      <DialogContent className="sm:max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Bulk Add HVAC Units</DialogTitle>
        </DialogHeader>

        {banner && (
          <div
            className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${
              banner.type === "error"
                ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
            }`}
          >
            {banner.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{banner.message}</span>
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setBanner(null);
            setActiveTab(String(v));
          }}
          className="flex-1 flex flex-col min-h-0"
        >
          <TabsList className="w-full sm:w-fit">
            <TabsTrigger value="manual">Manual Entry</TabsTrigger>
            <TabsTrigger value="upload">CSV / Excel Upload</TabsTrigger>
          </TabsList>

          {/* Defaults bar shared by both tabs */}
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium text-muted-foreground">
                {activeTab === "upload" ? "Fallback Property" : "Default Property"}
              </Label>
              <div className="flex gap-1.5">
                <select
                  value={defaultPropId}
                  onChange={(e) => setDefaultPropId(e.target.value)}
                  className={selectClassName}
                >
                  <option value="">Select property...</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.property_name}
                      {p.property_code ? ` (${p.property_code})` : ""}
                    </option>
                  ))}
                </select>
                {activeTab === "manual" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultPropertyToAll}
                    disabled={!defaultPropId}
                  >
                    Apply
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium text-muted-foreground">
                Default HVAC Type
              </Label>
              <div className="flex gap-1.5">
                <select
                  value={defaultType}
                  onChange={(e) => setDefaultType(e.target.value as HvacType)}
                  className={selectClassName}
                >
                  {HVAC_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                {activeTab === "manual" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultTypeToAll}
                  >
                    Apply
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium text-muted-foreground">
                Default Interval (days)
              </Label>
              <div className="flex gap-1.5">
                <Input
                  type="number"
                  min="1"
                  value={defaultInterval}
                  onChange={(e) => setDefaultInterval(e.target.value)}
                  className="h-8"
                />
                {activeTab === "manual" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultIntervalToAll}
                  >
                    Apply
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* TAB 1: MANUAL ENTRY */}
          <TabsContent value="manual" className="flex-1 flex flex-col min-h-0 space-y-3 pt-2">
            <div className="flex-1 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs border-b text-xs text-muted-foreground">
                  <tr>
                    <th className="w-8 px-2 py-2 text-center">#</th>
                    <th className="px-2 py-2 text-left min-w-[105px]">Unit Code *</th>
                    <th className="px-2 py-2 text-left min-w-[140px]">Unit Name *</th>
                    <th className="px-2 py-2 text-left min-w-[115px]">Room</th>
                    <th className="px-2 py-2 text-left min-w-[120px]">Type</th>
                    <th className="px-2 py-2 text-left min-w-[95px]">Capacity</th>
                    <th className="px-2 py-2 text-left min-w-[85px]">Freon</th>
                    <th className="px-2 py-2 text-left min-w-[100px]">Brand</th>
                    <th className="px-2 py-2 text-left min-w-[140px]">Property *</th>
                    <th className="w-8 px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {manualRows.map((row, idx) => {
                    const rowErr = manualValidation.rowErrors.get(row.id);
                    return (
                      <tr
                        key={row.id}
                        className={rowErr ? "bg-red-50/50 dark:bg-red-950/20" : undefined}
                      >
                        <td className="px-2 py-1.5 text-center text-xs text-muted-foreground">
                          {idx + 1}
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.unit_code}
                            onChange={(e) =>
                              updateManualRow(row.id, "unit_code", e.target.value)
                            }
                            placeholder="AC-101"
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.unit_name}
                            onChange={(e) =>
                              updateManualRow(row.id, "unit_name", e.target.value)
                            }
                            placeholder="Room 101 AC"
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.location_room}
                            onChange={(e) =>
                              updateManualRow(row.id, "location_room", e.target.value)
                            }
                            placeholder="1F Rm 101"
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <select
                            value={row.hvac_type}
                            onChange={(e) =>
                              updateManualRow(row.id, "hvac_type", e.target.value)
                            }
                            className={selectClassName}
                          >
                            {HVAC_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.cooling_capacity}
                            onChange={(e) =>
                              updateManualRow(row.id, "cooling_capacity", e.target.value)
                            }
                            placeholder="1.5 HP"
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.refrigerant_type}
                            onChange={(e) =>
                              updateManualRow(row.id, "refrigerant_type", e.target.value)
                            }
                            placeholder="R32"
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.brand}
                            onChange={(e) =>
                              updateManualRow(row.id, "brand", e.target.value)
                            }
                            placeholder="Daikin"
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <select
                            value={row.property_id}
                            onChange={(e) =>
                              updateManualRow(row.id, "property_id", e.target.value)
                            }
                            className={selectClassName}
                          >
                            <option value="">Select...</option>
                            {properties.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.property_name}
                              </option>
                            ))}
                          </select>
                          {rowErr && <p className="mt-0.5 text-[11px] text-red-600">{rowErr}</p>}
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-slate-400 hover:text-red-600"
                            onClick={() =>
                              setManualRows((prev) => {
                                const rem = prev.filter((r) => r.id !== row.id);
                                return rem.length > 0
                                  ? rem
                                  : [
                                      createEmptyManualRow(
                                        defaultPropId,
                                        defaultType,
                                        defaultInterval
                                      ),
                                    ];
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setManualRows((prev) => [
                      ...prev,
                      ...createInitialManualRows(1, defaultPropId, defaultType, defaultInterval),
                    ])
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add Row
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setManualRows((prev) => [
                      ...prev,
                      ...createInitialManualRows(5, defaultPropId, defaultType, defaultInterval),
                    ])
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add 5 Rows
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setManualRows(
                      createInitialManualRows(3, defaultPropId, defaultType, defaultInterval)
                    )
                  }
                >
                  Clear Rows
                </Button>
              </div>

              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                Skip unit codes that already exist
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={
                  isSubmitting ||
                  manualValidation.activeRows.length === 0 ||
                  manualValidation.hasErrors
                }
                onClick={handleManualSubmit}
              >
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save {manualValidation.activeRows.length} HVAC Units
              </Button>
            </div>
          </TabsContent>

          {/* TAB 2: CSV / EXCEL UPLOAD */}
          <TabsContent value="upload" className="flex-1 flex flex-col min-h-0 space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTemplate}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Download Template (.xlsx)
                </Button>
                <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-2.5 text-xs font-medium hover:bg-muted">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{fileName ? "Replace File" : "Choose CSV / Excel"}</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
                {fileName && (
                  <span className="text-xs text-muted-foreground truncate max-w-[200px]">
                    {fileName}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">Total: {evaluatedUploadRows.length}</Badge>
                <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  Valid: {validUploadRows.length}
                </Badge>
                {invalidUploadCount > 0 && (
                  <Badge variant="destructive">Invalid: {invalidUploadCount}</Badge>
                )}
              </div>
            </div>

            <div className="max-h-60 flex-1 overflow-auto rounded-md border">
              {evaluatedUploadRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-muted-foreground px-4">
                  <FileSpreadsheet className="h-8 w-8 mb-2 opacity-50" />
                  <p>Upload a `.xlsx`, `.xls`, or `.csv` file to preview HVAC units.</p>
                  <p className="text-xs mt-1">
                    Supported columns: `unit_code`, `unit_name`, `property_code`, `location_room`,
                    `hvac_type`, `brand`, `model`, `cooling_capacity`, `refrigerant_type`,
                    `cleaning_interval_days`, `status`.
                  </p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs border-b text-xs text-muted-foreground">
                    <tr>
                      <th className="w-8 px-2 py-2 text-center">#</th>
                      <th className="px-2 py-2 text-left">Code</th>
                      <th className="px-2 py-2 text-left">Name</th>
                      <th className="px-2 py-2 text-left">Property</th>
                      <th className="px-2 py-2 text-left">Type / Capacity</th>
                      <th className="px-2 py-2 text-left">Status</th>
                      <th className="w-8 px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {evaluatedUploadRows.map((row, idx) => (
                      <tr
                        key={row.id}
                        className={row.error ? "bg-red-50/50 dark:bg-red-950/20" : undefined}
                      >
                        <td className="px-2 py-1.5 text-center text-xs text-muted-foreground">
                          {idx + 1}
                        </td>
                        <td className="px-2 py-1.5 font-medium text-xs">
                          {row.unit_code || "—"}
                        </td>
                        <td className="px-2 py-1.5 text-xs">
                          <div>{row.unit_name || "—"}</div>
                          {row.location_room && (
                            <div className="text-[11px] text-muted-foreground">
                              {row.location_room}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-xs">
                          {row.resolvedPropertyLabel || row.raw_property || "—"}
                        </td>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground">
                          {row.resolvedType}
                          {row.cooling_capacity ? ` · ${row.cooling_capacity}` : ""}
                        </td>
                        <td className="px-2 py-1.5">
                          {row.error ? (
                            <span className="text-xs font-medium text-red-600 dark:text-red-400">
                              {row.error}
                            </span>
                          ) : (
                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              Valid
                            </Badge>
                          )}
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-slate-400 hover:text-red-600"
                            onClick={() =>
                              setParsedUploadRows((prev) =>
                                prev.filter((r) => r.id !== row.id)
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                Skip unit codes that already exist
              </label>

              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={isSubmitting || validUploadRows.length === 0}
                  onClick={handleUploadSubmit}
                >
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Import {validUploadRows.length} Valid Units
                </Button>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
