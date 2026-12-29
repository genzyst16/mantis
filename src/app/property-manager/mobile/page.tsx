import { redirect } from "next/navigation";
import { PropertyManagerMobileClient } from "@/components/PropertyManagerMobileClient";
import { loadPropertyManagerData } from "@/lib/property-manager-data";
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

  const data = await loadPropertyManagerData(user);

  return <PropertyManagerMobileClient {...data} />;
}
