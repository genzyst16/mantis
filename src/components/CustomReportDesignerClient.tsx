"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Loader2,
  Play,
  Save,
  Trash2,
  User,
} from "lucide-react";
import {
  deleteCustomReportPreset,
  runCustomReport,
  saveCustomReportPreset,
} from "@/app/admin/reports/custom/actions";
import { ExportButtons } from "@/components/ExportButtons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  CUSTOM_REPORT_SOURCES,
  getCustomReportSource,
  type CustomReportConfig,
  type CustomReportSourceDef,
  type SavedCustomReportPreset,
} from "@/lib/custom-reports";

interface PropertyOption {
  id: string;
  property_name: string;
}

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

function getDefaultColumns(sourceKey: CustomReportSourceDef["key"]): string[] {
  const src = getCustomReportSource(sourceKey);
  return src.columns.filter((c) => c.defaultSelected).map((c) => c.key);
}

export function CustomReportDesignerClient({
  properties,
  initialPresets,
}: {
  properties: PropertyOption[];
  initialPresets: SavedCustomReportPreset[];
}) {
  const [presets, setPresets] = useState<SavedCustomReportPreset[]>(initialPresets);
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [presetName, setPresetName] = useState("");

  const [title, setTitle] = useState("Custom Operations Report");
  const [source, setSource] = useState<CustomReportSourceDef["key"]>("inspections");
  const [selectedColumns, setSelectedColumns] = useState<string[]>(() =>
    getDefaultColumns("inspections")
  );
  const [propertyId, setPropertyId] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [limit, setLimit] = useState(250);

  const [isRunning, setIsRunning] = useState(false);
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<{
    rows: Record<string, string | number>[];
    totalCount: number;
    generatedAt: string;
    generatedBy: string;
    columns: { key: string; label: string }[];
    title: string;
    filterSummary: string;
  } | null>(null);

  const sourceDef = useMemo(() => getCustomReportSource(source), [source]);

  const handleSourceChange = (nextSource: CustomReportSourceDef["key"]) => {
    setSource(nextSource);
    const cols = getDefaultColumns(nextSource);
    setSelectedColumns(cols);
    setSortBy(cols[0] || getCustomReportSource(nextSource).columns[0].key);
    setResult(null);
  };

  const handleToggleColumn = (colKey: string) => {
    setSelectedColumns((prev) =>
      prev.includes(colKey) ? prev.filter((k) => k !== colKey) : [...prev, colKey]
    );
  };

  const handleMoveColumn = (colKey: string, direction: -1 | 1) => {
    setSelectedColumns((prev) => {
      const idx = prev.indexOf(colKey);
      if (idx === -1) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const currentConfig: CustomReportConfig = {
    title,
    source,
    columns: selectedColumns,
    propertyId,
    startDate,
    endDate,
    searchQuery,
    sortBy,
    sortDir,
    limit,
  };

  const handleGenerate = async () => {
    setErrorMessage(null);
    if (selectedColumns.length === 0) {
      setErrorMessage("Please select at least one column.");
      return;
    }

    setIsRunning(true);
    const res = await runCustomReport(currentConfig);
    setIsRunning(false);

    if ("error" in res && res.error) {
      setErrorMessage(res.error);
      return;
    }

    const colLabelMap = new Map(sourceDef.columns.map((c) => [c.key, c.label]));
    const activeCols = selectedColumns.map((k) => ({
      key: k,
      label: colLabelMap.get(k) || k,
    }));
    const propName =
      propertyId === "all"
        ? "All"
        : properties.find((p) => p.id === propertyId)?.property_name || propertyId;
    const filterSummary = [
      `Source: ${sourceDef.label}`,
      `Property: ${propName}`,
      startDate || endDate
        ? `Dates: ${startDate || "Start"} to ${endDate || "Present"}`
        : null,
      searchQuery.trim() ? `Search: ${searchQuery.trim()}` : null,
    ]
      .filter(Boolean)
      .join(" | ");

    setResult({
      rows: res.rows || [],
      totalCount: res.totalCount || 0,
      generatedAt: res.generatedAt || new Date().toISOString(),
      generatedBy: res.generatedBy || "Authenticated User",
      columns: activeCols,
      title: title.trim() || `${sourceDef.label} Report`,
      filterSummary,
    });
  };

  const handleLoadPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const found = presets.find((p) => p.id === presetId);
    if (!found) return;
    setPresetName(found.name);
    setTitle(found.config.title);
    setSource(found.config.source);
    setSelectedColumns(found.config.columns);
    setPropertyId(found.config.propertyId || "all");
    setStartDate(found.config.startDate || "");
    setEndDate(found.config.endDate || "");
    setSearchQuery(found.config.searchQuery || "");
    setSortBy(found.config.sortBy || found.config.columns[0] || "");
    setSortDir(found.config.sortDir || "desc");
    setLimit(found.config.limit || 250);
    setResult(null);
  };

  const handleSavePreset = async () => {
    const nameToSave = (presetName || title).trim();
    if (!nameToSave) {
      setErrorMessage("Enter a preset name to save this configuration.");
      return;
    }
    setErrorMessage(null);
    setIsSavingPreset(true);
    const res = await saveCustomReportPreset({
      id: selectedPresetId || undefined,
      name: nameToSave,
      config: currentConfig,
    });
    setIsSavingPreset(false);

    if ("error" in res && res.error) {
      setErrorMessage(res.error);
      return;
    }
    if (res.presets) setPresets(res.presets);
    if (res.savedId) setSelectedPresetId(res.savedId);
    setPresetName(nameToSave);
  };

  const handleDeletePreset = async () => {
    if (!selectedPresetId) return;
    if (!confirm("Delete this saved report preset?")) return;
    const res = await deleteCustomReportPreset(selectedPresetId);
    if ("error" in res && res.error) {
      setErrorMessage(res.error);
      return;
    }
    if (res.presets) setPresets(res.presets);
    setSelectedPresetId("");
    setPresetName("");
  };

  const excelData = useMemo(() => {
    if (!result) return [];
    return result.rows.map((row) => {
      const obj: Record<string, string | number> = {};
      for (const col of result.columns) {
        obj[col.label] = row[col.key] ?? "";
      }
      return obj;
    });
  }, [result]);

  const pdfColumns = result ? result.columns.map((c) => c.label) : [];
  const pdfRows = result
    ? result.rows.map((row) => result.columns.map((col) => row[col.key] ?? ""))
    : [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Custom Reports Designer</CardTitle>
          <CardDescription>
            Build tailored reports from any MANTIS module, select and reorder
            columns, save reusable templates, and export with timestamp &amp;
            generator stamp.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Saved Presets Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 rounded-lg border bg-slate-50/70 dark:bg-slate-900/40">
            <div className="md:col-span-4 space-y-1">
              <Label className="text-xs">Load Saved Template</Label>
              <select
                value={selectedPresetId}
                onChange={(e) => handleLoadPreset(e.target.value)}
                className={selectClassName}
              >
                <option value="">— New Custom Report —</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4 space-y-1">
              <Label className="text-xs">Template Name</Label>
              <Input
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="e.g. Monthly Generator PM Summary"
                className="h-9"
              />
            </div>
            <div className="md:col-span-4 flex items-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleSavePreset}
                disabled={isSavingPreset}
                className="h-9 flex-1"
              >
                {isSavingPreset ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                {selectedPresetId ? "Update Template" : "Save Template"}
              </Button>
              {selectedPresetId && (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-9 w-9 p-0 text-red-500 hover:bg-red-50"
                  title="Delete Template"
                  onClick={handleDeletePreset}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {/* Core Configuration */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Report Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter report title"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Data Source</Label>
              <select
                value={source}
                onChange={(e) =>
                  handleSourceChange(e.target.value as CustomReportSourceDef["key"])
                }
                className={selectClassName}
              >
                {CUSTOM_REPORT_SOURCES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Property Filter</Label>
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className={selectClassName}
              >
                <option value="all">All Properties</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.property_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date, Search, Sort, Limit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">{sourceDef.dateFieldLabel} From</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{sourceDef.dateFieldLabel} To</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Search / Status Filter</Label>
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Match any selected column..."
                className="h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Sort By</Label>
              <div className="flex gap-1.5">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className={selectClassName}
                >
                  {sourceDef.columns.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={sortDir}
                  onChange={(e) => setSortDir(e.target.value as "asc" | "desc")}
                  className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="desc">Desc</option>
                  <option value="asc">Asc</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Row Limit</Label>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className={selectClassName}
              >
                <option value={50}>50 rows</option>
                <option value={100}>100 rows</option>
                <option value={250}>250 rows</option>
                <option value={500}>500 rows</option>
                <option value={1000}>1000 rows</option>
              </select>
            </div>
          </div>

          {/* Column Picker */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <Label>Columns ({selectedColumns.length} selected)</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    setSelectedColumns(sourceDef.columns.map((c) => c.key))
                  }
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setSelectedColumns([])}
                >
                  Clear All
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {sourceDef.columns.map((col) => {
                const checked = selectedColumns.includes(col.key);
                return (
                  <label
                    key={col.key}
                    className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs cursor-pointer select-none transition-colors ${
                      checked
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
                        : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleColumn(col.key)}
                      className="accent-emerald-600"
                    />
                    {col.label}
                  </label>
                );
              })}
            </div>

            {selectedColumns.length > 1 && (
              <div className="pt-1">
                <p className="text-[11px] text-muted-foreground mb-1.5">
                  Column Order:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedColumns.map((colKey, idx) => {
                    const colDef = sourceDef.columns.find((c) => c.key === colKey);
                    return (
                      <div
                        key={colKey}
                        className="flex items-center gap-1 rounded border bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                      >
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveColumn(colKey, -1)}
                          className="text-slate-400 hover:text-slate-900 disabled:opacity-30"
                          title="Move Left"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <span>{colDef?.label || colKey}</span>
                        <button
                          type="button"
                          disabled={idx === selectedColumns.length - 1}
                          onClick={() => handleMoveColumn(colKey, 1)}
                          className="text-slate-400 hover:text-slate-900 disabled:opacity-30"
                          title="Move Right"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {errorMessage && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {errorMessage}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleGenerate}
              disabled={isRunning || selectedColumns.length === 0}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isRunning ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Play className="mr-2 h-4 w-4" />
              )}
              Generate Report
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Preview & Export */}
      {result && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>{result.title}</CardTitle>
              <CardDescription>
                Showing {result.rows.length} of {result.totalCount} matching
                record(s).
              </CardDescription>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-1">
                <span className="flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-emerald-600" />
                  Generated by:{" "}
                  <strong className="text-foreground">{result.generatedBy}</strong>
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  {new Date(result.generatedAt).toLocaleString()}
                </span>
              </div>
            </div>
            <ExportButtons
              filename={result.title.replace(/[^a-z0-9]+/gi, "_")}
              pdfTitle={result.title}
              pdfColumns={pdfColumns}
              pdfRows={pdfRows}
              excelData={excelData}
              generatedBy={result.generatedBy}
              filterSummary={result.filterSummary}
            />
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  {result.columns.map((col) => (
                    <TableHead key={col.key} className="whitespace-nowrap">
                      {col.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={result.columns.length}
                      className="text-center text-slate-500 py-8"
                    >
                      No records match your custom report filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  result.rows.map((row, idx) => (
                    <TableRow key={idx}>
                      {result.columns.map((col) => (
                        <TableCell key={col.key} className="text-sm">
                          {row[col.key] === "" || row[col.key] === null
                            ? "—"
                            : String(row[col.key])}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
