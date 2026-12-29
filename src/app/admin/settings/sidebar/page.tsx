import { SidebarSettingsClient } from "@/components/SidebarSettingsClient";
import { normalizeSidebarConfig } from "@/lib/admin-nav";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SidebarSettingsPage() {
  const supabaseAdmin = createAdminClient();
  const { data: setting } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "admin_sidebar_groups")
    .maybeSingle();

  const initialGroups = normalizeSidebarConfig(setting?.value ?? null);

  return <SidebarSettingsClient initialGroups={initialGroups} />;
}
