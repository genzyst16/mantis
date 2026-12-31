import { TemplateBuilderForm } from "@/components/TemplateBuilderForm";
import { TemplatesListClient } from "@/components/TemplatesListClient";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/server";
import { getUserPermissions, hasAnyPermission, hasPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function AdminTemplatesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasAnyPermission(userPerms, ["templates.view", "templates.manage"])) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view Templates.
        </p>
      </div>
    );
  }
  const canManage = hasPermission(userPerms, "templates.manage");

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
          {canManage && <TabsTrigger value="create">Template Builder</TabsTrigger>}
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
