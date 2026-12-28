"use client";

import { useMemo, useState } from "react";
import { TemplateActions } from "@/components/TemplateActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  TEMPLATE_MODULES,
  getTemplateModuleMeta,
  type TemplateModuleType,
} from "@/lib/template-presets";

export function TemplatesListClient({
  templates,
  categories,
}: {
  templates: any[];
  categories: { id: string; name: string }[];
}) {
  const [moduleFilter, setModuleFilter] = useState<"all" | TemplateModuleType>("all");

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of templates) {
      const key = t.module_type || "general";
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    if (moduleFilter === "all") return templates;
    return templates.filter((t) => (t.module_type || "general") === moduleFilter);
  }, [templates, moduleFilter]);

  return (
    <Card>
      <CardHeader className="space-y-4">
        <div>
          <CardTitle>Dynamic Form Templates</CardTitle>
          <CardDescription>
            View and manage inspection templates organized by module (Equipment, HVAC, Utilities, and Repairs &amp; Maintenance).
          </CardDescription>
        </div>

        {/* Module filter pills */}
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={moduleFilter === "all" ? "default" : "outline"}
            className={
              moduleFilter === "all"
                ? "h-7 text-xs bg-slate-900 text-white hover:bg-slate-800"
                : "h-7 text-xs"
            }
            onClick={() => setModuleFilter("all")}
          >
            All ({templates.length})
          </Button>
          {TEMPLATE_MODULES.map((m) => (
            <Button
              key={m.key}
              type="button"
              size="sm"
              variant={moduleFilter === m.key ? "default" : "outline"}
              className={
                moduleFilter === m.key
                  ? "h-7 text-xs bg-slate-900 text-white hover:bg-slate-800"
                  : "h-7 text-xs"
              }
              onClick={() => setModuleFilter(m.key)}
            >
              {m.label} ({counts.get(m.key) || 0})
            </Button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Template Name</TableHead>
              <TableHead>Module</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Parameters</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTemplates.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-slate-500 py-6">
                  {templates.length === 0
                    ? "No templates built yet. Switch to the Template Builder tab to create one or start from a module preset."
                    : "No templates found for this module filter."}
                </TableCell>
              </TableRow>
            )}
            {filteredTemplates.map((tmpl: any) => {
              const meta = getTemplateModuleMeta(tmpl.module_type);
              return (
                <TableRow key={tmpl.id}>
                  <TableCell className="font-medium">{tmpl.template_name}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className={meta.badgeClassName}>{meta.label}</Badge>
                      {tmpl.equipment_category && (
                        <Badge variant="outline" className="text-[11px]">
                          {tmpl.equipment_category}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-slate-500 text-sm">
                    {tmpl.description || "N/A"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {tmpl.inspection_template_fields?.length || 0} fields
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {tmpl.is_active ? (
                      <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="secondary">Inactive</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <TemplateActions template={tmpl} categories={categories} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
