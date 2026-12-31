import { redirect } from "next/navigation";
import { PropertyManagerMobileClient } from "@/components/PropertyManagerMobileClient";
import { loadPropertyManagerData } from "@/lib/property-manager-data";
import { getUserPermissions, hasPermission } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PropertyManagerMobilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "property_manager.view")) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-slate-50 dark:bg-slate-950">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500 max-w-md">
          You do not have permission to access the Property Manager Portal.
        </p>
      </div>
    );
  }

  const data = await loadPropertyManagerData(user);

  return <PropertyManagerMobileClient {...data} />;
}
