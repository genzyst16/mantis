import { ReactNode } from "react";
import { ReportsTabNav } from "@/components/ReportsTabNav";

export default function ReportsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Reports</h2>
          <p className="text-slate-500 text-sm mt-1">Export and analyze system data across different modules.</p>
        </div>
      </div>

      <div className="border-b border-slate-200 dark:border-slate-800">
        <ReportsTabNav />
      </div>

      <div className="pt-2">
        {children}
      </div>
    </div>
  );
}
