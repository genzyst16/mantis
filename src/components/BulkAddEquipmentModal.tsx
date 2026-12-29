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
import { bulkAddEquipment, type BulkEquipmentInput } from "@/app/actions/phase4";
import { isGeneratorSetsCategory } from "@/lib/equipment";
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

export interface PropertyOption {
  id: string;
  property_name: string;
  property_code?: string | null;
}

export interface CategoryOption {
  id: string;
  name: string;
}

interface ManualRow {
  id: string;
  equipment_code: string;
  equipment_name: string;
  equipment_category: string;
  load_capacity: string;
  property_id: string;
  room_id: string;
}

interface ParsedUploadRow {
  id: string;
  rowNumber: number;
  equipment_code: string;
  equipment_name: string;
  equipment_category: string;
  load_capacity: string;
  raw_property: string;
  raw_room: string;
  manufacturer: string;
  model: string;
  serial_number: string;
}

interface EvaluatedUploadRow extends ParsedUploadRow {
  resolvedPropertyId: string;
  resolvedPropertyLabel: string;
  resolvedRoomId: string | null;
  error: string | null;
}

const HEADER_ALIASES = {
  code: ["equipment_code", "code", "tag_number", "tag", "asset_code"],
  name: ["equipment_name", "name", "equipment", "title"],
  category: ["equipment_category", "category", "type"],
  load_capacity: ["load_capacity", "load", "capacity", "kva", "kw", "rating"],
  property: ["property_code", "property_name", "property", "property_id", "site"],
  room: ["room_number", "room", "room_name"],
  manufacturer: ["manufacturer", "brand", "make"],
  model: ["model"],
  serial_number: ["serial_number", "serial", "sn"],
} as const;

const selectClassName =
  "h-8 w-full rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

function createRowId() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createEmptyManualRow(defaultPropertyId = "", defaultCategory = ""): ManualRow {
  return {
    id: createRowId(),
    equipment_code: "",
    equipment_name: "",
    equipment_category: defaultCategory,
    load_capacity: "",
    property_id: defaultPropertyId,
    room_id: "",
  };
}

function createInitialManualRows(count = 3, defaultPropertyId = "", defaultCategory = ""): ManualRow[] {
  return Array.from({ length: count }, () =>
    createEmptyManualRow(defaultPropertyId, defaultCategory)
  );
}

function normalizeHeader(key: string): string {
  return key.toLowerCase().trim().replace(/[\s-]+/g, "_");
}

function extractField(
  normalizedRecord: Record<string, string>,
  aliases: readonly string[]
): string {
  for (const alias of aliases) {
    if (alias in normalizedRecord && normalizedRecord[alias] !== "") {
      return normalizedRecord[alias];
    }
  }
  return "";
}

function resolvePropertyMatch(
  rawValue: string,
  fallbackPropertyId: string,
  properties: PropertyOption[]
): { id: string; label: string; error: string | null } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    if (!fallbackPropertyId) {
      return { id: "", label: "", error: "Missing property" };
    }
    const fallback = properties.find((p) => p.id === fallbackPropertyId);
    return {
      id: fallbackPropertyId,
      label: fallback?.property_name || fallbackPropertyId,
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

/**
 * Modal allowing bulk creation of equipment via either an interactive multi-row
 * table or CSV/Excel spreadsheet upload.
 */
export interface RoomOption {
  id: string;
  property_id: string;
  room_number: string;
  room_name?: string | null;
}

export function BulkAddEquipmentModal({
  properties,
  categories,
  rooms = [],
}: {
  properties: PropertyOption[];
  categories: CategoryOption[];
  rooms?: RoomOption[];
}) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("manual");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(false);
  const [banner, setBanner] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );

  // Manual entry state
  const [defaultPropertyId, setDefaultPropertyId] = useState("");
  const [defaultCategory, setDefaultCategory] = useState("");
  const [manualRows, setManualRows] = useState<ManualRow[]>(() => createInitialManualRows(3));

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [fallbackPropertyId, setFallbackPropertyId] = useState("");
  const [parsedUploadRows, setParsedUploadRows] = useState<ParsedUploadRow[]>([]);

  const resetAllState = () => {
    setActiveTab("manual");
    setIsSubmitting(false);
    setSkipDuplicates(false);
    setBanner(null);
    setDefaultPropertyId("");
    setDefaultCategory("");
    setManualRows(createInitialManualRows(3));
    setFileName("");
    setFallbackPropertyId("");
    setParsedUploadRows([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      resetAllState();
    }
  };

  // Manual row validation
  const manualValidation = useMemo(() => {
    const activeRows = manualRows.filter(
      (r) =>
        r.equipment_code.trim() !== "" ||
        r.equipment_name.trim() !== "" ||
        r.equipment_category.trim() !== ""
    );

    const codeCounts = new Map<string, number>();
    for (const r of activeRows) {
      const code = r.equipment_code.trim();
      if (code) {
        codeCounts.set(code, (codeCounts.get(code) || 0) + 1);
      }
    }

    const rowErrors = new Map<string, string>();
    for (const r of activeRows) {
      const reasons: string[] = [];
      const code = r.equipment_code.trim();
      if (!code) reasons.push("Code required");
      else if ((codeCounts.get(code) || 0) > 1) reasons.push("Duplicate code");
      if (!r.equipment_name.trim()) reasons.push("Name required");
      if (!r.property_id.trim()) reasons.push("Property required");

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

  // Upload row evaluation (re-runs automatically when fallbackPropertyId changes)
  const evaluatedUploadRows: EvaluatedUploadRow[] = useMemo(() => {
    const codeCounts = new Map<string, number>();
    for (const r of parsedUploadRows) {
      const code = r.equipment_code.trim();
      if (code) {
        codeCounts.set(code, (codeCounts.get(code) || 0) + 1);
      }
    }

    return parsedUploadRows.map((row) => {
      const reasons: string[] = [];
      const code = row.equipment_code.trim();
      if (!code) reasons.push("Missing code");
      else if ((codeCounts.get(code) || 0) > 1) reasons.push("Duplicate code in file");

      if (!row.equipment_name.trim()) reasons.push("Missing name");

      const propMatch = resolvePropertyMatch(row.raw_property, fallbackPropertyId, properties);
      if (propMatch.error) reasons.push(propMatch.error);

      let resolvedRoomId: string | null = null;
      if (row.raw_room.trim() && propMatch.id) {
        const roomNeedle = row.raw_room.trim().toLowerCase();
        const matchedRoom = rooms.find(
          (rm) =>
            rm.property_id === propMatch.id &&
            (rm.room_number.trim().toLowerCase() === roomNeedle ||
              (rm.room_name && rm.room_name.trim().toLowerCase() === roomNeedle))
        );
        if (matchedRoom) {
          resolvedRoomId = matchedRoom.id;
        }
      }

      return {
        ...row,
        resolvedPropertyId: propMatch.id,
        resolvedPropertyLabel: propMatch.label,
        resolvedRoomId,
        error: reasons.length > 0 ? reasons.join("; ") : null,
      };
    });
  }, [parsedUploadRows, fallbackPropertyId, properties, rooms]);

  const validUploadRows = useMemo(
    () => evaluatedUploadRows.filter((r) => !r.error),
    [evaluatedUploadRows]
  );
  const invalidUploadCount = evaluatedUploadRows.length - validUploadRows.length;

  const showManualLoadCapacity =
    isGeneratorSetsCategory(defaultCategory) ||
    manualRows.some((r) => isGeneratorSetsCategory(r.equipment_category));

  const showUploadLoadCapacity = evaluatedUploadRows.some(
    (r) => isGeneratorSetsCategory(r.equipment_category) || r.load_capacity.trim() !== ""
  );

  // Manual table handlers
  const updateManualRow = (id: string, field: keyof Omit<ManualRow, "id">, value: string) => {
    setBanner(null);
    setManualRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === "equipment_category" && !isGeneratorSetsCategory(value)) {
          return { ...r, equipment_category: value, load_capacity: "" };
        }
        if (field === "property_id") {
          return { ...r, property_id: value, room_id: "" };
        }
        return { ...r, [field]: value };
      })
    );
  };

  const handleAddRows = (count: number) => {
    setManualRows((prev) => [
      ...prev,
      ...createInitialManualRows(count, defaultPropertyId, defaultCategory),
    ]);
  };

  const handleRemoveManualRow = (id: string) => {
    setManualRows((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      return remaining.length > 0
        ? remaining
        : [createEmptyManualRow(defaultPropertyId, defaultCategory)];
    });
  };

  const applyDefaultPropertyToAll = () => {
    if (!defaultPropertyId) return;
    setBanner(null);
    setManualRows((prev) =>
      prev.map((r) => ({ ...r, property_id: defaultPropertyId, room_id: "" }))
    );
  };

  const applyDefaultCategoryToAll = () => {
    setBanner(null);
    setManualRows((prev) =>
      prev.map((r) => ({
        ...r,
        equipment_category: defaultCategory,
        load_capacity: isGeneratorSetsCategory(defaultCategory) ? r.load_capacity : "",
      }))
    );
  };

  const handleClearManualRows = () => {
    setBanner(null);
    setManualRows(createInitialManualRows(3, defaultPropertyId, defaultCategory));
  };

  // Upload handlers
  const handleDownloadTemplate = () => {
    const sampleProperty =
      properties[0]?.property_code || properties[0]?.property_name || "PROP-001";
    const genSetCategory = categories.find((c) => isGeneratorSetsCategory(c.name))?.name;
    const firstCategory = genSetCategory || categories[0]?.name || "General";
    const secondCategory =
      categories.find((c) => c.name !== firstCategory)?.name || categories[0]?.name || "General";

    const sampleRows = [
      {
        equipment_code: "GEN-001",
        equipment_name: "Main Backup Generator",
        equipment_category: firstCategory,
        load_capacity: genSetCategory ? "500 kVA" : "",
        property_code: sampleProperty,
        room_number: "",
        manufacturer: "Caterpillar",
        model: "C15",
        serial_number: "SN-10001",
      },
      {
        equipment_code: "PUMP-002",
        equipment_name: "Booster Water Pump",
        equipment_category: secondCategory,
        load_capacity: "",
        property_code: sampleProperty,
        room_number: "",
        manufacturer: "Grundfos",
        model: "CR-32",
        serial_number: "SN-10002",
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Equipment");
    XLSX.writeFile(wb, "equipment_bulk_template.xlsx");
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
        setBanner({ type: "error", message: "The uploaded workbook contains no sheets." });
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

      if (rawRows.length === 0) {
        setParsedUploadRows([]);
        setBanner({ type: "error", message: "The uploaded file has no data rows." });
        return;
      }

      const parsed: ParsedUploadRow[] = [];
      rawRows.forEach((rawObj, idx) => {
        const normalizedRecord: Record<string, string> = {};
        for (const [key, val] of Object.entries(rawObj)) {
          normalizedRecord[normalizeHeader(key)] = String(val ?? "").trim();
        }

        const equipment_code = extractField(normalizedRecord, HEADER_ALIASES.code);
        const equipment_name = extractField(normalizedRecord, HEADER_ALIASES.name);
        const equipment_category = extractField(normalizedRecord, HEADER_ALIASES.category);
        const load_capacity = extractField(normalizedRecord, HEADER_ALIASES.load_capacity);
        const raw_property = extractField(normalizedRecord, HEADER_ALIASES.property);
        const raw_room = extractField(normalizedRecord, HEADER_ALIASES.room);
        const manufacturer = extractField(normalizedRecord, HEADER_ALIASES.manufacturer);
        const model = extractField(normalizedRecord, HEADER_ALIASES.model);
        const serial_number = extractField(normalizedRecord, HEADER_ALIASES.serial_number);

        // Skip completely blank lines
        if (
          !equipment_code &&
          !equipment_name &&
          !equipment_category &&
          !load_capacity &&
          !raw_property &&
          !raw_room &&
          !manufacturer &&
          !model &&
          !serial_number
        ) {
          return;
        }

        parsed.push({
          id: createRowId(),
          rowNumber: idx + 2,
          equipment_code,
          equipment_name,
          equipment_category,
          load_capacity,
          raw_property,
          raw_room,
          manufacturer,
          model,
          serial_number,
        });
      });

      if (parsed.length === 0) {
        setParsedUploadRows([]);
        setBanner({ type: "error", message: "No non-empty rows were found in the uploaded file." });
        return;
      }

      setParsedUploadRows(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to parse spreadsheet file.";
      setParsedUploadRows([]);
      setBanner({ type: "error", message: msg });
    }
  };

  const handleRemoveUploadRow = (id: string) => {
    setParsedUploadRows((prev) => prev.filter((r) => r.id !== id));
  };

  // Shared submit helper
  const submitItems = async (payload: BulkEquipmentInput[], onSuccessReset: () => void) => {
    setBanner(null);
    setIsSubmitting(true);
    try {
      const result = await bulkAddEquipment(payload, { skipDuplicates });
      if ("error" in result && result.error) {
        setBanner({ type: "error", message: result.error });
        return;
      }

      const insertedCount = "insertedCount" in result ? (result.insertedCount ?? payload.length) : payload.length;
      const skippedCount = "skippedCount" in result ? (result.skippedCount ?? 0) : 0;

      if (skippedCount > 0) {
        onSuccessReset();
        setBanner({
          type: "success",
          message: `Added ${insertedCount} equipment item(s). Skipped ${skippedCount} duplicate code(s).`,
        });
      } else {
        handleOpenChange(false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      setBanner({ type: "error", message: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualSubmit = async () => {
    if (manualValidation.activeRows.length === 0) {
      setBanner({ type: "error", message: "Enter at least one equipment row before saving." });
      return;
    }
    if (manualValidation.hasErrors) {
      setBanner({
        type: "error",
        message: "Please fix the highlighted row errors before submitting.",
      });
      return;
    }

    const payload: BulkEquipmentInput[] = manualValidation.activeRows.map((r) => ({
      equipment_code: r.equipment_code.trim(),
      equipment_name: r.equipment_name.trim(),
      equipment_category: r.equipment_category.trim() || undefined,
      load_capacity: isGeneratorSetsCategory(r.equipment_category)
        ? r.load_capacity.trim() || undefined
        : undefined,
      property_id: r.property_id,
      room_id: r.room_id || null,
    }));

    await submitItems(payload, () => {
      setManualRows(createInitialManualRows(3, defaultPropertyId, defaultCategory));
    });
  };

  const handleUploadSubmit = async () => {
    if (validUploadRows.length === 0) {
      setBanner({ type: "error", message: "No valid rows available to import." });
      return;
    }

    const payload: BulkEquipmentInput[] = validUploadRows.map((r) => ({
      equipment_code: r.equipment_code.trim(),
      equipment_name: r.equipment_name.trim(),
      equipment_category: r.equipment_category.trim() || undefined,
      load_capacity: isGeneratorSetsCategory(r.equipment_category)
        ? r.load_capacity.trim() || undefined
        : undefined,
      property_id: r.resolvedPropertyId,
      room_id: r.resolvedRoomId || undefined,
      manufacturer: r.manufacturer.trim() || undefined,
      model: r.model.trim() || undefined,
      serial_number: r.serial_number.trim() || undefined,
    }));

    await submitItems(payload, () => {
      setParsedUploadRows([]);
      setFileName("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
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
          <DialogTitle>Bulk Add Equipment</DialogTitle>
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

          {/* TAB 1: MANUAL ENTRY */}
          <TabsContent value="manual" className="flex-1 flex flex-col min-h-0 space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  Default Property
                </Label>
                <div className="flex gap-2">
                  <select
                    value={defaultPropertyId}
                    onChange={(e) => setDefaultPropertyId(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">Select property...</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.property_name}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultPropertyToAll}
                    disabled={!defaultPropertyId}
                  >
                    Apply to all
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  Default Category
                </Label>
                <div className="flex gap-2">
                  <select
                    value={defaultCategory}
                    onChange={(e) => setDefaultCategory(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">None / Select category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultCategoryToAll}
                  >
                    Apply to all
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs border-b text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 px-2 py-2 text-center">#</th>
                    <th className="px-2 py-2 text-left min-w-[130px]">Equipment Code *</th>
                    <th className="px-2 py-2 text-left min-w-[170px]">Equipment Name *</th>
                    <th className="px-2 py-2 text-left min-w-[140px]">Category</th>
                    {showManualLoadCapacity && (
                      <th className="px-2 py-2 text-left min-w-[130px]">Load Capacity</th>
                    )}
                    <th className="px-2 py-2 text-left min-w-[160px]">Property *</th>
                    <th className="px-2 py-2 text-left min-w-[140px]">Room (optional)</th>
                    <th className="w-10 px-2 py-2 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {manualRows.map((row, index) => {
                    const rowErr = manualValidation.rowErrors.get(row.id);
                    return (
                      <tr
                        key={row.id}
                        className={rowErr ? "bg-red-50/50 dark:bg-red-950/20" : undefined}
                      >
                        <td className="px-2 py-1.5 text-center text-xs text-muted-foreground">
                          {index + 1}
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            value={row.equipment_code}
                            onChange={(e) =>
                              updateManualRow(row.id, "equipment_code", e.target.value)
                            }
                            placeholder="e.g. GEN-001"
                            className="h-8"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            value={row.equipment_name}
                            onChange={(e) =>
                              updateManualRow(row.id, "equipment_name", e.target.value)
                            }
                            placeholder="e.g. Main Generator"
                            className="h-8"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={row.equipment_category}
                            onChange={(e) =>
                              updateManualRow(row.id, "equipment_category", e.target.value)
                            }
                            className={selectClassName}
                          >
                            <option value="">None</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        {showManualLoadCapacity && (
                          <td className="px-2 py-1.5">
                            {isGeneratorSetsCategory(row.equipment_category) ? (
                              <Input
                                value={row.load_capacity}
                                onChange={(e) =>
                                  updateManualRow(row.id, "load_capacity", e.target.value)
                                }
                                placeholder="e.g. 500 kVA"
                                className="h-8"
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        )}
                        <td className="px-2 py-1.5">
                          <select
                            value={row.property_id}
                            onChange={(e) => updateManualRow(row.id, "property_id", e.target.value)}
                            className={selectClassName}
                          >
                            <option value="">Select property...</option>
                            {properties.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.property_name}
                              </option>
                            ))}
                          </select>
                          {rowErr && <p className="mt-0.5 text-[11px] text-red-600">{rowErr}</p>}
                        </td>
                        <td className="px-2 py-1.5">
                          {(() => {
                            const rowRooms = rooms.filter(
                              (rm) => rm.property_id === row.property_id
                            );
                            return (
                              <select
                                value={row.room_id}
                                onChange={(e) =>
                                  updateManualRow(row.id, "room_id", e.target.value)
                                }
                                disabled={!row.property_id || rowRooms.length === 0}
                                className={selectClassName}
                              >
                                {!row.property_id ? (
                                  <option value="">Select property...</option>
                                ) : rowRooms.length === 0 ? (
                                  <option value="">No rooms</option>
                                ) : (
                                  <>
                                    <option value="">No room</option>
                                    {rowRooms.map((rm) => (
                                      <option key={rm.id} value={rm.id}>
                                        Room {rm.room_number}
                                        {rm.room_name ? ` — ${rm.room_name}` : ""}
                                      </option>
                                    ))}
                                  </>
                                )}
                              </select>
                            );
                          })()}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-slate-400 hover:text-red-600"
                            onClick={() => handleRemoveManualRow(row.id)}
                            title="Remove row"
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => handleAddRows(1)}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add Row
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => handleAddRows(5)}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add 5 Rows
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={handleClearManualRows}>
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
                Skip equipment codes that already exist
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
                Save {manualValidation.activeRows.length} Equipment
              </Button>
            </div>
          </TabsContent>

          {/* TAB 2: CSV / EXCEL UPLOAD */}
          <TabsContent value="upload" className="flex-1 flex flex-col min-h-0 space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  1. Download Template &amp; Upload File
                </Label>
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
                </div>
                {fileName && (
                  <p className="text-xs text-muted-foreground truncate">Loaded: {fileName}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  2. Fallback Property (used if property column is blank)
                </Label>
                <select
                  value={fallbackPropertyId}
                  onChange={(e) => setFallbackPropertyId(e.target.value)}
                  className={selectClassName}
                >
                  <option value="">None (require property in file)</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.property_name}
                      {p.property_code ? ` (${p.property_code})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">Total: {evaluatedUploadRows.length}</Badge>
                <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  Valid: {validUploadRows.length}
                </Badge>
                {invalidUploadCount > 0 && (
                  <Badge variant="destructive">Invalid: {invalidUploadCount}</Badge>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                Skip equipment codes that already exist
              </label>
            </div>

            <div className="max-h-64 flex-1 overflow-auto rounded-md border">
              {evaluatedUploadRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-muted-foreground px-4">
                  <FileSpreadsheet className="h-8 w-8 mb-2 opacity-50" />
                  <p>Upload a `.xlsx`, `.xls`, or `.csv` file to preview rows before importing.</p>
                  <p className="text-xs mt-1">
                    Supported columns: `equipment_code`, `equipment_name`, `equipment_category`,
                    `load_capacity`, `property_code`, `manufacturer`, `model`, `serial_number`.
                  </p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs border-b text-xs text-muted-foreground">
                    <tr>
                      <th className="w-10 px-2 py-2 text-center">#</th>
                      <th className="px-2 py-2 text-left">Code</th>
                      <th className="px-2 py-2 text-left">Name</th>
                      <th className="px-2 py-2 text-left">Category</th>
                      {showUploadLoadCapacity && (
                        <th className="px-2 py-2 text-left">Load Capacity</th>
                      )}
                      <th className="px-2 py-2 text-left">Property</th>
                      <th className="px-2 py-2 text-left">Status</th>
                      <th className="w-10 px-2 py-2"></th>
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
                        <td className="px-2 py-1.5 font-medium">{row.equipment_code || "—"}</td>
                        <td className="px-2 py-1.5">{row.equipment_name || "—"}</td>
                        <td className="px-2 py-1.5 text-muted-foreground">
                          {row.equipment_category || "—"}
                        </td>
                        {showUploadLoadCapacity && (
                          <td className="px-2 py-1.5 text-muted-foreground">
                            {isGeneratorSetsCategory(row.equipment_category)
                              ? row.load_capacity || "—"
                              : "—"}
                          </td>
                        )}
                        <td className="px-2 py-1.5">
                          {row.resolvedPropertyLabel || row.raw_property || "—"}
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
                        <td className="px-2 py-1.5 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-slate-400 hover:text-red-600"
                            onClick={() => handleRemoveUploadRow(row.id)}
                            title="Remove row"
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

            <div className="flex justify-end gap-2 border-t pt-3">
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
                Import {validUploadRows.length} Valid Equipment
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
