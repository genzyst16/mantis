import { CustomReportDesignerClient } from "@/components/CustomReportDesignerClient";
import type { SavedCustomReportPreset } from "@/lib/custom-reports";
import { getUserPermissions, hasAnyPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CustomReportsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (
    !hasAnyPermission(userPerms, [
      "reports.custom",
      "reports.manage",
      "reports.view",
    ])
  ) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to use the Custom Reports Designer.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();
  const [{ data: propertiesData }, { data: presetSetting }] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "custom_report_templates")
      .maybeSingle(),
  ]);

  const initialPresets: SavedCustomReportPreset[] = Array.isArray(
    presetSetting?.value
  )
    ? (presetSetting.value as SavedCustomReportPreset[])
    : [];

  return (
    <CustomReportDesignerClient
      properties={propertiesData || []}
      initialPresets={initialPresets}
    />
  );
}
