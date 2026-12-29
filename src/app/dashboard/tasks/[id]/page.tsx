import { createAdminClient, createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
import { ClientTaskDetails } from "./ClientTaskDetails";

export default async function MobileTaskDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: task, error } = await supabase
    .from("corrective_actions")
    .select(`
      *,
      inspection_reports(reference_number, checkpoints(checkpoint_name, property_id))
    `)
    .eq("id", resolvedParams.id)
    .single();

  if (error || !task) {
    notFound();
  }

  const supabaseAdmin = createAdminClient();
  const { data: personnelData } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, email")
    .order("full_name", { ascending: true });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 pb-20">
      <ClientTaskDetails 
        task={task} 
        personnel={personnelData || []} 
        currentUserId={user.id} 
      />
    </div>
  );
}
