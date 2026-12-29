import { SidebarSettingsClient } from "@/components/SidebarSettingsClient";
import { normalizeSidebarConfig } from "@/lib/admin-nav";
import { getUserPermissions, hasPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SidebarSettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "settings.manage")) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to configure system settings.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();
  const { data: setting } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "admin_sidebar_groups")
    .maybeSingle();

  const initialGroups = normalizeSidebarConfig(setting?.value ?? null);

  return <SidebarSettingsClient initialGroups={initialGroups} />;
}
