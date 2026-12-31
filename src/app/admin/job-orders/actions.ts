"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";

type JobOrderPriority = "Low" | "Medium" | "High" | "Urgent";
type JobOrderStatus =
  | "Submitted"
  | "Approved"
  | "Assigned"
  | "In Progress"
  | "On Hold"
  | "Completed"
  | "Closed"
  | "Rejected";
type JobOrderHistoryEventType =
  | "created"
  | "updated"
  | "status_changed"
  | "assigned"
  | "completed"
  | "closed"
  | "rejected"
  | "comment";

const VALID_PRIORITIES: JobOrderPriority[] = ["Low", "Medium", "High", "Urgent"];
const VALID_STATUSES: JobOrderStatus[] = [
  "Submitted",
  "Approved",
  "Assigned",
  "In Progress",
  "On Hold",
  "Completed",
  "Closed",
  "Rejected",
];

async function getCurrentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function getProfileName(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  userId: string | null | undefined
): Promise<string> {
  if (!userId) return "Unassigned";
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("full_name, email")
    .eq("id", userId)
    .single();
  return data?.full_name || data?.email || "Unknown";
}

async function getPropertyName(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  propertyId: string | null | undefined
): Promise<string> {
  if (!propertyId) return "None";
  const { data } = await supabaseAdmin
    .from("properties")
    .select("property_name")
    .eq("id", propertyId)
    .single();
  return data?.property_name || "Unknown";
}

async function getCategoryName(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  categoryId: string | null | undefined
): Promise<string> {
  if (!categoryId) return "None";
  const { data } = await supabaseAdmin
    .from("job_order_categories")
    .select("name")
    .eq("id", categoryId)
    .single();
  return data?.name || "Unknown";
}

function generateReferenceNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `JO-${y}${m}${d}-${rand}`;
}

async function recordJobOrderHistory(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  entry: {
    job_order_id: string;
    event_type: JobOrderHistoryEventType;
    summary: string;
    details?: Record<string, unknown>;
    actor_id?: string | null;
  }
) {
  const { error } = await supabaseAdmin.from("job_order_history").insert({
    job_order_id: entry.job_order_id,
    event_type: entry.event_type,
    summary: entry.summary,
    details: entry.details ?? {},
    actor_id: entry.actor_id ?? null,
  });

  if (error) {
    console.error("Error recording job order history:", error.message);
  }
}

export interface JobOrderAttachmentInput {
  name: string;
  url: string;
  content_type: string;
  size: number;
}

const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024; // 50 MB per file

export async function createJobOrder(data: {
  title: string;
  description?: string;
  category_id?: string | null;
  property_id?: string | null;
  location_area?: string;
  priority: JobOrderPriority;
  assigned_to?: string | null;
  due_date?: string | null;
  attachments?: JobOrderAttachmentInput[];
}) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const title = (data.title ?? "").trim();
  if (!title) return { error: "Job order title is required." };

  const attachments: JobOrderAttachmentInput[] = [];
  if (Array.isArray(data.attachments)) {
    for (const att of data.attachments) {
      if (!att || typeof att.url !== "string" || !att.url.trim()) continue;
      if (typeof att.size === "number" && att.size > MAX_ATTACHMENT_BYTES) {
        return {
          error: `Attachment "${att.name || "file"}" exceeds the 50 MB size limit.`,
        };
      }
      attachments.push({
        name: String(att.name || "Attachment").slice(0, 200),
        url: att.url.trim(),
        content_type: String(att.content_type || "application/octet-stream"),
        size: typeof att.size === "number" && Number.isFinite(att.size) ? att.size : 0,
      });
    }
  }

  const priority: JobOrderPriority = VALID_PRIORITIES.includes(data.priority)
    ? data.priority
    : "Medium";

  const category_id = data.category_id?.trim() || null;
  const property_id = data.property_id?.trim() || null;
  const assigned_to = data.assigned_to?.trim() || null;
  const status: JobOrderStatus = assigned_to ? "Assigned" : "Submitted";

  const supabaseAdmin = createAdminClient();
  let created: { id: string; reference_number: string; status: string } | null =
    null;
  let lastError: string | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const reference_number = generateReferenceNumber();
    const { data: inserted, error } = await supabaseAdmin
      .from("job_orders")
      .insert({
        reference_number,
        title,
        description: data.description?.trim() || null,
        category_id,
        property_id,
        location_area: data.location_area?.trim() || null,
        priority,
        status,
        requested_by: actorId,
        assigned_to,
        due_date: data.due_date?.trim() || null,
        attachment_urls: attachments,
      })
      .select("id, reference_number, status")
      .single();

    if (!error && inserted) {
      created = inserted;
      break;
    }
    if (error?.code === "23505") {
      lastError = error.message;
      continue;
    }
    return { error: error?.message || "Failed to create job order." };
  }

  if (!created) {
    return { error: lastError || "Could not generate unique reference number." };
  }

  const [categoryName, assigneeName] = await Promise.all([
    category_id ? getCategoryName(supabaseAdmin, category_id) : Promise.resolve(null),
    assigned_to ? getProfileName(supabaseAdmin, assigned_to) : Promise.resolve(null),
  ]);

  const parts = [`Job order ${created.reference_number} submitted (${priority} priority)`];
  if (categoryName) parts.push(`under ${categoryName}`);
  if (assigneeName) parts.push(`and assigned to ${assigneeName}`);
  if (attachments.length > 0) {
    parts.push(
      `with ${attachments.length} attachment${attachments.length === 1 ? "" : "s"}`
    );
  }

  await recordJobOrderHistory(supabaseAdmin, {
    job_order_id: created.id,
    event_type: "created",
    summary: parts.join(" "),
    details: {
      reference_number: created.reference_number,
      priority,
      status: created.status,
      category_id,
      property_id,
      assigned_to,
      attachments,
    },
    actor_id: actorId,
  });

  revalidatePath("/admin/job-orders");
  revalidatePath("/job-orders");
  revalidatePath("/property-manager", "layout");
  return { success: true, id: created.id, reference_number: created.reference_number };
}

export async function updateJobOrder(
  id: string,
  data: {
    title: string;
    description?: string;
    category_id?: string | null;
    property_id?: string | null;
    location_area?: string;
    priority: JobOrderPriority;
    assigned_to?: string | null;
    due_date?: string | null;
    resolution_notes?: string;
  }
) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const title = (data.title ?? "").trim();
  if (!title) return { error: "Job order title is required." };

  const priority: JobOrderPriority = VALID_PRIORITIES.includes(data.priority)
    ? data.priority
    : "Medium";

  const supabaseAdmin = createAdminClient();
  const { data: current, error: lookupError } = await supabaseAdmin
    .from("job_orders")
    .select("*")
    .eq("id", id)
    .single();

  if (lookupError || !current) {
    return { error: "Job order not found." };
  }

  const nextCategoryId = data.category_id?.trim() || null;
  const nextPropertyId = data.property_id?.trim() || null;
  const nextAssignedTo = data.assigned_to?.trim() || null;
  const nextDescription = data.description?.trim() || null;
  const nextLocation = data.location_area?.trim() || null;
  const nextDueDate = data.due_date?.trim() || null;
  const nextResolutionNotes = data.resolution_notes?.trim() || null;

  let nextStatus = current.status;
  if (nextStatus === "Submitted" && nextAssignedTo) {
    nextStatus = "Assigned";
  }

  const { error } = await supabaseAdmin
    .from("job_orders")
    .update({
      title,
      description: nextDescription,
      category_id: nextCategoryId,
      property_id: nextPropertyId,
      location_area: nextLocation,
      priority,
      assigned_to: nextAssignedTo,
      due_date: nextDueDate,
      resolution_notes: nextResolutionNotes,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  const changedLabels: string[] = [];
  const changes: Record<string, { from: unknown; to: unknown }> = {};

  if ((current.title || "") !== title) {
    changedLabels.push("title");
    changes.title = { from: current.title || "", to: title };
  }
  if ((current.description || null) !== nextDescription) {
    changedLabels.push("description");
    changes.description = { from: current.description || null, to: nextDescription };
  }
  if ((current.category_id || null) !== nextCategoryId) {
    const [fromCat, toCat] = await Promise.all([
      getCategoryName(supabaseAdmin, current.category_id),
      getCategoryName(supabaseAdmin, nextCategoryId),
    ]);
    changedLabels.push("category");
    changes.category = { from: fromCat, to: toCat };
  }
  if ((current.property_id || null) !== nextPropertyId) {
    const [fromProp, toProp] = await Promise.all([
      getPropertyName(supabaseAdmin, current.property_id),
      getPropertyName(supabaseAdmin, nextPropertyId),
    ]);
    changedLabels.push("property");
    changes.property = { from: fromProp, to: toProp };
  }
  if ((current.location_area || null) !== nextLocation) {
    changedLabels.push("location");
    changes.location = { from: current.location_area || null, to: nextLocation };
  }
  if ((current.priority || "") !== priority) {
    changedLabels.push("priority");
    changes.priority = { from: current.priority || "", to: priority };
  }
  const prevDue = current.due_date ? String(current.due_date).split("T")[0] : null;
  if (prevDue !== nextDueDate) {
    changedLabels.push("due date");
    changes.due_date = { from: prevDue, to: nextDueDate };
  }
  if ((current.assigned_to || null) !== nextAssignedTo) {
    const [fromUser, toUser] = await Promise.all([
      getProfileName(supabaseAdmin, current.assigned_to),
      getProfileName(supabaseAdmin, nextAssignedTo),
    ]);
    changedLabels.push("assignee");
    changes.assignee = { from: fromUser, to: toUser };
  }
  if ((current.resolution_notes || null) !== nextResolutionNotes) {
    changedLabels.push("resolution notes");
    changes.resolution_notes = {
      from: current.resolution_notes || null,
      to: nextResolutionNotes,
    };
  }
  if (current.status !== nextStatus) {
    changedLabels.push("status");
    changes.status = { from: current.status, to: nextStatus };
  }

  if (changedLabels.length > 0) {
    await recordJobOrderHistory(supabaseAdmin, {
      job_order_id: id,
      event_type:
        changedLabels.length === 1 && changedLabels[0] === "assignee"
          ? "assigned"
          : "updated",
      summary: `Updated ${changedLabels.join(", ")}`,
      details: { changes },
      actor_id: actorId,
    });
  }

  revalidatePath("/admin/job-orders");
  revalidatePath("/job-orders");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function updateJobOrderStatus(
  id: string,
  status: string,
  notes?: string
) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  if (!VALID_STATUSES.includes(status as JobOrderStatus)) {
    return { error: "Invalid job order status." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: current, error: lookupError } = await supabaseAdmin
    .from("job_orders")
    .select("status")
    .eq("id", id)
    .single();

  if (lookupError || !current) {
    return { error: "Job order not found." };
  }

  const prevStatus = current.status;
  const trimmedNotes = notes?.trim() || null;

  const updatePayload: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (status === "Completed") {
    updatePayload.completed_at = new Date().toISOString();
  }
  if (trimmedNotes) {
    updatePayload.resolution_notes = trimmedNotes;
  }

  const { error } = await supabaseAdmin
    .from("job_orders")
    .update(updatePayload)
    .eq("id", id);

  if (error) return { error: error.message };

  const eventType: JobOrderHistoryEventType =
    status === "Completed"
      ? "completed"
      : status === "Closed"
      ? "closed"
      : status === "Rejected"
      ? "rejected"
      : "status_changed";

  const summary =
    eventType === "completed"
      ? "Job order marked as Completed"
      : eventType === "closed"
      ? "Job order closed"
      : eventType === "rejected"
      ? "Job order rejected"
      : `Status changed from ${prevStatus} to ${status}`;

  await recordJobOrderHistory(supabaseAdmin, {
    job_order_id: id,
    event_type: eventType,
    summary,
    details: {
      from_status: prevStatus,
      to_status: status,
      remarks: trimmedNotes,
    },
    actor_id: actorId,
  });

  revalidatePath("/admin/job-orders");
  revalidatePath("/job-orders");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function deleteJobOrder(id: string) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("job_orders")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/job-orders");
  revalidatePath("/job-orders");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function addJobOrderHistoryNote(
  jobOrderId: string,
  note: string
) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const trimmed = (note ?? "").trim();
  if (!trimmed) {
    return { error: "Note cannot be empty." };
  }

  const supabaseAdmin = createAdminClient();

  const [{ data: jobOrder }, { data: profile }] = await Promise.all([
    supabaseAdmin
      .from("job_orders")
      .select("id, requested_by")
      .eq("id", jobOrderId)
      .single(),
    supabaseAdmin
      .from("profiles")
      .select("access_level")
      .eq("id", actorId)
      .single(),
  ]);

  if (!jobOrder) {
    return { error: "Job order not found." };
  }

  const isOwner = jobOrder.requested_by === actorId;
  const isAdminUser = (profile?.access_level ?? "dashboard") !== "dashboard";
  if (!isOwner && !isAdminUser) {
    return { error: "Forbidden: You can only comment on your own job orders." };
  }

  const { error } = await supabaseAdmin.from("job_order_history").insert({
    job_order_id: jobOrderId,
    event_type: "comment",
    summary: trimmed,
    details: { remarks: trimmed },
    actor_id: actorId,
  });

  if (error) return { error: error.message };

  revalidatePath("/admin/job-orders");
  revalidatePath("/job-orders");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}
