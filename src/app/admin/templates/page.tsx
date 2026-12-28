import { TemplateBuilderForm } from "@/components/TemplateBuilderForm";
import { TemplatesListClient } from "@/components/TemplatesListClient";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminTemplatesPage() {
  const supabase = await createClient();

  const [{ data: templates }, { data: categories }] = await Promise.all([
    supabase
      .from("inspection_templates")
      .select("*, inspection_template_fields(*)")
      .order("created_at", { ascending: false }),
    supabase
      .from("equipment_categories")
      .select("id, name")
      .order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Templates
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Build and organize inspection checklists for Equipment, HVAC, Utilities, and Repairs &amp; Maintenance.
          </p>
        </div>
      </div>

      <Tabs defaultValue="list" className="w-full space-y-4">
        <TabsList className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <TabsTrigger value="list">All Templates</TabsTrigger>
          <TabsTrigger value="create">Template Builder</TabsTrigger>
        </TabsList>

        <TabsContent value="list">
          <TemplatesListClient
            templates={templates || []}
            categories={categories || []}
          />
        </TabsContent>

        <TabsContent value="create">
          <TemplateBuilderForm categories={categories || []} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
