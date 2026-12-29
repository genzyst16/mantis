import {
  ProjectsDashboardClient,
  type ProjectMilestoneItem,
  type ProjectSummary,
  type ProjectUpdateEntry,
} from "@/components/ProjectsDashboardClient";
import { getUserPermissions, hasAnyPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminProjectsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasAnyPermission(userPerms, ["projects.view", "projects.manage"])) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view Projects.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();

  const [
    { data: rawProjects },
    { data: rawMilestones },
    { data: rawUpdates },
    { data: rawProperties },
    { data: rawProfiles },
    { data: rawProjectCategories },
  ] = await Promise.all([
    supabaseAdmin
      .from("projects")
      .select("*")
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("project_milestones")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .from("project_updates")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name", { ascending: true }),
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, email")
      .order("full_name", { ascending: true }),
    supabaseAdmin
      .from("project_categories")
      .select("name")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  const propertyMap = new Map(
    (rawProperties || []).map((p) => [p.id, p.property_name])
  );
  const profileMap = new Map(
    (rawProfiles || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const projects: ProjectSummary[] = (rawProjects || []).map((p) => ({
    id: p.id,
    project_code: p.project_code,
    project_name: p.project_name,
    description: p.description || null,
    property_id: p.property_id || null,
    property_name: p.property_id
      ? propertyMap.get(p.property_id) || "Unknown"
      : null,
    category: p.category || "Renovation",
    priority: p.priority,
    status: p.status,
    manager_id: p.manager_id || null,
    manager_name: p.manager_id
      ? profileMap.get(p.manager_id) || "Unknown"
      : null,
    start_date: p.start_date || null,
    target_end_date: p.target_end_date || null,
    actual_end_date: p.actual_end_date || null,
    budget: Number(p.budget ?? 0),
    actual_cost: Number(p.actual_cost ?? 0),
    progress: Number(p.progress ?? 0),
    created_at: p.created_at,
  }));

  const milestonesByProject: Record<string, ProjectMilestoneItem[]> = {};
  for (const m of rawMilestones || []) {
    const item: ProjectMilestoneItem = {
      id: m.id,
      project_id: m.project_id,
      title: m.title,
      description: m.description || null,
      status: m.status,
      assigned_to: m.assigned_to || null,
      assignee_name: m.assigned_to
        ? profileMap.get(m.assigned_to) || "Unknown"
        : null,
      due_date: m.due_date || null,
      completed_at: m.completed_at || null,
      sort_order: Number(m.sort_order ?? 0),
    };
    if (!milestonesByProject[m.project_id]) {
      milestonesByProject[m.project_id] = [];
    }
    milestonesByProject[m.project_id].push(item);
  }

  const updatesByProject: Record<string, ProjectUpdateEntry[]> = {};
  for (const u of rawUpdates || []) {
    const entry: ProjectUpdateEntry = {
      id: u.id,
      project_id: u.project_id,
      event_type: u.event_type,
      summary: u.summary,
      actor_name: u.actor_id
        ? profileMap.get(u.actor_id) || "Unknown"
        : "System",
      created_at: u.created_at,
    };
    if (!updatesByProject[u.project_id]) {
      updatesByProject[u.project_id] = [];
    }
    updatesByProject[u.project_id].push(entry);
  }

  return (
    <ProjectsDashboardClient
      projects={projects}
      milestonesByProject={milestonesByProject}
      updatesByProject={updatesByProject}
      properties={(rawProperties || []).map((p) => ({
        id: p.id,
        label: p.property_name,
      }))}
      personnel={(rawProfiles || []).map((p) => ({
        id: p.id,
        label: p.full_name || p.email || "Unknown",
      }))}
      categories={(rawProjectCategories || []).map((c) => c.name)}
    />
  );
}
