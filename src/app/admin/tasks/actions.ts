"use server";

import { createAdminClient, createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

type TaskHistoryEventType =
  | "created"
  | "updated"
  | "status_changed"
  | "endorsed"
  | "taken"
  | "completed"
  | "closed"
  | "comment";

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

async function recordTaskHistory(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  entry: {
    task_id: string;
    event_type: TaskHistoryEventType;
    summary: string;
    details?: Record<string, unknown>;
    actor_id?: string | null;
  }
) {
  const { error } = await supabaseAdmin.from("task_history").insert({
    task_id: entry.task_id,
    event_type: entry.event_type,
    summary: entry.summary,
    details: entry.details ?? {},
    actor_id: entry.actor_id ?? null,
  });

  if (error) {
    console.error("Error recording task history:", error.message);
  }
}

export interface TaskAttachmentInput {
  name: string;
  url: string;
  content_type: string;
  size: number;
}

const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024; // 50 MB per file

export async function createCorrectiveAction(formData: FormData) {
  const actorId = await getCurrentUserId();
  const supabase = createAdminClient();

  const finding_description = formData.get("finding_description") as string;
  const severity = formData.get("severity") as string;
  const action_required = formData.get("action_required") as string;
  const due_date = formData.get("due_date") as string;
  const property_id_raw = formData.get("property_id") as string;
  const property_id =
    property_id_raw && property_id_raw !== "none" ? property_id_raw : null;
  const assigned_user_id_raw = formData.get("assigned_user_id") as string;
  const assigned_user_id =
    assigned_user_id_raw && assigned_user_id_raw !== "unassigned"
      ? assigned_user_id_raw
      : null;
  const status = formData.get("status") as string;
  const attachmentsRaw = formData.get("attachments_json");

  if (!finding_description || !severity) {
    return { error: "Task title and severity are required." };
  }

  const attachments: TaskAttachmentInput[] = [];
  if (typeof attachmentsRaw === "string" && attachmentsRaw.trim() !== "") {
    try {
      const parsed = JSON.parse(attachmentsRaw);
      if (Array.isArray(parsed)) {
        for (const att of parsed) {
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
            size:
              typeof att.size === "number" && Number.isFinite(att.size)
                ? att.size
                : 0,
          });
        }
      }
    } catch {
      return { error: "Invalid attachment metadata." };
    }
  }

  const resolvedStatus = status
    ? status
    : assigned_user_id
    ? "Assigned"
    : "Unassigned";

  if (resolvedStatus === "Completed" && attachments.length === 0) {
    return {
      error:
        "At least one attachment or photo is required when status is set to Completed.",
    };
  }

  const imageUrls = attachments
    .filter((att) => att.content_type.startsWith("image/"))
    .map((att) => att.url);

  const insertPayload: Record<string, unknown> = {
    finding_description,
    severity,
    action_required: action_required || null,
    due_date: due_date || null,
    property_id,
    assigned_user_id,
    created_by: actorId,
    status: resolvedStatus,
    attachment_urls: attachments,
  };

  if (resolvedStatus === "Completed") {
    insertPayload.completed_at = new Date().toISOString();
    if (imageUrls.length > 0) {
      insertPayload.completion_photo_url = imageUrls[0];
      insertPayload.completion_photo_urls = imageUrls;
    }
  }

  const { data: created, error } = await supabase
    .from("corrective_actions")
    .insert(insertPayload)
    .select("id, status, severity, assigned_user_id")
    .single();

  if (error) {
    console.error("Error creating task:", error.message, error.details, error.hint);
    return { error: error.message };
  }

  if (created?.id) {
    const assigneeName = assigned_user_id
      ? await getProfileName(supabase, assigned_user_id)
      : null;
    const attachmentSuffix =
      attachments.length > 0
        ? ` (${attachments.length} attachment${attachments.length === 1 ? "" : "s"})`
        : "";
    await recordTaskHistory(supabase, {
      task_id: created.id,
      event_type: resolvedStatus === "Completed" ? "completed" : "created",
      summary: assigneeName
        ? `Task created (${severity}) and assigned to ${assigneeName}${attachmentSuffix}`
        : `Task created (${severity})${attachmentSuffix}`,
      details: {
        severity,
        status: created.status,
        assigned_user_id,
        due_date: due_date || null,
        property_id,
        attachments,
        ...(imageUrls.length > 0
          ? { photo_url: imageUrls[0], photo_urls: imageUrls }
          : {}),
      },
      actor_id: actorId,
    });
  }

  revalidatePath("/admin/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function updateCorrectiveAction(taskId: string, formData: FormData) {
  const actorId = await getCurrentUserId();
  const supabase = createAdminClient();

  const finding_description = formData.get("finding_description") as string;
  const severity = formData.get("severity") as string;
  const action_required = formData.get("action_required") as string;
  const due_date = formData.get("due_date") as string;
  const property_id_raw = formData.get("property_id") as string;
  const property_id =
    property_id_raw && property_id_raw !== "none" ? property_id_raw : null;
  const assigned_user_id_raw = formData.get("assigned_user_id") as string;
  const assigned_user_id =
    assigned_user_id_raw && assigned_user_id_raw !== "unassigned"
      ? assigned_user_id_raw
      : null;

  if (!finding_description || !severity) {
    return { error: "Task title and severity are required." };
  }

  // Fetch current task to check status transitions and diff changed fields
  const { data: currentTask } = await supabase
    .from("corrective_actions")
    .select(
      "finding_description, severity, action_required, due_date, property_id, assigned_user_id, status"
    )
    .eq("id", taskId)
    .single();

  let status = currentTask?.status || "Unassigned";
  if (status === "Unassigned" && assigned_user_id) status = "Assigned";
  if ((status === "Assigned" || status === "In Progress") && !assigned_user_id) {
    status = "Unassigned";
  }

  const nextActionRequired = action_required || null;
  const nextDueDate = due_date || null;

  const { error } = await supabase
    .from("corrective_actions")
    .update({
      finding_description,
      severity,
      action_required: nextActionRequired,
      due_date: nextDueDate,
      property_id,
      assigned_user_id,
      status,
    })
    .eq("id", taskId);

  if (error) {
    console.error("Error updating task:", error.message);
    return { error: error.message };
  }

  if (currentTask) {
    const changedLabels: string[] = [];
    const changes: Record<string, { from: unknown; to: unknown }> = {};

    if ((currentTask.finding_description || "") !== finding_description) {
      changedLabels.push("title");
      changes.title = {
        from: currentTask.finding_description || "",
        to: finding_description,
      };
    }
    if ((currentTask.action_required || null) !== nextActionRequired) {
      changedLabels.push("instructions");
      changes.instructions = {
        from: currentTask.action_required || null,
        to: nextActionRequired,
      };
    }
    if ((currentTask.severity || "") !== severity) {
      changedLabels.push("severity");
      changes.severity = { from: currentTask.severity || "", to: severity };
    }
    const prevDueDate = currentTask.due_date
      ? String(currentTask.due_date).split("T")[0]
      : null;
    if (prevDueDate !== nextDueDate) {
      changedLabels.push("due date");
      changes.due_date = { from: prevDueDate, to: nextDueDate };
    }
    if ((currentTask.property_id || null) !== property_id) {
      const [fromProp, toProp] = await Promise.all([
        getPropertyName(supabase, currentTask.property_id),
        getPropertyName(supabase, property_id),
      ]);
      changedLabels.push("property");
      changes.property = { from: fromProp, to: toProp };
    }
    if ((currentTask.assigned_user_id || null) !== assigned_user_id) {
      const [fromUser, toUser] = await Promise.all([
        getProfileName(supabase, currentTask.assigned_user_id),
        getProfileName(supabase, assigned_user_id),
      ]);
      changedLabels.push("assignee");
      changes.assignee = { from: fromUser, to: toUser };
    }
    if ((currentTask.status || "") !== status) {
      changedLabels.push("status");
      changes.status = { from: currentTask.status || "", to: status };
    }

    if (changedLabels.length > 0) {
      await recordTaskHistory(supabase, {
        task_id: taskId,
        event_type: "updated",
        summary: `Updated ${changedLabels.join(", ")}`,
        details: { changes },
        actor_id: actorId,
      });
    }
  }

  revalidatePath("/admin/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/history");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function updateActionStatus(
  actionId: string,
  newStatus: string,
  remarks?: string,
  photoUrl?: string
) {
  const actorId = await getCurrentUserId();
  const supabase = createAdminClient();

  const { data: currentTask } = await supabase
    .from("corrective_actions")
    .select("status")
    .eq("id", actionId)
    .single();
  const prevStatus = currentTask?.status || "Unassigned";

  const updateData: Record<string, unknown> = { status: newStatus };
  if (newStatus === "Resolved" || newStatus === "Completed") {
    updateData.completed_at = new Date().toISOString();
  }
  if (remarks) updateData.completion_remarks = remarks;
  if (photoUrl) updateData.completion_photo_url = photoUrl;

  const { error } = await supabase
    .from("corrective_actions")
    .update(updateData)
    .eq("id", actionId);

  if (error) {
    console.error("Error updating task status:", error.message);
    return { error: error.message };
  }

  const eventType: TaskHistoryEventType =
    newStatus === "Completed" || newStatus === "Resolved"
      ? "completed"
      : newStatus === "Closed"
      ? "closed"
      : "status_changed";

  const summary =
    eventType === "completed"
      ? `Task marked as ${newStatus}`
      : eventType === "closed"
      ? "Task closed"
      : `Status changed from ${prevStatus} to ${newStatus}`;

  await recordTaskHistory(supabase, {
    task_id: actionId,
    event_type: eventType,
    summary,
    details: {
      from_status: prevStatus,
      to_status: newStatus,
      remarks: remarks || null,
      photo_url: photoUrl || null,
    },
    actor_id: actorId,
  });

  revalidatePath("/admin/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/history");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function endorseAction(actionId: string, newAssigneeId: string) {
  const actorId = await getCurrentUserId();
  const supabase = createAdminClient();

  const { data: currentTask } = await supabase
    .from("corrective_actions")
    .select("assigned_user_id, status")
    .eq("id", actionId)
    .single();

  const { error } = await supabase
    .from("corrective_actions")
    .update({
      assigned_user_id: newAssigneeId,
      status: "Assigned",
    })
    .eq("id", actionId);

  if (error) {
    return { error: error.message };
  }

  const [fromName, toName] = await Promise.all([
    currentTask?.assigned_user_id
      ? getProfileName(supabase, currentTask.assigned_user_id)
      : Promise.resolve(null),
    getProfileName(supabase, newAssigneeId),
  ]);

  await recordTaskHistory(supabase, {
    task_id: actionId,
    event_type: "endorsed",
    summary: fromName
      ? `Endorsed from ${fromName} to ${toName}`
      : `Endorsed to ${toName}`,
    details: {
      from_assignee_id: currentTask?.assigned_user_id || null,
      to_assignee_id: newAssigneeId,
      from_status: currentTask?.status || null,
      to_status: "Assigned",
    },
    actor_id: actorId,
  });

  revalidatePath("/admin/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function deleteTask(actionId: string) {
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("corrective_actions")
    .delete()
    .eq("id", actionId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/admin/tasks");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function takeTaskAction(taskId: string) {
  const authSupabase = await createClient();
  const {
    data: { user },
  } = await authSupabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("corrective_actions")
    .update({
      assigned_user_id: user.id,
      status: "Assigned",
    })
    .eq("id", taskId)
    .eq("status", "Unassigned");

  if (error) {
    return { error: error.message };
  }

  const actorName = await getProfileName(supabase, user.id);
  await recordTaskHistory(supabase, {
    task_id: taskId,
    event_type: "taken",
    summary: `Task claimed by ${actorName}`,
    details: {
      from_status: "Unassigned",
      to_status: "Assigned",
      assigned_user_id: user.id,
    },
    actor_id: user.id,
  });

  revalidatePath("/admin/tasks");
  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/tasks/${taskId}`);
  return { success: true };
}

export async function addTaskHistoryNote(taskId: string, note: string) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const trimmed = (note ?? "").trim();
  if (!trimmed) {
    return { error: "Note cannot be empty." };
  }

  const supabase = createAdminClient();
  const { error } = await supabase.from("task_history").insert({
    task_id: taskId,
    event_type: "comment",
    summary: trimmed,
    details: { remarks: trimmed },
    actor_id: actorId,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/admin/tasks");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

const TASK_PHOTOS_BUCKET = "task-photos";
const MAX_TASK_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB
const MIN_REQUIRED_PHOTOS = 3;
const MAX_ALLOWED_PHOTOS = 6;

export async function completeTaskWithPhotos(formData: FormData) {
  const actorId = await getCurrentUserId();
  if (!actorId) return { error: "Unauthorized" };

  const taskId = String(formData.get("task_id") ?? "").trim();
  const remarks = String(formData.get("remarks") ?? "").trim();
  const requireRemarks = formData.get("require_remarks") === "true";

  if (!taskId) {
    return { error: "Task ID is required." };
  }
  if (requireRemarks && !remarks) {
    return { error: "Please provide a completion explanation." };
  }

  const photoFiles = formData
    .getAll("photos")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (
    photoFiles.length < MIN_REQUIRED_PHOTOS ||
    photoFiles.length > MAX_ALLOWED_PHOTOS
  ) {
    return {
      error: `Please upload between ${MIN_REQUIRED_PHOTOS} and ${MAX_ALLOWED_PHOTOS} photos to complete a task.`,
    };
  }

  for (let i = 0; i < photoFiles.length; i++) {
    const file = photoFiles[i];
    if (file.size > MAX_TASK_PHOTO_BYTES) {
      return {
        error: `Photo #${i + 1} (${file.name}) exceeds the 4 MB size limit.`,
      };
    }
    const contentType = file.type || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return {
        error: `File #${i + 1} (${file.name}) must be a valid image.`,
      };
    }
  }

  const supabase = createAdminClient();
  const { data: currentTask, error: taskError } = await supabase
    .from("corrective_actions")
    .select("id, status")
    .eq("id", taskId)
    .single();

  if (taskError || !currentTask) {
    return { error: "Task not found." };
  }

  const prevStatus = currentTask.status || "Assigned";
  const publicUrls: string[] = [];

  for (let i = 0; i < photoFiles.length; i++) {
    const file = photoFiles[i];
    const contentType = file.type || "image/jpeg";
    const extFromName = file.name.split(".").pop()?.toLowerCase();
    const ext =
      extFromName && ["jpg", "jpeg", "png", "webp", "heic"].includes(extFromName)
        ? extFromName
        : contentType.split("/")[1] || "jpg";

    const filePath = `${taskId}/${Date.now()}-${i}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from(TASK_PHOTOS_BUCKET)
      .upload(filePath, buffer, {
        contentType,
        upsert: false,
      });

    if (uploadError) {
      return { error: `Failed to upload photo #${i + 1}: ${uploadError.message}` };
    }

    const { data: publicData } = supabase.storage
      .from(TASK_PHOTOS_BUCKET)
      .getPublicUrl(filePath);
    publicUrls.push(publicData.publicUrl);
  }

  const updateData: Record<string, unknown> = {
    status: "Completed",
    completed_at: new Date().toISOString(),
    completion_remarks: remarks || null,
    completion_photo_url: publicUrls[0] || null,
    completion_photo_urls: publicUrls,
  };

  const { error: updateError } = await supabase
    .from("corrective_actions")
    .update(updateData)
    .eq("id", taskId);

  if (updateError) {
    return { error: updateError.message };
  }

  await recordTaskHistory(supabase, {
    task_id: taskId,
    event_type: "completed",
    summary: `Task marked as Completed (${publicUrls.length} photos uploaded)`,
    details: {
      from_status: prevStatus,
      to_status: "Completed",
      remarks: remarks || null,
      photo_url: publicUrls[0] || null,
      photo_urls: publicUrls,
    },
    actor_id: actorId,
  });

  revalidatePath("/admin/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/history");
  revalidatePath(`/dashboard/tasks/${taskId}`);
  revalidatePath("/property-manager", "layout");
  return { success: true, photoUrls: publicUrls };
}
