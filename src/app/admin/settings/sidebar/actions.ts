"use server";

import { revalidatePath } from "next/cache";
import {
  DEFAULT_SIDEBAR_GROUPS,
  normalizeSidebarConfig,
  type SidebarGroupConfig,
} from "@/lib/admin-nav";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export async function saveSidebarLayout(groups: SidebarGroupConfig[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const normalized = normalizeSidebarConfig(groups);
  const supabaseAdmin = createAdminClient();

  const { error } = await supabaseAdmin.from("app_settings").upsert(
    {
      key: "admin_sidebar_groups",
      value: normalized,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) return { error: error.message };

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/settings/sidebar");
  return { success: true, groups: normalized };
}

export async function resetSidebarLayout() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("app_settings")
    .delete()
    .eq("key", "admin_sidebar_groups");

  if (error) return { error: error.message };

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/settings/sidebar");
  return {
    success: true,
    groups: DEFAULT_SIDEBAR_GROUPS.map((g) => ({
      ...g,
      items: [...g.items],
    })),
  };
}
