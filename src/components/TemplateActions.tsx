"use client";

import { useState } from "react";
import { Edit, Loader2, Plus, Trash2 } from "lucide-react";
import { deleteTemplate, updateTemplate } from "@/app/actions/phase4";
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
  TEMPLATE_MODULES,
  type TemplateFieldDraft,
  type TemplateModuleType,
} from "@/lib/template-presets";

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

function mapDbFieldsToDraft(rawFields: any[] | undefined): TemplateFieldDraft[] {
  if (!Array.isArray(rawFields)) return [];
  return [...rawFields]
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map((f) => {
      const options = Array.isArray(f.options_json)
        ? f.options_json.map(String)
        : Array.isArray(f.options)
          ? f.options.map(String)
          : undefined;
      return {
        field_key: f.field_key || "",
        field_label: f.field_label || "",
        field_type: (f.field_type || "text") as TemplateFieldDraft["field_type"],
        is_required: Boolean(f.is_required),
        options,
        raw_options: options ? options.join(", ") : "",
        max_length: f.validation_rules_json?.max_length ?? f.max_length ?? null,
      };
    });
}

export function TemplateActions({
  template,
  categories = [],
}: {
  template: any;
  categories?: { id: string; name: string }[];
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [name, setName] = useState(template.template_name || "");
  const [description, setDescription] = useState(template.description || "");
  const [moduleType, setModuleType] = useState<TemplateModuleType>(
    (template.module_type || "general") as TemplateModuleType
  );
  const [equipmentCategory, setEquipmentCategory] = useState(
    template.equipment_category || ""
  );
  const [fields, setFields] = useState<TemplateFieldDraft[]>(() =>
    mapDbFieldsToDraft(template.inspection_template_fields)
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setName(template.template_name || "");
      setDescription(template.description || "");
      setModuleType((template.module_type || "general") as TemplateModuleType);
      setEquipmentCategory(template.equipment_category || "");
      setFields(mapDbFieldsToDraft(template.inspection_template_fields));
    }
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

  const handleUpdate = async (e: React.FormEvent) => {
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
    const result = await updateTemplate(
      template.id,
      name,
      description,
      finalFields,
      moduleType,
      moduleType === "equipment" ? equipmentCategory : null
    );

    if (result.error) {
      alert(result.error);
    } else {
      setOpen(false);
    }
    setIsSubmitting(false);
  };

  const handleDelete = async () => {
    if (
      !confirm(
        `Are you sure you want to disable template "${template.template_name}"?`
      )
    )
      return;

    setIsDeleting(true);
    const res = await deleteTemplate(template.id);
    if (res.error) alert(res.error);
    setIsDeleting(false);
  };

  return (
    <div className="flex items-center justify-end gap-2">
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="text-slate-500 hover:text-emerald-600"
              title="Edit Template"
            />
          }
        >
          <Edit className="h-4 w-4" />
        </DialogTrigger>
        <DialogContent className="sm:max-w-3xl w-full max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Template: {template.template_name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-6 pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Template Name *</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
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
                        <option value={equipmentCategory}>
                          {equipmentCategory}
                        </option>
                      )}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="flex justify-between items-center border-b pb-2">
                <Label className="text-lg">Parameters</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addField}
                >
                  <Plus className="h-4 w-4 mr-1" /> Add Field
                </Button>
              </div>

              {fields.map((field, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-3 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border"
                >
                  <div className="flex flex-wrap sm:flex-nowrap items-end gap-3">
                    <div className="flex-1 space-y-2 min-w-[180px]">
                      <Label>Field Label</Label>
                      <Input
                        required
                        value={field.field_label}
                        onChange={(e) =>
                          updateField(idx, "field_label", e.target.value)
                        }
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
                        id={`req-${template.id}-${idx}`}
                        className="h-4 w-4 rounded border-input accent-emerald-600"
                      />
                      <Label htmlFor={`req-${template.id}-${idx}`}>
                        Required
                      </Label>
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
                    <div>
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

                  {(field.field_type === "text" ||
                    field.field_type === "number") && (
                    <div className="w-64">
                      <Label className="text-xs text-slate-500 mb-1 block">
                        {field.field_type === "text"
                          ? "Max Characters"
                          : "Max Digits"}
                      </Label>
                      <Input
                        type="number"
                        value={field.max_length || ""}
                        onChange={(e) =>
                          updateField(
                            idx,
                            "max_length",
                            e.target.value
                              ? parseInt(e.target.value, 10)
                              : null
                          )
                        }
                      />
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
              {isSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Save Changes
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Button
        variant="ghost"
        size="sm"
        onClick={handleDelete}
        disabled={isDeleting || !template.is_active}
        className="text-slate-500 hover:text-red-600"
        title="Disable Template"
      >
        {isDeleting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Trash2 className="h-4 w-4" />
        )}
      </Button>
    </div>
  );
}
