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
  bulkEnrollPersonnel,
  type BulkEnrollOptions,
  type BulkPersonnelInput,
} from "@/app/actions/personnel";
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

export interface RoleOption {
  id: string;
  name: string;
}

export interface PropertyOption {
  id: string;
  property_name: string;
  property_code?: string | null;
}

interface ParsedUploadRow {
  id: string;
  rowNumber: number;
  name: string;
  email: string;
  employee_number: string;
  raw_user_type: string;
  raw_access_level: string;
  raw_role: string;
  raw_properties: string;
  password: string;
}

interface EvaluatedUploadRow extends ParsedUploadRow {
  resolvedUserType: "personnel" | "system";
  resolvedAccessLevel: "dashboard" | "admin" | "both";
  resolvedRoleId: string;
  resolvedRoleLabel: string;
  resolvedPropertyIds: string[];
  resolvedPropertyLabels: string[];
  effectivePassword: string;
  error: string | null;
}

interface ManualRow {
  id: string;
  name: string;
  email: string;
  employeeNumber: string;
  userType: "personnel" | "system";
  accessLevel: "dashboard" | "admin" | "both";
  roleId: string;
  propertyId: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const HEADER_ALIASES = {
  name: ["full_name", "name", "employee_name", "personnel_name"],
  email: ["email", "email_address", "e_mail"],
  employee_number: ["employee_number", "emp_id", "employee_id", "emp_no", "id_number"],
  user_type: ["user_type", "type", "category", "user_category"],
  access_level: ["access_level", "access", "app_access"],
  role: ["role", "role_name", "role_id"],
  properties: [
    "properties",
    "property",
    "property_code",
    "property_codes",
    "property_name",
    "property_names",
    "site",
    "sites",
  ],
  password: ["password", "initial_password", "temp_password"],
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

function parseUserType(
  raw: string,
  fallback: "personnel" | "system"
): { value: "personnel" | "system"; error: string | null } {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return { value: fallback, error: null };
  if (trimmed === "personnel" || trimmed === "field" || trimmed === "maintenance") {
    return { value: "personnel", error: null };
  }
  if (trimmed === "system" || trimmed === "system user" || trimmed === "admin") {
    return { value: "system", error: null };
  }
  return { value: fallback, error: `Invalid user_type "${raw.trim()}"` };
}

function parseAccessLevel(
  raw: string,
  resolvedType: "personnel" | "system"
): { value: "dashboard" | "admin" | "both"; error: string | null } {
  const trimmed = raw.trim().toLowerCase();
  const defaultAccess: "dashboard" | "admin" =
    resolvedType === "system" ? "admin" : "dashboard";
  if (!trimmed) return { value: defaultAccess, error: null };
  if (trimmed === "dashboard" || trimmed === "dashboard only") {
    return { value: "dashboard", error: null };
  }
  if (trimmed === "admin" || trimmed === "admin only") {
    return { value: "admin", error: null };
  }
  if (trimmed === "both") {
    return { value: "both", error: null };
  }
  return { value: defaultAccess, error: `Invalid access_level "${raw.trim()}"` };
}

function resolveRole(
  raw: string,
  defaultRoleId: string,
  roles: RoleOption[]
): { id: string; label: string; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    if (!defaultRoleId) return { id: "", label: "No Role", error: null };
    const found = roles.find((r) => r.id === defaultRoleId);
    return { id: defaultRoleId, label: found?.name || "No Role", error: null };
  }

  const needle = trimmed.toLowerCase();
  const matched = roles.find(
    (r) => r.id.toLowerCase() === needle || r.name.trim().toLowerCase() === needle
  );
  if (!matched) {
    return { id: "", label: trimmed, error: `Unknown role "${trimmed}"` };
  }
  return { id: matched.id, label: matched.name, error: null };
}

function resolveProperties(
  raw: string,
  fallbackPropertyId: string,
  properties: PropertyOption[]
): { ids: string[]; labels: string[]; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    if (!fallbackPropertyId) return { ids: [], labels: [], error: null };
    const found = properties.find((p) => p.id === fallbackPropertyId);
    return {
      ids: [fallbackPropertyId],
      labels: [found?.property_name || fallbackPropertyId],
      error: null,
    };
  }

  const tokens = trimmed
    .split(/[,;|]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const ids: string[] = [];
  const labels: string[] = [];
  const unknown: string[] = [];

  for (const token of tokens) {
    const needle = token.toLowerCase();
    const matched = properties.find(
      (p) =>
        p.id.toLowerCase() === needle ||
        (p.property_code && p.property_code.trim().toLowerCase() === needle) ||
        p.property_name.trim().toLowerCase() === needle
    );
    if (!matched) {
      unknown.push(token);
    } else if (!ids.includes(matched.id)) {
      ids.push(matched.id);
      labels.push(matched.property_name);
    }
  }

  if (unknown.length > 0) {
    return {
      ids,
      labels,
      error: `Unknown property ${unknown.map((u) => `"${u}"`).join(", ")}`,
    };
  }

  return { ids, labels, error: null };
}

function createEmptyManualRow(
  defaultUserType: "personnel" | "system" = "personnel",
  defaultRoleId = "",
  defaultPropertyId = ""
): ManualRow {
  return {
    id: createRowId(),
    name: "",
    email: "",
    employeeNumber: "",
    userType: defaultUserType,
    accessLevel: defaultUserType === "system" ? "admin" : "dashboard",
    roleId: defaultRoleId,
    propertyId: defaultPropertyId,
  };
}

function createInitialManualRows(
  count = 3,
  defaultUserType: "personnel" | "system" = "personnel",
  defaultRoleId = "",
  defaultPropertyId = ""
): ManualRow[] {
  return Array.from({ length: count }, () =>
    createEmptyManualRow(defaultUserType, defaultRoleId, defaultPropertyId)
  );
}

/**
 * Modal enabling bulk enrollment of personnel & system users via CSV/Excel upload
 * or multi-row manual entry.
 */
export function BulkUploadPersonnelModal({
  roles,
  properties,
}: {
  roles: RoleOption[];
  properties: PropertyOption[];
}) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("upload");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [skipExisting, setSkipExisting] = useState(false);
  const [banner, setBanner] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );

  // Batch defaults & password policies
  const [defaultPassword, setDefaultPassword] = useState("TempPass123!");
  const [defaultUserType, setDefaultUserType] = useState<"personnel" | "system">("personnel");
  const [defaultRoleId, setDefaultRoleId] = useState("");
  const [fallbackPropertyId, setFallbackPropertyId] = useState("");
  const [forcePasswordChange, setForcePasswordChange] = useState(true);
  const [preventPasswordChange, setPreventPasswordChange] = useState(false);
  const [expiresInDays, setExpiresInDays] = useState("0");

  // Upload tab state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsedUploadRows, setParsedUploadRows] = useState<ParsedUploadRow[]>([]);

  // Manual entry state
  const [manualRows, setManualRows] = useState<ManualRow[]>(() => createInitialManualRows(3));

  const resetAllState = () => {
    setActiveTab("upload");
    setIsSubmitting(false);
    setSkipExisting(false);
    setBanner(null);
    setDefaultPassword("TempPass123!");
    setDefaultUserType("personnel");
    setDefaultRoleId("");
    setFallbackPropertyId("");
    setForcePasswordChange(true);
    setPreventPasswordChange(false);
    setExpiresInDays("0");
    setFileName("");
    setParsedUploadRows([]);
    setManualRows(createInitialManualRows(3));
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

  // Upload evaluation
  const evaluatedUploadRows: EvaluatedUploadRow[] = useMemo(() => {
    const emailCounts = new Map<string, number>();
    const empCounts = new Map<string, number>();

    for (const r of parsedUploadRows) {
      const email = r.email.trim().toLowerCase();
      if (email) emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
      const emp = r.employee_number.trim();
      if (emp) empCounts.set(emp, (empCounts.get(emp) || 0) + 1);
    }

    return parsedUploadRows.map((row) => {
      const reasons: string[] = [];
      const trimmedName = row.name.trim();
      const trimmedEmail = row.email.trim().toLowerCase();
      const trimmedEmp = row.employee_number.trim();
      const effectivePassword = row.password.trim() || defaultPassword.trim();

      if (!trimmedName) reasons.push("Missing name");
      if (!trimmedEmail) reasons.push("Missing email");
      else if (!EMAIL_REGEX.test(trimmedEmail)) reasons.push("Invalid email");
      else if ((emailCounts.get(trimmedEmail) || 0) > 1) {
        reasons.push("Duplicate email in file");
      }

      if (trimmedEmp && (empCounts.get(trimmedEmp) || 0) > 1) {
        reasons.push("Duplicate Emp. ID in file");
      }

      if (effectivePassword.length < 6) {
        reasons.push("Password < 6 chars");
      }

      const typeRes = parseUserType(row.raw_user_type, defaultUserType);
      if (typeRes.error) reasons.push(typeRes.error);

      const accessRes = parseAccessLevel(row.raw_access_level, typeRes.value);
      if (accessRes.error) reasons.push(accessRes.error);

      const roleRes = resolveRole(row.raw_role, defaultRoleId, roles);
      if (roleRes.error) reasons.push(roleRes.error);

      const propRes = resolveProperties(row.raw_properties, fallbackPropertyId, properties);
      if (propRes.error) reasons.push(propRes.error);

      return {
        ...row,
        resolvedUserType: typeRes.value,
        resolvedAccessLevel: accessRes.value,
        resolvedRoleId: roleRes.id,
        resolvedRoleLabel: roleRes.label,
        resolvedPropertyIds: propRes.ids,
        resolvedPropertyLabels: propRes.labels,
        effectivePassword,
        error: reasons.length > 0 ? reasons.join("; ") : null,
      };
    });
  }, [
    parsedUploadRows,
    defaultPassword,
    defaultUserType,
    defaultRoleId,
    fallbackPropertyId,
    roles,
    properties,
  ]);

  const validUploadRows = useMemo(
    () => evaluatedUploadRows.filter((r) => !r.error),
    [evaluatedUploadRows]
  );
  const invalidUploadCount = evaluatedUploadRows.length - validUploadRows.length;

  // Manual validation
  const manualValidation = useMemo(() => {
    const activeRows = manualRows.filter(
      (r) =>
        r.name.trim() !== "" ||
        r.email.trim() !== "" ||
        r.employeeNumber.trim() !== ""
    );

    const emailCounts = new Map<string, number>();
    const empCounts = new Map<string, number>();

    for (const r of activeRows) {
      const email = r.email.trim().toLowerCase();
      if (email) emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
      const emp = r.employeeNumber.trim();
      if (emp) empCounts.set(emp, (empCounts.get(emp) || 0) + 1);
    }

    const rowErrors = new Map<string, string>();
    const pwdOk = defaultPassword.trim().length >= 6;

    for (const r of activeRows) {
      const reasons: string[] = [];
      const email = r.email.trim().toLowerCase();
      const emp = r.employeeNumber.trim();

      if (!r.name.trim()) reasons.push("Name required");
      if (!email) reasons.push("Email required");
      else if (!EMAIL_REGEX.test(email)) reasons.push("Invalid email");
      else if ((emailCounts.get(email) || 0) > 1) reasons.push("Duplicate email");

      if (emp && (empCounts.get(emp) || 0) > 1) reasons.push("Duplicate Emp. ID");
      if (!pwdOk) reasons.push("Default password < 6 chars");

      if (reasons.length > 0) {
        rowErrors.set(r.id, reasons.join(", "));
      }
    }

    return {
      activeRows,
      rowErrors,
      hasErrors: rowErrors.size > 0,
    };
  }, [manualRows, defaultPassword]);

  // Upload handlers
  const handleDownloadTemplate = () => {
    const sampleRole1 = roles[0]?.name || "";
    const sampleRole2 = roles[1]?.name || sampleRole1;
    const sampleProp1 =
      properties[0]?.property_code || properties[0]?.property_name || "";
    const sampleProp2 =
      properties[1]?.property_code || properties[1]?.property_name || sampleProp1;

    const sampleRows = [
      {
        full_name: "Juan Dela Cruz",
        email: "juan.delacruz@company.com",
        employee_number: "EMP-1001",
        user_type: "personnel",
        access_level: "dashboard",
        role: sampleRole1,
        properties: sampleProp1,
        password: "",
      },
      {
        full_name: "Maria Santos",
        email: "maria.santos@company.com",
        employee_number: "EMP-1002",
        user_type: "system",
        access_level: "admin",
        role: sampleRole2,
        properties:
          sampleProp1 && sampleProp2 && sampleProp1 !== sampleProp2
            ? `${sampleProp1}; ${sampleProp2}`
            : sampleProp1,
        password: "",
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Personnel");
    XLSX.writeFile(wb, "personnel_bulk_template.xlsx");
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

        const name = extractField(normalizedRecord, HEADER_ALIASES.name);
        const email = extractField(normalizedRecord, HEADER_ALIASES.email);
        const employee_number = extractField(
          normalizedRecord,
          HEADER_ALIASES.employee_number
        );
        const raw_user_type = extractField(normalizedRecord, HEADER_ALIASES.user_type);
        const raw_access_level = extractField(normalizedRecord, HEADER_ALIASES.access_level);
        const raw_role = extractField(normalizedRecord, HEADER_ALIASES.role);
        const raw_properties = extractField(normalizedRecord, HEADER_ALIASES.properties);
        const password = extractField(normalizedRecord, HEADER_ALIASES.password);

        if (
          !name &&
          !email &&
          !employee_number &&
          !raw_user_type &&
          !raw_access_level &&
          !raw_role &&
          !raw_properties &&
          !password
        ) {
          return;
        }

        parsed.push({
          id: createRowId(),
          rowNumber: idx + 2,
          name,
          email,
          employee_number,
          raw_user_type,
          raw_access_level,
          raw_role,
          raw_properties,
          password,
        });
      });

      if (parsed.length === 0) {
        setParsedUploadRows([]);
        setBanner({ type: "error", message: "No non-empty rows were found in the file." });
        return;
      }

      setParsedUploadRows(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to parse spreadsheet file.";
      setParsedUploadRows([]);
      setBanner({ type: "error", message: msg });
    }
  };

  // Manual table handlers
  const updateManualRow = (
    id: string,
    field: keyof Omit<ManualRow, "id">,
    value: string
  ) => {
    setBanner(null);
    setManualRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === "userType") {
          const nextType = value === "system" ? "system" : "personnel";
          return {
            ...r,
            userType: nextType,
            accessLevel: nextType === "system" ? "admin" : "dashboard",
          };
        }
        return { ...r, [field]: value };
      })
    );
  };

  const handleAddManualRows = (count: number) => {
    setManualRows((prev) => [
      ...prev,
      ...createInitialManualRows(count, defaultUserType, defaultRoleId, fallbackPropertyId),
    ]);
  };

  const handleRemoveManualRow = (id: string) => {
    setManualRows((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      return remaining.length > 0
        ? remaining
        : [createEmptyManualRow(defaultUserType, defaultRoleId, fallbackPropertyId)];
    });
  };

  const applyDefaultRoleToAll = () => {
    setBanner(null);
    setManualRows((prev) => prev.map((r) => ({ ...r, roleId: defaultRoleId })));
  };

  const applyDefaultPropertyToAll = () => {
    setBanner(null);
    setManualRows((prev) => prev.map((r) => ({ ...r, propertyId: fallbackPropertyId })));
  };

  const handleClearManualRows = () => {
    setBanner(null);
    setManualRows(
      createInitialManualRows(3, defaultUserType, defaultRoleId, fallbackPropertyId)
    );
  };

  // Shared submit helper
  const submitBatch = async (
    payload: BulkPersonnelInput[],
    onSuccessReset: () => void
  ) => {
    if (payload.length > 100) {
      setBanner({
        type: "error",
        message: "Maximum 100 users can be enrolled per batch. Please split into smaller files.",
      });
      return;
    }

    setBanner(null);
    setIsSubmitting(true);

    const options: BulkEnrollOptions = {
      defaultPassword: defaultPassword.trim() || "TempPass123!",
      forcePasswordChange,
      preventPasswordChange,
      passwordExpiresInDays: expiresInDays !== "0" ? parseInt(expiresInDays, 10) : null,
      skipExisting,
    };

    try {
      const result = await bulkEnrollPersonnel(payload, options);
      if ("error" in result && result.error) {
        setBanner({ type: "error", message: result.error });
        return;
      }

      const createdCount = "createdCount" in result ? (result.createdCount ?? 0) : 0;
      const skippedCount = "skippedCount" in result ? (result.skippedCount ?? 0) : 0;
      const failures = "failures" in result && Array.isArray(result.failures)
        ? result.failures
        : [];

      if (skippedCount > 0 || failures.length > 0) {
        onSuccessReset();
        const parts = [`Enrolled ${createdCount} user(s).`];
        if (skippedCount > 0) parts.push(`Skipped ${skippedCount} existing user(s).`);
        if (failures.length > 0) {
          parts.push(
            `${failures.length} failed (e.g. ${failures[0].email}: ${failures[0].reason}).`
          );
        }
        setBanner({
          type: failures.length > 0 && createdCount === 0 ? "error" : "success",
          message: parts.join(" "),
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

  const handleUploadSubmit = async () => {
    if (validUploadRows.length === 0) {
      setBanner({ type: "error", message: "No valid rows available to upload." });
      return;
    }

    const payload: BulkPersonnelInput[] = validUploadRows.map((r) => ({
      name: r.name.trim(),
      email: r.email.trim().toLowerCase(),
      employeeNumber: r.employee_number.trim() || undefined,
      roleId: r.resolvedRoleId || undefined,
      password: r.effectivePassword,
      userType: r.resolvedUserType,
      accessLevel: r.resolvedAccessLevel,
      propertyIds: r.resolvedPropertyIds,
    }));

    await submitBatch(payload, () => {
      setParsedUploadRows([]);
      setFileName("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    });
  };

  const handleManualSubmit = async () => {
    if (manualValidation.activeRows.length === 0) {
      setBanner({ type: "error", message: "Enter at least one user row before enrolling." });
      return;
    }
    if (manualValidation.hasErrors) {
      setBanner({
        type: "error",
        message: "Please fix the highlighted row errors before submitting.",
      });
      return;
    }

    const payload: BulkPersonnelInput[] = manualValidation.activeRows.map((r) => ({
      name: r.name.trim(),
      email: r.email.trim().toLowerCase(),
      employeeNumber: r.employeeNumber.trim() || undefined,
      roleId: r.roleId || undefined,
      password: defaultPassword.trim() || "TempPass123!",
      userType: r.userType,
      accessLevel: r.accessLevel,
      propertyIds: r.propertyId ? [r.propertyId] : [],
    }));

    await submitBatch(payload, () => {
      setManualRows(
        createInitialManualRows(3, defaultUserType, defaultRoleId, fallbackPropertyId)
      );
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
        <Upload className="mr-2 h-4 w-4" /> Bulk Upload
      </DialogTrigger>

      <DialogContent className="sm:max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Bulk Upload Personnel &amp; Users</DialogTitle>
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
            <TabsTrigger value="upload">CSV / Excel Upload</TabsTrigger>
            <TabsTrigger value="manual">Manual Entry</TabsTrigger>
          </TabsList>

          {/* Shared Batch Defaults & Password Policy Controls */}
          <div className="mt-2 rounded-lg border bg-muted/30 p-3 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium text-muted-foreground">
                  Default Password
                </Label>
                <Input
                  value={defaultPassword}
                  onChange={(e) => setDefaultPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="h-8"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium text-muted-foreground">
                  Default User Type
                </Label>
                <select
                  value={defaultUserType}
                  onChange={(e) =>
                    setDefaultUserType(e.target.value === "system" ? "system" : "personnel")
                  }
                  className={selectClassName}
                >
                  <option value="personnel">Personnel (Maintenance)</option>
                  <option value="system">System User (Admin)</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium text-muted-foreground">
                  {activeTab === "upload" ? "Fallback Role" : "Default Role"}
                </Label>
                <div className="flex gap-1.5">
                  <select
                    value={defaultRoleId}
                    onChange={(e) => setDefaultRoleId(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">No Role</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  {activeTab === "manual" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={applyDefaultRoleToAll}
                    >
                      Apply
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium text-muted-foreground">
                  {activeTab === "upload" ? "Fallback Property" : "Default Property"}
                </Label>
                <div className="flex gap-1.5">
                  <select
                    value={fallbackPropertyId}
                    onChange={(e) => setFallbackPropertyId(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">None</option>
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
                    >
                      Apply
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-2 text-xs text-muted-foreground">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={forcePasswordChange}
                  onChange={(e) => setForcePasswordChange(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                Change password on first login
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={preventPasswordChange}
                  onChange={(e) => setPreventPasswordChange(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                User can&apos;t change password
              </label>

              <div className="flex items-center gap-2">
                <span>Password Expires In:</span>
                <select
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(e.target.value)}
                  className="h-7 rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="0">Never expires</option>
                  <option value="30">30 Days</option>
                  <option value="60">60 Days</option>
                  <option value="90">90 Days</option>
                  <option value="365">1 Year</option>
                </select>
              </div>
            </div>
          </div>

          {/* TAB 1: CSV / EXCEL UPLOAD */}
          <TabsContent value="upload" className="flex-1 flex flex-col min-h-0 space-y-3 pt-3">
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

              <div className="flex flex-wrap items-center gap-2">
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
                  <p>Upload a `.xlsx`, `.xls`, or `.csv` file to preview users before enrolling.</p>
                  <p className="text-xs mt-1">
                    Supported columns: `full_name`, `email`, `employee_number`, `user_type`,
                    `access_level`, `role`, `properties`, `password`.
                  </p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs border-b text-xs text-muted-foreground">
                    <tr>
                      <th className="w-10 px-2 py-2 text-center">#</th>
                      <th className="px-2 py-2 text-left">Name</th>
                      <th className="px-2 py-2 text-left">Email</th>
                      <th className="px-2 py-2 text-left">Emp. ID</th>
                      <th className="px-2 py-2 text-left">Type / Access</th>
                      <th className="px-2 py-2 text-left">Role</th>
                      <th className="px-2 py-2 text-left">Properties</th>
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
                        <td className="px-2 py-1.5 font-medium">{row.name || "—"}</td>
                        <td className="px-2 py-1.5 text-xs">{row.email || "—"}</td>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground">
                          {row.employee_number || "—"}
                        </td>
                        <td className="px-2 py-1.5 text-xs">
                          {row.resolvedUserType} / {row.resolvedAccessLevel}
                        </td>
                        <td className="px-2 py-1.5 text-xs">{row.resolvedRoleLabel}</td>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground">
                          {row.resolvedPropertyLabels.length > 0
                            ? row.resolvedPropertyLabels.join(", ")
                            : "—"}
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
                            onClick={() =>
                              setParsedUploadRows((prev) =>
                                prev.filter((r) => r.id !== row.id)
                              )
                            }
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={skipExisting}
                  onChange={(e) => setSkipExisting(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                Skip existing emails / employee IDs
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
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Upload {validUploadRows.length} Valid Users
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: MANUAL ENTRY */}
          <TabsContent value="manual" className="flex-1 flex flex-col min-h-0 space-y-3 pt-3">
            <div className="max-h-64 flex-1 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs border-b text-xs text-muted-foreground">
                  <tr>
                    <th className="w-8 px-2 py-2 text-center">#</th>
                    <th className="px-2 py-2 text-left min-w-[140px]">Full Name *</th>
                    <th className="px-2 py-2 text-left min-w-[170px]">Email *</th>
                    <th className="px-2 py-2 text-left min-w-[100px]">Emp. ID</th>
                    <th className="px-2 py-2 text-left min-w-[110px]">Type</th>
                    <th className="px-2 py-2 text-left min-w-[110px]">Access</th>
                    <th className="px-2 py-2 text-left min-w-[120px]">Role</th>
                    <th className="px-2 py-2 text-left min-w-[130px]">Property</th>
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
                        <td className="px-2 py-1.5">
                          <Input
                            value={row.name}
                            onChange={(e) => updateManualRow(row.id, "name", e.target.value)}
                            placeholder="Jane Doe"
                            className="h-8"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            type="email"
                            value={row.email}
                            onChange={(e) => updateManualRow(row.id, "email", e.target.value)}
                            placeholder="jane@company.com"
                            className="h-8"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            value={row.employeeNumber}
                            onChange={(e) =>
                              updateManualRow(row.id, "employeeNumber", e.target.value)
                            }
                            placeholder="EMP-001"
                            className="h-8"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={row.userType}
                            onChange={(e) =>
                              updateManualRow(row.id, "userType", e.target.value)
                            }
                            className={selectClassName}
                          >
                            <option value="personnel">Personnel</option>
                            <option value="system">System</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={row.accessLevel}
                            onChange={(e) =>
                              updateManualRow(row.id, "accessLevel", e.target.value)
                            }
                            className={selectClassName}
                          >
                            <option value="dashboard">Dashboard</option>
                            <option value="admin">Admin</option>
                            <option value="both">Both</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={row.roleId}
                            onChange={(e) => updateManualRow(row.id, "roleId", e.target.value)}
                            className={selectClassName}
                          >
                            <option value="">No Role</option>
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={row.propertyId}
                            onChange={(e) =>
                              updateManualRow(row.id, "propertyId", e.target.value)
                            }
                            className={selectClassName}
                          >
                            <option value="">None</option>
                            {properties.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.property_name}
                              </option>
                            ))}
                          </select>
                          {rowErr && <p className="mt-0.5 text-[11px] text-red-600">{rowErr}</p>}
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

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddManualRows(1)}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add Row
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddManualRows(5)}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add 5 Rows
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearManualRows}
                >
                  Clear Rows
                </Button>
              </div>

              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={skipExisting}
                  onChange={(e) => setSkipExisting(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-emerald-600"
                />
                Skip existing emails / employee IDs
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
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Enroll {manualValidation.activeRows.length} Users
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
