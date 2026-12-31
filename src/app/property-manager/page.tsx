import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PropertyManagerPortalClient } from "@/components/PropertyManagerPortalClient";
import { loadPropertyManagerData } from "@/lib/property-manager-data";
import { getUserPermissions, hasPermission } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

export default async function PropertyManagerPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const params = await searchParams;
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

  const allowDesktopView = params.view === "desktop";
  if (!allowDesktopView) {
    const headerList = await headers();
    const secChMobile = headerList.get("sec-ch-ua-mobile");
    const userAgent = headerList.get("user-agent") || "";
    const isMobileRequest =
      secChMobile === "?1" || MOBILE_UA_REGEX.test(userAgent);

    if (isMobileRequest) {
      redirect("/property-manager/mobile");
    }
  }

  const data = await loadPropertyManagerData(user);

  return (
    <PropertyManagerPortalClient
      {...data}
      allowDesktopView={allowDesktopView}
    />
  );
}
