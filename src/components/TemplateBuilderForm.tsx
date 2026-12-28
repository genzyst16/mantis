"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { createTemplate } from "@/app/actions/phase4";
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
  TEMPLATE_MODULES,
  TEMPLATE_PRESETS,
  type TemplateFieldDraft,
  type TemplateModuleType,
  type TemplatePreset,
} from "@/lib/template-presets";

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export function TemplateBuilderForm({
  categories = [],
  onSuccess,
}: {
  categories?: { id: string; name: string }[];
  onSuccess?: () => void;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [moduleType, setModuleType] = useState<TemplateModuleType>("general");
  const [equipmentCategory, setEquipmentCategory] = useState("");
  const [fields, setFields] = useState<TemplateFieldDraft[]>([
    {
      field_key: "status",
      field_label: "Status",
      field_type: "dropdown",
      is_required: true,
      options: ["Good", "Fair", "Poor"],
      raw_options: "Good, Fair, Poor",
    },
  ]);

  const applyPreset = (preset: TemplatePreset) => {
    setName(preset.template_name);
    setDescription(preset.description);
    setModuleType(preset.module_type);
    setEquipmentCategory(preset.equipment_category || "");
    setFields(preset.fields.map((f) => ({ ...f, options: f.options ? [...f.options] : undefined })));
  };

  const addField = () => {
    setFields([
      ...fields,
      {
        field_key: "",
        field_label: "",
        field_type: "text",
        is_required: false,
        max_length: null,
      },
    ]);
  };

  const removeField = (index: number) => {
    setFields(fields.filter((_, i) => i !== index));
  };

  const updateField = (
    index: number,
    key: keyof TemplateFieldDraft,
    value: TemplateFieldDraft[keyof TemplateFieldDraft]
  ) => {
    setFields((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [key]: value };
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fields.length === 0) return alert("Add at least one parameter");

    const finalFields = fields.map((f) => ({
      ...f,
      field_key:
        f.field_key ||
        f.field_label
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_|_$/g, ""),
    }));

    setIsSubmitting(true);
    const result = await createTemplate(
      name,
      description,
      finalFields,
      moduleType,
      moduleType === "equipment" ? equipmentCategory : null
    );

    if (result.error) {
      alert(result.error);
    } else {
      setName("");
      setDescription("");
      setModuleType("general");
      setEquipmentCategory("");
      setFields([
        {
          field_key: "status",
          field_label: "Status",
          field_type: "dropdown",
          is_required: true,
          options: ["Good", "Fair", "Poor"],
          raw_options: "Good, Fair, Poor",
        },
      ]);
      router.refresh();
      if (onSuccess) onSuccess();
    }
    setIsSubmitting(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Template Builder</CardTitle>
        <CardDescription>
          Design custom checklists and parameters aligned with Equipment, HVAC, Utilities, and Repairs &amp; Maintenance.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Quick-Start Module Presets */}
        <div className="rounded-lg border bg-muted/30 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            Quick-Start Module Presets
          </div>
          <p className="text-xs text-muted-foreground">
            Click a preset to pre-fill fields matching your updated modules, then customize before saving.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {TEMPLATE_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                type="button"
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={() => applyPreset(preset)}
              >
                {preset.shortLabel}
              </Button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Template Name *</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Generator Routine Check"
              />
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Daily inspection checklist"
              />
            </div>

            <div className="space-y-2">
              <Label>Target Module *</Label>
              <select
                value={moduleType}
                onChange={(e) => {
                  const next = e.target.value as TemplateModuleType;
                  setModuleType(next);
                  if (next !== "equipment") setEquipmentCategory("");
                }}
                className={selectClassName}
              >
                {TEMPLATE_MODULES.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {moduleType === "equipment" && (
              <div className="space-y-2">
                <Label>Equipment Category (optional)</Label>
                <select
                  value={equipmentCategory}
                  onChange={(e) => setEquipmentCategory(e.target.value)}
                  className={selectClassName}
                >
                  <option value="">All Equipment Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {equipmentCategory &&
                    !categories.some((c) => c.name === equipmentCategory) && (
                      <option value={equipmentCategory}>{equipmentCategory}</option>
                    )}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex justify-between items-center border-b pb-2">
              <Label className="text-lg">Parameters</Label>
              <Button type="button" variant="outline" size="sm" onClick={addField}>
                <Plus className="h-4 w-4 mr-1" /> Add Field
              </Button>
            </div>

            {fields.map((field, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-3 bg-slate-50 dark:bg-slate-900 p-4 rounded-lg border"
              >
                <div className="flex flex-wrap sm:flex-nowrap items-end gap-3">
                  <div className="flex-1 space-y-2 min-w-[200px]">
                    <Label>Field Label</Label>
                    <Input
                      required
                      value={field.field_label}
                      onChange={(e) =>
                        updateField(idx, "field_label", e.target.value)
                      }
                      placeholder="e.g. Fuel Level (%)"
                    />
                  </div>
                  <div className="w-40 space-y-2">
                    <Label>Type</Label>
                    <select
                      value={field.field_type}
                      onChange={(e) =>
                        updateField(
                          idx,
                          "field_type",
                          e.target.value as TemplateFieldDraft["field_type"]
                        )
                      }
                      className={selectClassName}
                    >
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="dropdown">Dropdown</option>
                      <option value="photo">Photo</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2 h-9 mb-0.5">
                    <input
                      type="checkbox"
                      checked={field.is_required}
                      onChange={(e) =>
                        updateField(idx, "is_required", e.target.checked)
                      }
                      id={`req-${idx}`}
                      className="h-4 w-4 rounded border-input accent-emerald-600"
                    />
                    <Label htmlFor={`req-${idx}`}>Required</Label>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-red-500 h-9 w-9 p-0"
                    onClick={() => removeField(idx)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

                {field.field_type === "dropdown" && (
                  <div className="w-full">
                    <Label className="text-xs text-slate-500 mb-1 block">
                      Dropdown Options (comma separated)
                    </Label>
                    <Input
                      placeholder="e.g. Good, Fair, Needs Repair"
                      value={
                        field.raw_options !== undefined
                          ? field.raw_options
                          : field.options
                            ? field.options.join(", ")
                            : ""
                      }
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateField(idx, "raw_options", raw);
                        updateField(
                          idx,
                          "options",
                          raw
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean)
                        );
                      }}
                    />
                  </div>
                )}

                {(field.field_type === "text" || field.field_type === "number") && (
                  <div className="w-64">
                    <Label className="text-xs text-slate-500 mb-1 block">
                      {field.field_type === "text" ? "Max Characters" : "Max Digits"}
                    </Label>
                    <Input
                      type="number"
                      placeholder={field.field_type === "text" ? "e.g. 100" : "e.g. 5"}
                      value={field.max_length || ""}
                      onChange={(e) =>
                        updateField(
                          idx,
                          "max_length",
                          e.target.value ? parseInt(e.target.value, 10) : null
                        )
                      }
                    />
                  </div>
                )}

                {field.field_type === "photo" && (
                  <div className="w-full text-xs text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 p-2 rounded-md border border-blue-200 dark:border-blue-900/50">
                    This parameter triggers the device&apos;s camera during scanning to securely capture and hash a photo.
                  </div>
                )}
              </div>
            ))}
          </div>

          <Button
            type="submit"
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
            disabled={isSubmitting}
          >
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save Template
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
