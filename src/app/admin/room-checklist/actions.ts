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

  // Check existing row to preserve photo if not replaced/removed
  const { data: existing } = await supabaseAdmin
    .from("room_daily_checklists")
    .select("photo_url")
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
  const { error: upsertError } = await supabaseAdmin
    .from("room_daily_checklists")
    .upsert(
      {
        room_id: room.id,
        property_id: room.property_id,
        check_date: checkDate,
        was_used: wasUsed,
        overall_status: overallStatus,
        checklist_items_json: wasUsed ? parsedItems : [],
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
