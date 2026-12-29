"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";

type ProjectPriority = "Low" | "Medium" | "High" | "Critical";
type ProjectStatus =
  | "Planning"
  | "In Progress"
  | "On Hold"
  | "Completed"
  | "Cancelled";
type MilestoneStatus = "Pending" | "In Progress" | "Completed" | "Blocked";
type ProjectEventType =
  | "created"
  | "updated"
  | "status_changed"
  | "milestone"
  | "note";

const VALID_PRIORITIES: ProjectPriority[] = [
  "Low",
  "Medium",
  "High",
  "Critical",
];
const VALID_STATUSES: ProjectStatus[] = [
  "Planning",
  "In Progress",
  "On Hold",
  "Completed",
  "Cancelled",
];
const VALID_MILESTONE_STATUSES: MilestoneStatus[] = [
  "Pending",
  "In Progress",
  "Completed",
  "Blocked",
];

async function getCurrentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

function generateProjectCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(100 + Math.random() * 900);
  return `PRJ-${y}${m}${d}-${rand}`;
}

async function recordProjectUpdate(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  entry: {
    project_id: string;
    event_type: ProjectEventType;
    summary: string;
    actor_id?: string | null;
  }
) {
  const { error } = await supabaseAdmin.from("project_updates").insert({
    project_id: entry.project_id,
    event_type: entry.event_type,
    summary: entry.summary,
    actor_id: entry.actor_id ?? null,
  });

  if (error) {
    console.error("Error recording project update:", error.message);
  }
}

async function recalculateProjectProgress(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  projectId: string
) {
  const { data: milestones } = await supabaseAdmin
    .from("project_milestones")
    .select("status")
    .eq("project_id", projectId);

  if (!milestones || milestones.length === 0) return;

  const completed = milestones.filter((m) => m.status === "Completed").length;
  const pct = Math.round((completed / milestones.length) * 100);

  await supabaseAdmin
    .from("projects")
    .update({ progress: pct, updated_at: new Date().toISOString() })
    .eq("id", projectId);
}

export async function createProject(data: {
  project_name: string;
  description?: string;
  property_id?: string | null;
  category?: string;
  priority: ProjectPriority;
  status?: ProjectStatus;
  manager_id?: string | null;
  start_date?: string | null;
  target_end_date?: string | null;
  budget?: number;
  actual_cost?: number;
  progress?: number;
}) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const project_name = (data.project_name ?? "").trim();
  if (!project_name) return { error: "Project name is required." };

  const priority: ProjectPriority = VALID_PRIORITIES.includes(data.priority)
    ? data.priority
    : "Medium";
  const status: ProjectStatus =
    data.status && VALID_STATUSES.includes(data.status)
      ? data.status
      : "Planning";

  const budget = Number(data.budget ?? 0);
  const actual_cost = Number(data.actual_cost ?? 0);
  const progress = Math.min(100, Math.max(0, Math.round(Number(data.progress ?? 0))));

  if (!Number.isFinite(budget) || budget < 0) {
    return { error: "Budget must be a non-negative number." };
  }
  if (!Number.isFinite(actual_cost) || actual_cost < 0) {
    return { error: "Actual cost must be a non-negative number." };
  }
  if (!Number.isFinite(progress)) {
    return { error: "Progress must be between 0 and 100." };
  }

  const supabaseAdmin = createAdminClient();
  let created: { id: string; project_code: string } | null = null;
  let lastError: string | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const project_code = generateProjectCode();
    const { data: inserted, error } = await supabaseAdmin
      .from("projects")
      .insert({
        project_code,
        project_name,
        description: data.description?.trim() || null,
        property_id: data.property_id?.trim() || null,
        category: data.category?.trim() || "Renovation",
        priority,
        status,
        manager_id: data.manager_id?.trim() || null,
        start_date: data.start_date?.trim() || null,
        target_end_date: data.target_end_date?.trim() || null,
        budget,
        actual_cost,
        progress: status === "Completed" ? 100 : progress,
        actual_end_date:
          status === "Completed" ? new Date().toISOString().split("T")[0] : null,
        created_by: actorId,
      })
      .select("id, project_code")
      .single();

    if (!error && inserted) {
      created = inserted;
      break;
    }
    if (error?.code === "23505") {
      lastError = error.message;
      continue;
    }
    return { error: error?.message || "Failed to create project." };
  }

  if (!created) {
    return { error: lastError || "Could not generate unique project code." };
  }

  await recordProjectUpdate(supabaseAdmin, {
    project_id: created.id,
    event_type: "created",
    summary: `Project ${created.project_code} "${project_name}" created (${status})`,
    actor_id: actorId,
  });

  revalidatePath("/admin/projects");
  return { success: true, id: created.id, project_code: created.project_code };
}

export async function updateProject(
  id: string,
  data: {
    project_name: string;
    description?: string;
    property_id?: string | null;
    category?: string;
    priority: ProjectPriority;
    status: ProjectStatus;
    manager_id?: string | null;
    start_date?: string | null;
    target_end_date?: string | null;
    actual_end_date?: string | null;
    budget?: number;
    actual_cost?: number;
    progress?: number;
  }
) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const project_name = (data.project_name ?? "").trim();
  if (!project_name) return { error: "Project name is required." };

  const priority: ProjectPriority = VALID_PRIORITIES.includes(data.priority)
    ? data.priority
    : "Medium";
  const status: ProjectStatus = VALID_STATUSES.includes(data.status)
    ? data.status
    : "Planning";
  const budget = Number(data.budget ?? 0);
  const actual_cost = Number(data.actual_cost ?? 0);
  const progress = Math.min(100, Math.max(0, Math.round(Number(data.progress ?? 0))));

  if (!Number.isFinite(budget) || budget < 0) {
    return { error: "Budget must be a non-negative number." };
  }
  if (!Number.isFinite(actual_cost) || actual_cost < 0) {
    return { error: "Actual cost must be a non-negative number." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: current } = await supabaseAdmin
    .from("projects")
    .select("status, actual_end_date")
    .eq("id", id)
    .single();

  if (!current) return { error: "Project not found." };

  const actualEndDate =
    status === "Completed"
      ? data.actual_end_date?.trim() ||
        current.actual_end_date ||
        new Date().toISOString().split("T")[0]
      : data.actual_end_date?.trim() || null;

  const { error } = await supabaseAdmin
    .from("projects")
    .update({
      project_name,
      description: data.description?.trim() || null,
      property_id: data.property_id?.trim() || null,
      category: data.category?.trim() || "Renovation",
      priority,
      status,
      manager_id: data.manager_id?.trim() || null,
      start_date: data.start_date?.trim() || null,
      target_end_date: data.target_end_date?.trim() || null,
      actual_end_date: actualEndDate,
      budget,
      actual_cost,
      progress: status === "Completed" ? 100 : progress,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  const statusChanged = current.status !== status;
  await recordProjectUpdate(supabaseAdmin, {
    project_id: id,
    event_type: statusChanged ? "status_changed" : "updated",
    summary: statusChanged
      ? `Project status changed from ${current.status} to ${status}`
      : `Project details updated`,
    actor_id: actorId,
  });

  revalidatePath("/admin/projects");
  return { success: true };
}

export async function updateProjectStatus(id: string, status: string) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  if (!VALID_STATUSES.includes(status as ProjectStatus)) {
    return { error: "Invalid project status." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: current } = await supabaseAdmin
    .from("projects")
    .select("status")
    .eq("id", id)
    .single();

  if (!current) return { error: "Project not found." };

  const payload: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (status === "Completed") {
    payload.actual_end_date = new Date().toISOString().split("T")[0];
    payload.progress = 100;
  }

  const { error } = await supabaseAdmin
    .from("projects")
    .update(payload)
    .eq("id", id);

  if (error) return { error: error.message };

  await recordProjectUpdate(supabaseAdmin, {
    project_id: id,
    event_type: "status_changed",
    summary: `Status changed from ${current.status} to ${status}`,
    actor_id: actorId,
  });

  revalidatePath("/admin/projects");
  return { success: true };
}

export async function deleteProject(id: string) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("projects").delete().eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/admin/projects");
  return { success: true };
}

export async function addProjectMilestone(
  projectId: string,
  data: {
    title: string;
    description?: string;
    assigned_to?: string | null;
    due_date?: string | null;
  }
) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const title = (data.title ?? "").trim();
  if (!title) return { error: "Milestone title is required." };

  const supabaseAdmin = createAdminClient();
  const { count } = await supabaseAdmin
    .from("project_milestones")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);

  const { error } = await supabaseAdmin.from("project_milestones").insert({
    project_id: projectId,
    title,
    description: data.description?.trim() || null,
    assigned_to: data.assigned_to?.trim() || null,
    due_date: data.due_date?.trim() || null,
    status: "Pending",
    sort_order: (count ?? 0) + 1,
  });

  if (error) return { error: error.message };

  await recalculateProjectProgress(supabaseAdmin, projectId);
  await recordProjectUpdate(supabaseAdmin, {
    project_id: projectId,
    event_type: "milestone",
    summary: `Added milestone "${title}"`,
    actor_id: actorId,
  });

  revalidatePath("/admin/projects");
  return { success: true };
}

export async function updateProjectMilestoneStatus(
  milestoneId: string,
  status: string
) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  if (!VALID_MILESTONE_STATUSES.includes(status as MilestoneStatus)) {
    return { error: "Invalid milestone status." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: milestone } = await supabaseAdmin
    .from("project_milestones")
    .select("id, project_id, title")
    .eq("id", milestoneId)
    .single();

  if (!milestone) return { error: "Milestone not found." };

  const { error } = await supabaseAdmin
    .from("project_milestones")
    .update({
      status,
      completed_at: status === "Completed" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", milestoneId);

  if (error) return { error: error.message };

  await recalculateProjectProgress(supabaseAdmin, milestone.project_id);
  await recordProjectUpdate(supabaseAdmin, {
    project_id: milestone.project_id,
    event_type: "milestone",
    summary: `Milestone "${milestone.title}" marked as ${status}`,
    actor_id: actorId,
  });

  revalidatePath("/admin/projects");
  return { success: true };
}

export async function deleteProjectMilestone(milestoneId: string) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { data: milestone } = await supabaseAdmin
    .from("project_milestones")
    .select("id, project_id, title")
    .eq("id", milestoneId)
    .single();

  if (!milestone) return { error: "Milestone not found." };

  const { error } = await supabaseAdmin
    .from("project_milestones")
    .delete()
    .eq("id", milestoneId);

  if (error) return { error: error.message };

  await recalculateProjectProgress(supabaseAdmin, milestone.project_id);
  await recordProjectUpdate(supabaseAdmin, {
    project_id: milestone.project_id,
    event_type: "milestone",
    summary: `Removed milestone "${milestone.title}"`,
    actor_id: actorId,
  });

  revalidatePath("/admin/projects");
  return { success: true };
}

export async function addProjectNote(projectId: string, note: string) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const trimmed = (note ?? "").trim();
  if (!trimmed) return { error: "Note cannot be empty." };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("project_updates").insert({
    project_id: projectId,
    event_type: "note",
    summary: trimmed,
    actor_id: actorId,
  });

  if (error) return { error: error.message };

  revalidatePath("/admin/projects");
  return { success: true };
}
