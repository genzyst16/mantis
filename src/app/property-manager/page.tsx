import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PropertyManagerPortalClient } from "@/components/PropertyManagerPortalClient";
import { loadPropertyManagerData } from "@/lib/property-manager-data";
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
