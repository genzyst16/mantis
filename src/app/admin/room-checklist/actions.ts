"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const BUCKET_NAME = "room-checklists";
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB

const VALID_OVERALL_STATUSES = [
  "Passed",
  "Needs Attention",
  "Out of Order",
  "Not Used",
] as const;

type RoomChecklistHistoryEventType =
  | "checked"
  | "marked_not_used"
  | "finding_cleared"
  | "updated"
  | "comment";

async function canAccessProperty(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  userId: string,
  propertyId: string
): Promise<boolean> {
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("is_super_admin, access_level")
    .eq("id", userId)
    .single();

  if (
    profile?.is_super_admin ||
    profile?.access_level === "admin" ||
    profile?.access_level === "both"
  ) {
    return true;
  }

  const { data: link } = await supabaseAdmin
    .from("personnel_properties")
    .select("id")
    .eq("user_id", userId)
    .eq("property_id", propertyId)
    .maybeSingle();

  return Boolean(link);
}

async function findUnresolvedPriorFinding(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  roomId: string,
  checkDate: string
): Promise<{ id: string; check_date: string } | null> {
  const { data } = await supabaseAdmin
    .from("room_daily_checklists")
    .select("id, check_date")
    .eq("room_id", roomId)
    .lt("check_date", checkDate)
    .eq("overall_status", "Needs Attention")
    .is("resolved_at", null)
    .order("check_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data || null;
}

async function recordRoomChecklistHistory(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  entry: {
    room_id: string;
    property_id: string;
    check_date: string;
    event_type: RoomChecklistHistoryEventType;
    summary: string;
    details?: Record<string, unknown>;
    actor_id?: string | null;
  }
) {
  const { error } = await supabaseAdmin.from("room_checklist_history").insert({
    room_id: entry.room_id,
    property_id: entry.property_id,
    check_date: entry.check_date,
    event_type: entry.event_type,
    summary: entry.summary,
    details: entry.details ?? {},
    actor_id: entry.actor_id ?? null,
  });

  if (error) {
    console.error("Error recording room checklist history:", error.message);
  }
}

function extractIssues(items: unknown[]): Record<string, unknown>[] {
  return items.filter(
    (item): item is Record<string, unknown> =>
      !!item && typeof item === "object" && (item as { status?: string }).status === "Issue"
  );
}

export async function saveRoomDailyChecklist(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const roomId = String(formData.get("room_id") ?? "").trim();
  const checkDate = String(formData.get("check_date") ?? "").trim();
  const wasUsed = formData.get("was_used") === "true";
  const rawStatus = String(formData.get("overall_status") ?? "Passed").trim();
  const overallStatus = wasUsed ? rawStatus : "Not Used";
  const rawItems = String(formData.get("checklist_items_json") ?? "[]");
  const remarks = String(formData.get("remarks") ?? "").trim();
  const removePhoto = formData.get("remove_photo") === "true";
  const photoEntry = formData.get("photo");

  if (!roomId || !checkDate) {
    return { error: "Room and check date are required." };
  }
  if (!(VALID_OVERALL_STATUSES as readonly string[]).includes(overallStatus)) {
    return { error: "Invalid overall status." };
  }

  let parsedItems: unknown[] = [];
  try {
    const candidate = JSON.parse(rawItems);
    parsedItems = Array.isArray(candidate) ? candidate : [];
  } catch {
    return { error: "Invalid checklist items data." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: room, error: roomError } = await supabaseAdmin
    .from("property_rooms")
    .select("id, property_id")
    .eq("id", roomId)
    .single();

  if (roomError || !room) {
    return { error: "Room not found." };
  }

  const allowed = await canAccessProperty(supabaseAdmin, user.id, room.property_id);
  if (!allowed) {
    return { error: "You are not assigned to this property." };
  }

  const unresolvedPrior = await findUnresolvedPriorFinding(
    supabaseAdmin,
    room.id,
    checkDate
  );
  if (unresolvedPrior) {
    return {
      error: `This room has an unresolved "Needs Attention" finding from ${unresolvedPrior.check_date}. Please clear the previous finding first.`,
    };
  }

  // Check existing row to preserve photo and determine event type
  const { data: existing } = await supabaseAdmin
    .from("room_daily_checklists")
    .select("id, photo_url")
    .eq("room_id", roomId)
    .eq("check_date", checkDate)
    .maybeSingle();

  let photoUrl: string | null = existing?.photo_url || null;
  if (removePhoto) {
    photoUrl = null;
  }

  if (photoEntry instanceof File && photoEntry.size > 0) {
    if (photoEntry.size > MAX_PHOTO_BYTES) {
      return { error: "Image must be 4 MB or smaller." };
    }
    const contentType = photoEntry.type || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return { error: "Uploaded file must be an image." };
    }

    const extFromName = photoEntry.name.split(".").pop()?.toLowerCase();
    const ext =
      extFromName && ["jpg", "jpeg", "png", "webp", "heic"].includes(extFromName)
        ? extFromName
        : contentType.split("/")[1] || "jpg";

    const filePath = `${room.property_id}/${room.id}/${checkDate}-${Date.now()}.${ext}`;
    const buffer = Buffer.from(await photoEntry.arrayBuffer());

    const { error: uploadError } = await supabaseAdmin.storage
      .from(BUCKET_NAME)
      .upload(filePath, buffer, {
        contentType,
        upsert: false,
      });

    if (uploadError) {
      return { error: `Failed to upload photo: ${uploadError.message}` };
    }

    const { data: publicData } = supabaseAdmin.storage
      .from(BUCKET_NAME)
      .getPublicUrl(filePath);
    photoUrl = publicData.publicUrl;
  }

  const now = new Date().toISOString();
  const finalItems = wasUsed ? parsedItems : [];
  const { error: upsertError } = await supabaseAdmin
    .from("room_daily_checklists")
    .upsert(
      {
        room_id: room.id,
        property_id: room.property_id,
        check_date: checkDate,
        was_used: wasUsed,
        overall_status: overallStatus,
        checklist_items_json: finalItems,
        remarks: remarks || null,
        photo_url: photoUrl,
        checked_by: user.id,
        checked_at: now,
        updated_at: now,
      },
      { onConflict: "room_id,check_date" }
    );

  if (upsertError) {
    return { error: upsertError.message };
  }

  const issues = extractIssues(finalItems);
  const eventType: RoomChecklistHistoryEventType = !wasUsed
    ? "marked_not_used"
    : existing
    ? "updated"
    : "checked";
  const summary = !wasUsed
    ? "Room marked as Not Used"
    : existing
    ? `Room checklist updated (${overallStatus}${
        issues.length > 0 ? `, ${issues.length} issue(s)` : ""
      })`
    : `Room checked (${overallStatus}${
        issues.length > 0 ? `, ${issues.length} issue(s)` : ""
      })`;

  await recordRoomChecklistHistory(supabaseAdmin, {
    room_id: room.id,
    property_id: room.property_id,
    check_date: checkDate,
    event_type: eventType,
    summary,
    details: {
      was_used: wasUsed,
      overall_status: overallStatus,
      issues,
      remarks: remarks || null,
      photo_url: photoUrl,
    },
    actor_id: user.id,
  });

  revalidatePath("/admin/room-checklist");
  revalidatePath("/dashboard/room-checklist");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function markRoomNotUsed(roomId: string, checkDate: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  if (!roomId || !checkDate) {
    return { error: "Room and check date are required." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: room, error: roomError } = await supabaseAdmin
    .from("property_rooms")
    .select("id, property_id")
    .eq("id", roomId)
    .single();

  if (roomError || !room) {
    return { error: "Room not found." };
  }

  const allowed = await canAccessProperty(supabaseAdmin, user.id, room.property_id);
  if (!allowed) {
    return { error: "You are not assigned to this property." };
  }

  const unresolvedPrior = await findUnresolvedPriorFinding(
    supabaseAdmin,
    room.id,
    checkDate
  );
  if (unresolvedPrior) {
    return {
      error: `This room has an unresolved "Needs Attention" finding from ${unresolvedPrior.check_date}. Please clear the previous finding first.`,
    };
  }

  const now = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from("room_daily_checklists")
    .upsert(
      {
        room_id: room.id,
        property_id: room.property_id,
        check_date: checkDate,
        was_used: false,
        overall_status: "Not Used",
        checklist_items_json: [],
        checked_by: user.id,
        checked_at: now,
        updated_at: now,
      },
      { onConflict: "room_id,check_date" }
    );

  if (error) return { error: error.message };

  await recordRoomChecklistHistory(supabaseAdmin, {
    room_id: room.id,
    property_id: room.property_id,
    check_date: checkDate,
    event_type: "marked_not_used",
    summary: "Room marked as Not Used",
    details: {
      was_used: false,
      overall_status: "Not Used",
      issues: [],
    },
    actor_id: user.id,
  });

  revalidatePath("/admin/room-checklist");
  revalidatePath("/dashboard/room-checklist");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function clearRoomPriorFinding(
  checklistId: string,
  resolutionNotes: string
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const trimmedNotes = (resolutionNotes ?? "").trim();
  if (!trimmedNotes) {
    return { error: "Please describe how the previous finding was resolved." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: row, error: fetchError } = await supabaseAdmin
    .from("room_daily_checklists")
    .select(
      "id, room_id, property_id, check_date, overall_status, remarks, checklist_items_json, resolved_at"
    )
    .eq("id", checklistId)
    .single();

  if (fetchError || !row) {
    return { error: "Checklist record not found." };
  }

  const allowed = await canAccessProperty(supabaseAdmin, user.id, row.property_id);
  if (!allowed) {
    return { error: "You are not assigned to this property." };
  }

  if (row.resolved_at) {
    return { error: "This finding has already been cleared." };
  }

  const now = new Date().toISOString();
  const { error: updateError } = await supabaseAdmin
    .from("room_daily_checklists")
    .update({
      resolved_at: now,
      resolved_by: user.id,
      resolution_notes: trimmedNotes,
      updated_at: now,
    })
    .eq("id", checklistId);

  if (updateError) {
    return { error: updateError.message };
  }

  const originalIssues = extractIssues(
    Array.isArray(row.checklist_items_json) ? row.checklist_items_json : []
  );

  await recordRoomChecklistHistory(supabaseAdmin, {
    room_id: row.room_id,
    property_id: row.property_id,
    check_date: row.check_date,
    event_type: "finding_cleared",
    summary: `Cleared "Needs Attention" finding from ${row.check_date}`,
    details: {
      checklist_id: row.id,
      resolution_notes: trimmedNotes,
      original_remarks: row.remarks || null,
      original_issues: originalIssues,
    },
    actor_id: user.id,
  });

  revalidatePath("/admin/room-checklist");
  revalidatePath("/dashboard/room-checklist");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}

export async function deleteRoomChecklist(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("room_daily_checklists")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/admin/room-checklist");
  revalidatePath("/dashboard/room-checklist");
  revalidatePath("/property-manager", "layout");
  return { success: true };
}
