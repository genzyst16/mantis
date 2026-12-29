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
  bulkCreateUtilityOutlets,
  type BulkUtilityOutletInput,
} from "@/app/admin/utilities/actions";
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
import type { UtilityPropertyOption } from "./UtilitiesDashboardClient";

type UtilityType = "electricity" | "water";
type ReadingFrequency = "daily" | "weekly";

interface ManualRow {
  id: string;
  outlet_name: string;
  utility_type: UtilityType;
  reading_frequency: ReadingFrequency;
  starting_reading: string;
  unit: string;
  meter_number: string;
  is_three_phase: boolean;
  multiplier: string;
  property_id: string;
}

interface ParsedUploadRow {
  id: string;
  rowNumber: number;
  raw_property: string;
  raw_utility_type: string;
  outlet_name: string;
  meter_number: string;
  raw_frequency: string;
  raw_starting_reading: string;
  raw_unit: string;
  raw_is_three_phase: string;
  raw_multiplier: string;
}

interface EvaluatedUploadRow extends ParsedUploadRow {
  resolvedPropertyId: string;
  resolvedPropertyLabel: string;
  resolvedUtilityType: UtilityType;
  resolvedFrequency: ReadingFrequency;
  resolvedStartingReading: number;
  resolvedUnit: string;
  resolvedIsThreePhase: boolean;
  resolvedMultiplier: number;
  error: string | null;
}

const HEADER_ALIASES = {
  property: [
    "property_code",
    "property_name",
    "property",
    "property_id",
    "site",
    "building",
  ],
  utility_type: ["utility_type", "utility", "type", "service"],
  outlet_name: [
    "outlet_name",
    "outlet",
    "room",
    "room_name",
    "location",
    "meter_name",
    "name",
  ],
  meter_number: ["meter_number", "meter_no", "meter", "meter_id", "serial_number"],
  reading_frequency: ["reading_frequency", "frequency", "check_frequency", "schedule"],
  starting_reading: [
    "starting_reading",
    "initial_reading",
    "start_reading",
    "baseline",
    "opening_reading",
    "reading",
  ],
  unit: ["unit", "uom"],
  is_three_phase: ["is_three_phase", "three_phase", "3_phase", "3phase", "phase"],
  multiplier: ["multiplier", "meter_multiplier", "ct_ratio", "factor"],
} as const;

const selectClassName =
  "h-8 w-full rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

function getDefaultUnit(utilityType: UtilityType): string {
  return utilityType === "electricity" ? "kWh" : "m³";
}

function isDefaultUnitValue(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  return trimmed === "" || trimmed === "kwh" || trimmed === "m³" || trimmed === "m3";
}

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
  defaultUtilityType: UtilityType = "electricity",
  defaultFrequency: ReadingFrequency = "daily"
): ManualRow {
  return {
    id: createRowId(),
    outlet_name: "",
    utility_type: defaultUtilityType,
    reading_frequency: defaultFrequency,
    starting_reading: "0",
    unit: getDefaultUnit(defaultUtilityType),
    meter_number: "",
    is_three_phase: false,
    multiplier: "1",
    property_id: defaultPropertyId,
  };
}

function createInitialManualRows(
  count = 3,
  defaultPropertyId = "",
  defaultUtilityType: UtilityType = "electricity",
  defaultFrequency: ReadingFrequency = "daily"
): ManualRow[] {
  return Array.from({ length: count }, () =>
    createEmptyManualRow(defaultPropertyId, defaultUtilityType, defaultFrequency)
  );
}

function resolvePropertyMatch(
  rawValue: string,
  fallbackPropertyId: string,
  properties: UtilityPropertyOption[]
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

function resolveUtilityType(
  raw: string,
  fallback: UtilityType
): { value: UtilityType; error: string | null } {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return { value: fallback, error: null };
  if (trimmed === "electricity" || trimmed === "electric" || trimmed === "power") {
    return { value: "electricity", error: null };
  }
  if (trimmed === "water") {
    return { value: "water", error: null };
  }
  return { value: fallback, error: `Unknown utility "${raw.trim()}"` };
}

function resolveFrequency(
  raw: string,
  fallback: ReadingFrequency
): { value: ReadingFrequency; error: string | null } {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return { value: fallback, error: null };
  if (trimmed === "daily") return { value: "daily", error: null };
  if (trimmed === "weekly") return { value: "weekly", error: null };
  return { value: fallback, error: `Unknown frequency "${raw.trim()}"` };
}

function resolvePhaseAndMultiplier(
  utilityType: UtilityType,
  rawPhase: string,
  rawMultiplier: string
): { isThreePhase: boolean; multiplier: number; error: string | null } {
  if (utilityType !== "electricity") {
    return { isThreePhase: false, multiplier: 1, error: null };
  }

  const phaseLower = rawPhase.trim().toLowerCase();
  const phaseTruthy =
    phaseLower === "true" ||
    phaseLower === "yes" ||
    phaseLower === "1" ||
    phaseLower === "y" ||
    phaseLower === "3-phase" ||
    phaseLower === "3phase" ||
    phaseLower === "three phase";

  const multStr = rawMultiplier.trim();
  const parsedMult = multStr === "" ? 1 : Number(multStr);

  if (multStr !== "" && (!Number.isFinite(parsedMult) || parsedMult <= 0)) {
    return {
      isThreePhase: phaseTruthy,
      multiplier: 1,
      error: "Multiplier must be > 0",
    };
  }

  const isThreePhase = phaseTruthy || parsedMult > 1;
  return {
    isThreePhase,
    multiplier: isThreePhase ? parsedMult : 1,
    error: null,
  };
}

export function BulkAddUtilityOutletsModal({
  properties,
  defaultPropertyId,
}: {
  properties: UtilityPropertyOption[];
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

  // Shared defaults
  const [defaultPropId, setDefaultPropId] = useState(initialPropId);
  const [defaultUtilityType, setDefaultUtilityType] =
    useState<UtilityType>("electricity");
  const [defaultFrequency, setDefaultFrequency] =
    useState<ReadingFrequency>("daily");

  // Manual entry
  const [manualRows, setManualRows] = useState<ManualRow[]>(() =>
    createInitialManualRows(3, initialPropId, "electricity", "daily")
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
      setDefaultUtilityType("electricity");
      setDefaultFrequency("daily");
      setManualRows(createInitialManualRows(3, prop, "electricity", "daily"));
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
      (r) => r.outlet_name.trim() !== "" || r.meter_number.trim() !== ""
    );

    const keyCounts = new Map<string, number>();
    for (const r of activeRows) {
      const name = r.outlet_name.trim().toLowerCase();
      if (name && r.property_id) {
        const key = `${r.property_id}::${r.utility_type}::${name}`;
        keyCounts.set(key, (keyCounts.get(key) || 0) + 1);
      }
    }

    const rowErrors = new Map<string, string>();
    for (const r of activeRows) {
      const reasons: string[] = [];
      const name = r.outlet_name.trim();
      const readingStr = r.starting_reading.trim();
      const readingNum = Number(readingStr);

      if (!name) {
        reasons.push("Outlet name required");
      } else if (
        r.property_id &&
        (keyCounts.get(`${r.property_id}::${r.utility_type}::${name.toLowerCase()}`) || 0) > 1
      ) {
        reasons.push("Duplicate outlet for property & utility");
      }
      if (!r.property_id) reasons.push("Property required");
      if (readingStr === "" || !Number.isFinite(readingNum) || readingNum < 0) {
        reasons.push("Starting reading must be ≥ 0");
      }
      if (r.utility_type === "electricity" && r.is_three_phase) {
        const multNum = Number(r.multiplier);
        if (r.multiplier.trim() === "" || !Number.isFinite(multNum) || multNum <= 0) {
          reasons.push("Multiplier must be > 0");
        }
      }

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
      const propMatch = resolvePropertyMatch(
        row.raw_property,
        defaultPropId,
        properties
      );
      const utilityMatch = resolveUtilityType(
        row.raw_utility_type,
        defaultUtilityType
      );
      const freqMatch = resolveFrequency(row.raw_frequency, defaultFrequency);
      const rawReading = row.raw_starting_reading.trim();
      const readingNum = rawReading === "" ? 0 : Number(rawReading);
      const readingValid = Number.isFinite(readingNum) && readingNum >= 0;
      const resolvedUnit =
        row.raw_unit.trim() || getDefaultUnit(utilityMatch.value);
      const phaseMatch = resolvePhaseAndMultiplier(
        utilityMatch.value,
        row.raw_is_three_phase,
        row.raw_multiplier
      );

      return {
        row,
        propMatch,
        utilityMatch,
        freqMatch,
        readingNum,
        readingValid,
        resolvedUnit,
        phaseMatch,
      };
    });

    const keyCounts = new Map<string, number>();
    for (const item of parsedTemp) {
      const name = item.row.outlet_name.trim().toLowerCase();
      if (name && item.propMatch.id) {
        const key = `${item.propMatch.id}::${item.utilityMatch.value}::${name}`;
        keyCounts.set(key, (keyCounts.get(key) || 0) + 1);
      }
    }

    return parsedTemp.map(
      ({
        row,
        propMatch,
        utilityMatch,
        freqMatch,
        readingNum,
        readingValid,
        resolvedUnit,
        phaseMatch,
      }) => {
        const reasons: string[] = [];
        const name = row.outlet_name.trim();
        if (!name) {
          reasons.push("Missing outlet name");
        } else if (
          propMatch.id &&
          (keyCounts.get(
            `${propMatch.id}::${utilityMatch.value}::${name.toLowerCase()}`
          ) || 0) > 1
        ) {
          reasons.push("Duplicate outlet in file");
        }
        if (propMatch.error) reasons.push(propMatch.error);
        if (utilityMatch.error) reasons.push(utilityMatch.error);
        if (freqMatch.error) reasons.push(freqMatch.error);
        if (!readingValid) reasons.push("Invalid starting reading");
        if (phaseMatch.error) reasons.push(phaseMatch.error);

        return {
          ...row,
          resolvedPropertyId: propMatch.id,
          resolvedPropertyLabel: propMatch.label,
          resolvedUtilityType: utilityMatch.value,
          resolvedFrequency: freqMatch.value,
          resolvedStartingReading: readingValid ? readingNum : 0,
          resolvedUnit,
          resolvedIsThreePhase: phaseMatch.isThreePhase,
          resolvedMultiplier: phaseMatch.multiplier,
          error: reasons.length > 0 ? reasons.join("; ") : null,
        };
      }
    );
  }, [
    parsedUploadRows,
    defaultPropId,
    defaultUtilityType,
    defaultFrequency,
    properties,
  ]);

  const validUploadRows = useMemo(
    () => evaluatedUploadRows.filter((r) => !r.error),
    [evaluatedUploadRows]
  );
  const invalidUploadCount = evaluatedUploadRows.length - validUploadRows.length;

  // Manual row helpers
  const updateManualRow = (
    id: string,
    field: keyof Omit<ManualRow, "id">,
    value: string | boolean
  ) => {
    setBanner(null);
    setManualRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === "utility_type") {
          const nextType: UtilityType =
            value === "water" ? "water" : "electricity";
          const nextUnit = isDefaultUnitValue(r.unit)
            ? getDefaultUnit(nextType)
            : r.unit;
          return {
            ...r,
            utility_type: nextType,
            unit: nextUnit,
            is_three_phase: nextType === "water" ? false : r.is_three_phase,
            multiplier: nextType === "water" ? "1" : r.multiplier,
          };
        }
        if (field === "is_three_phase") {
          const checked = Boolean(value);
          return {
            ...r,
            is_three_phase: checked,
            multiplier: checked ? r.multiplier || "1" : "1",
          };
        }
        return { ...r, [field]: String(value) };
      })
    );
  };

  const applyDefaultPropertyToAll = () => {
    if (!defaultPropId) return;
    setManualRows((prev) =>
      prev.map((r) => ({ ...r, property_id: defaultPropId }))
    );
  };

  const applyDefaultUtilityToAll = () => {
    setManualRows((prev) =>
      prev.map((r) => ({
        ...r,
        utility_type: defaultUtilityType,
        unit: isDefaultUnitValue(r.unit)
          ? getDefaultUnit(defaultUtilityType)
          : r.unit,
        is_three_phase: defaultUtilityType === "water" ? false : r.is_three_phase,
        multiplier: defaultUtilityType === "water" ? "1" : r.multiplier,
      }))
    );
  };

  const applyDefaultFrequencyToAll = () => {
    setManualRows((prev) =>
      prev.map((r) => ({ ...r, reading_frequency: defaultFrequency }))
    );
  };

  const handleDownloadTemplate = () => {
    const sampleProperty =
      properties[0]?.property_code || properties[0]?.property_name || "PROP-001";
    const sampleRows = [
      {
        property_code: sampleProperty,
        utility_type: "electricity",
        outlet_name: "Room 1",
        meter_number: "ELC-001",
        reading_frequency: "daily",
        starting_reading: 100,
        unit: "kWh",
        is_three_phase: "No",
        multiplier: 1,
      },
      {
        property_code: sampleProperty,
        utility_type: "electricity",
        outlet_name: "Main 3-Phase",
        meter_number: "ELC-3P-001",
        reading_frequency: "daily",
        starting_reading: 250,
        unit: "kWh",
        is_three_phase: "Yes",
        multiplier: 40,
      },
      {
        property_code: sampleProperty,
        utility_type: "water",
        outlet_name: "Room 1",
        meter_number: "WTR-001",
        reading_frequency: "weekly",
        starting_reading: 12.5,
        unit: "m³",
        is_three_phase: "No",
        multiplier: 1,
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Utility Outlets");
    XLSX.writeFile(wb, "utility_outlets_bulk_template.xlsx");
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
        setBanner({
          type: "error",
          message: "The uploaded workbook has no sheets.",
        });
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

        const raw_property = extractField(normalized, HEADER_ALIASES.property);
        const raw_utility_type = extractField(
          normalized,
          HEADER_ALIASES.utility_type
        );
        const outlet_name = extractField(normalized, HEADER_ALIASES.outlet_name);
        const meter_number = extractField(normalized, HEADER_ALIASES.meter_number);
        const raw_frequency = extractField(
          normalized,
          HEADER_ALIASES.reading_frequency
        );
        const raw_starting_reading = extractField(
          normalized,
          HEADER_ALIASES.starting_reading
        );
        const raw_unit = extractField(normalized, HEADER_ALIASES.unit);
        const raw_is_three_phase = extractField(
          normalized,
          HEADER_ALIASES.is_three_phase
        );
        const raw_multiplier = extractField(
          normalized,
          HEADER_ALIASES.multiplier
        );

        if (
          !raw_property &&
          !raw_utility_type &&
          !outlet_name &&
          !meter_number &&
          !raw_starting_reading
        ) {
          return;
        }

        parsed.push({
          id: createRowId(),
          rowNumber: idx + 2,
          raw_property,
          raw_utility_type,
          outlet_name,
          meter_number,
          raw_frequency,
          raw_starting_reading,
          raw_unit,
          raw_is_three_phase,
          raw_multiplier,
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
    payload: BulkUtilityOutletInput[],
    onSuccessReset: () => void
  ) => {
    setBanner(null);
    setIsSubmitting(true);
    try {
      const result = await bulkCreateUtilityOutlets(payload, { skipDuplicates });
      if ("error" in result && result.error) {
        setBanner({ type: "error", message: result.error });
        return;
      }

      const insertedCount =
        "insertedCount" in result
          ? (result.insertedCount ?? payload.length)
          : payload.length;
      const skippedCount =
        "skippedCount" in result ? (result.skippedCount ?? 0) : 0;

      if (skippedCount > 0) {
        onSuccessReset();
        setBanner({
          type: "success",
          message: `Added ${insertedCount} utility outlet(s). Skipped ${skippedCount} existing outlet(s).`,
        });
      } else {
        handleOpenChange(false);
      }
    } catch (err: unknown) {
      setBanner({
        type: "error",
        message:
          err instanceof Error ? err.message : "Unexpected error occurred.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualSubmit = async () => {
    if (manualValidation.activeRows.length === 0) {
      setBanner({
        type: "error",
        message: "Enter at least one utility outlet row.",
      });
      return;
    }
    if (manualValidation.hasErrors) {
      setBanner({
        type: "error",
        message: "Please fix highlighted row errors before submitting.",
      });
      return;
    }

    const payload: BulkUtilityOutletInput[] = manualValidation.activeRows.map(
      (r) => ({
        property_id: r.property_id,
        utility_type: r.utility_type,
        outlet_name: r.outlet_name.trim(),
        meter_number: r.meter_number.trim() || undefined,
        unit: r.unit.trim() || getDefaultUnit(r.utility_type),
        reading_frequency: r.reading_frequency,
        starting_reading: Number(r.starting_reading || 0),
        is_three_phase: r.utility_type === "electricity" && r.is_three_phase,
        multiplier:
          r.utility_type === "electricity" && r.is_three_phase
            ? Number(r.multiplier || 1)
            : 1,
      })
    );

    await submitBatch(payload, () => {
      setManualRows(
        createInitialManualRows(
          3,
          defaultPropId,
          defaultUtilityType,
          defaultFrequency
        )
      );
    });
  };

  const handleUploadSubmit = async () => {
    if (validUploadRows.length === 0) {
      setBanner({ type: "error", message: "No valid rows to import." });
      return;
    }

    const payload: BulkUtilityOutletInput[] = validUploadRows.map((r) => ({
      property_id: r.resolvedPropertyId,
      utility_type: r.resolvedUtilityType,
      outlet_name: r.outlet_name.trim(),
      meter_number: r.meter_number.trim() || undefined,
      unit: r.resolvedUnit,
      reading_frequency: r.resolvedFrequency,
      starting_reading: r.resolvedStartingReading,
      is_three_phase: r.resolvedIsThreePhase,
      multiplier: r.resolvedMultiplier,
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
          <DialogTitle>Bulk Add Utility Outlets</DialogTitle>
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
                Default Utility Type
              </Label>
              <div className="flex gap-1.5">
                <select
                  value={defaultUtilityType}
                  onChange={(e) =>
                    setDefaultUtilityType(
                      e.target.value === "water" ? "water" : "electricity"
                    )
                  }
                  className={selectClassName}
                >
                  <option value="electricity">Electricity</option>
                  <option value="water">Water</option>
                </select>
                {activeTab === "manual" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultUtilityToAll}
                  >
                    Apply
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium text-muted-foreground">
                Default Frequency
              </Label>
              <div className="flex gap-1.5">
                <select
                  value={defaultFrequency}
                  onChange={(e) =>
                    setDefaultFrequency(
                      e.target.value === "weekly" ? "weekly" : "daily"
                    )
                  }
                  className={selectClassName}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
                {activeTab === "manual" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultFrequencyToAll}
                  >
                    Apply
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* TAB 1: MANUAL ENTRY */}
          <TabsContent
            value="manual"
            className="flex-1 flex flex-col min-h-0 space-y-3 pt-2"
          >
            <div className="flex-1 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs border-b text-xs text-muted-foreground">
                  <tr>
                    <th className="w-8 px-2 py-2 text-center">#</th>
                    <th className="px-2 py-2 text-left min-w-[140px]">
                      Outlet / Room *
                    </th>
                    <th className="px-2 py-2 text-left min-w-[115px]">Utility</th>
                    <th className="px-2 py-2 text-left min-w-[100px]">
                      Frequency
                    </th>
                    <th className="px-2 py-2 text-left min-w-[115px]">
                      Starting Reading *
                    </th>
                    <th className="px-2 py-2 text-left min-w-[75px]">Unit</th>
                    <th className="px-2 py-2 text-left min-w-[105px]">Meter #</th>
                    <th className="px-2 py-2 text-left min-w-[125px]">
                      3-Phase / Mult.
                    </th>
                    <th className="px-2 py-2 text-left min-w-[155px]">
                      Property *
                    </th>
                    <th className="w-8 px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {manualRows.map((row, idx) => {
                    const rowErr = manualValidation.rowErrors.get(row.id);
                    return (
                      <tr
                        key={row.id}
                        className={
                          rowErr ? "bg-red-50/50 dark:bg-red-950/20" : undefined
                        }
                      >
                        <td className="px-2 py-1.5 text-center text-xs text-muted-foreground">
                          {idx + 1}
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.outlet_name}
                            onChange={(e) =>
                              updateManualRow(row.id, "outlet_name", e.target.value)
                            }
                            placeholder="Room 1"
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <select
                            value={row.utility_type}
                            onChange={(e) =>
                              updateManualRow(row.id, "utility_type", e.target.value)
                            }
                            className={selectClassName}
                          >
                            <option value="electricity">Electricity</option>
                            <option value="water">Water</option>
                          </select>
                        </td>
                        <td className="px-1.5 py-1.5">
                          <select
                            value={row.reading_frequency}
                            onChange={(e) =>
                              updateManualRow(
                                row.id,
                                "reading_frequency",
                                e.target.value
                              )
                            }
                            className={selectClassName}
                          >
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                          </select>
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={row.starting_reading}
                            onChange={(e) =>
                              updateManualRow(
                                row.id,
                                "starting_reading",
                                e.target.value
                              )
                            }
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.unit}
                            onChange={(e) =>
                              updateManualRow(row.id, "unit", e.target.value)
                            }
                            placeholder={getDefaultUnit(row.utility_type)}
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            value={row.meter_number}
                            onChange={(e) =>
                              updateManualRow(row.id, "meter_number", e.target.value)
                            }
                            placeholder="MTR-001"
                            className="h-8"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          {row.utility_type === "electricity" ? (
                            <div className="flex items-center gap-1.5">
                              <label className="inline-flex items-center gap-1 text-xs whitespace-nowrap cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={row.is_three_phase}
                                  onChange={(e) =>
                                    updateManualRow(
                                      row.id,
                                      "is_three_phase",
                                      e.target.checked
                                    )
                                  }
                                  className="h-3.5 w-3.5 rounded border-input accent-emerald-600"
                                />
                                3Φ
                              </label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0.01"
                                disabled={!row.is_three_phase}
                                value={row.multiplier}
                                onChange={(e) =>
                                  updateManualRow(
                                    row.id,
                                    "multiplier",
                                    e.target.value
                                  )
                                }
                                className="h-8 w-16"
                              />
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground px-1">
                              —
                            </span>
                          )}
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
                          {rowErr && (
                            <p className="mt-0.5 text-[11px] text-red-600">
                              {rowErr}
                            </p>
                          )}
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
                                        defaultUtilityType,
                                        defaultFrequency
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
                      ...createInitialManualRows(
                        1,
                        defaultPropId,
                        defaultUtilityType,
                        defaultFrequency
                      ),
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
                      ...createInitialManualRows(
                        5,
                        defaultPropId,
                        defaultUtilityType,
                        defaultFrequency
                      ),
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
                      createInitialManualRows(
                        3,
                        defaultPropId,
                        defaultUtilityType,
                        defaultFrequency
                      )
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
                Skip outlets that already exist
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
              >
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
                {isSubmitting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Save {manualValidation.activeRows.length} Outlets
              </Button>
            </div>
          </TabsContent>

          {/* TAB 2: CSV / EXCEL UPLOAD */}
          <TabsContent
            value="upload"
            className="flex-1 flex flex-col min-h-0 space-y-3 pt-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTemplate}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Download Template
                  (.xlsx)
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
                  <Badge variant="destructive">
                    Invalid: {invalidUploadCount}
                  </Badge>
                )}
              </div>
            </div>

            <div className="max-h-60 flex-1 overflow-auto rounded-md border">
              {evaluatedUploadRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-muted-foreground px-4">
                  <FileSpreadsheet className="h-8 w-8 mb-2 opacity-50" />
                  <p>
                    Upload a `.xlsx`, `.xls`, or `.csv` file to preview utility
                    outlets.
                  </p>
                  <p className="text-xs mt-1">
                    Supported columns: `property_code`, `utility_type`,
                    `outlet_name`, `meter_number`, `reading_frequency`,
                    `starting_reading`, `unit`, `is_three_phase`, `multiplier`.
                  </p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs border-b text-xs text-muted-foreground">
                    <tr>
                      <th className="w-8 px-2 py-2 text-center">#</th>
                      <th className="px-2 py-2 text-left">Outlet / Room</th>
                      <th className="px-2 py-2 text-left">Property</th>
                      <th className="px-2 py-2 text-left">Utility / Freq</th>
                      <th className="px-2 py-2 text-left">Starting</th>
                      <th className="px-2 py-2 text-left">Status</th>
                      <th className="w-8 px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {evaluatedUploadRows.map((row, idx) => (
                      <tr
                        key={row.id}
                        className={
                          row.error
                            ? "bg-red-50/50 dark:bg-red-950/20"
                            : undefined
                        }
                      >
                        <td className="px-2 py-1.5 text-center text-xs text-muted-foreground">
                          {idx + 1}
                        </td>
                        <td className="px-2 py-1.5 text-xs">
                          <div className="font-medium">
                            {row.outlet_name || "—"}
                          </div>
                          {row.meter_number && (
                            <div className="text-[11px] text-muted-foreground">
                              Meter: {row.meter_number}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-xs">
                          {row.resolvedPropertyLabel || row.raw_property || "—"}
                        </td>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground capitalize">
                          <div>
                            {row.resolvedUtilityType} · {row.resolvedFrequency}
                          </div>
                          {row.resolvedIsThreePhase && (
                            <div className="text-[11px] font-medium text-violet-700 dark:text-violet-300 normal-case">
                              3-Phase ×{row.resolvedMultiplier}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-xs whitespace-nowrap">
                          {row.resolvedStartingReading} {row.resolvedUnit}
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
                Skip outlets that already exist
              </label>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={isSubmitting || validUploadRows.length === 0}
                  onClick={handleUploadSubmit}
                >
                  {isSubmitting && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Import {validUploadRows.length} Valid Outlets
                </Button>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
