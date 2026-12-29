import { ReactNode } from "react";
import { redirect } from "next/navigation";
import {
  ReportMetadataProvider,
  ReportStampBanner,
} from "@/components/ReportMetadataContext";
import { ReportsTabNav } from "@/components/ReportsTabNav";
import { getUserPermissions, hasAnyPermission } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export default async function ReportsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, userPerms] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", user.id)
      .maybeSingle(),
    getUserPermissions(supabase, user.id),
  ]);

  const canAccessReports = hasAnyPermission(userPerms, [
    "reports.view",
    "reports.manage",
    "reports.insights",
    "reports.custom",
  ]);

  if (!canAccessReports) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view reports.
        </p>
      </div>
    );
  }

  const generatedByEmail = profile?.email || user.email || "";
  const generatedBy = profile?.full_name?.trim() || generatedByEmail || "Authenticated User";
  const generatedAt = new Date().toISOString();

  return (
    <ReportMetadataProvider
      generatedBy={generatedBy}
      generatedByEmail={generatedByEmail}
      generatedAt={generatedAt}
    >
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Reports
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Export and analyze system data across all MANTIS modules.
            </p>
          </div>
          <ReportStampBanner />
        </div>

        <div className="border-b border-slate-200 dark:border-slate-800">
          <ReportsTabNav />
        </div>

        <div className="pt-2">{children}</div>
      </div>
    </ReportMetadataProvider>
  );
}
