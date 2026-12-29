"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const VALID_ROOM_STATUSES = [
  "Active",
  "Under Maintenance",
  "Out of Order",
  "Inactive",
] as const;

function revalidateRoomPaths() {
  revalidatePath("/admin/properties");
  revalidatePath("/admin/equipment");
  revalidatePath("/admin/room-checklist");
}

export async function createPropertyRoom(data: {
  property_id: string;
  room_number: string;
  room_name?: string;
  floor?: string;
  room_type?: string;
  status?: string;
  notes?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const property_id = (data.property_id ?? "").trim();
  const room_number = (data.room_number ?? "").trim();
  const status = data.status?.trim() || "Active";

  if (!property_id || !room_number) {
    return { error: "Property and room number are required." };
  }
  if (!(VALID_ROOM_STATUSES as readonly string[]).includes(status)) {
    return { error: "Invalid room status." };
  }

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("property_rooms").insert({
    property_id,
    room_number,
    room_name: data.room_name?.trim() || null,
    floor: data.floor?.trim() || null,
    room_type: data.room_type?.trim() || "Guest Room",
    status,
    notes: data.notes?.trim() || null,
    created_by: user.id,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        error: `Room "${room_number}" already exists for this property.`,
      };
    }
    return { error: error.message };
  }

  revalidateRoomPaths();
  return { success: true };
}

export async function bulkCreatePropertyRooms(
  propertyId: string,
  roomNumbers: string[],
  defaults: { floor?: string; room_type?: string }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const cleanedPropertyId = (propertyId ?? "").trim();
  if (!cleanedPropertyId) {
    return { error: "Property is required." };
  }

  const uniqueNumbers = Array.from(
    new Set(roomNumbers.map((n) => n.trim()).filter(Boolean))
  );

  if (uniqueNumbers.length === 0) {
    return { error: "Please provide at least one room number." };
  }
  if (uniqueNumbers.length > 200) {
    return { error: "Maximum 200 rooms can be added at once." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: existingRows, error: checkError } = await supabaseAdmin
    .from("property_rooms")
    .select("room_number")
    .eq("property_id", cleanedPropertyId)
    .in("room_number", uniqueNumbers);

  if (checkError) return { error: checkError.message };

  const existingSet = new Set((existingRows || []).map((r) => r.room_number));
  const toInsert = uniqueNumbers
    .filter((num) => !existingSet.has(num))
    .map((num) => ({
      property_id: cleanedPropertyId,
      room_number: num,
      floor: defaults.floor?.trim() || null,
      room_type: defaults.room_type?.trim() || "Guest Room",
      status: "Active",
      created_by: user.id,
    }));

  if (toInsert.length === 0) {
    return { error: "All specified room numbers already exist for this property." };
  }

  const { error: insertError } = await supabaseAdmin
    .from("property_rooms")
    .insert(toInsert);

  if (insertError) return { error: insertError.message };

  revalidateRoomPaths();
  return {
    success: true,
    insertedCount: toInsert.length,
    skippedCount: uniqueNumbers.length - toInsert.length,
  };
}

export async function updatePropertyRoom(
  id: string,
  data: {
    room_number: string;
    room_name?: string;
    floor?: string;
    room_type?: string;
    status?: string;
    notes?: string;
  }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const room_number = (data.room_number ?? "").trim();
  const status = data.status?.trim() || "Active";

  if (!room_number) {
    return { error: "Room number is required." };
  }
  if (!(VALID_ROOM_STATUSES as readonly string[]).includes(status)) {
    return { error: "Invalid room status." };
  }

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("property_rooms")
    .update({
      room_number,
      room_name: data.room_name?.trim() || null,
      floor: data.floor?.trim() || null,
      room_type: data.room_type?.trim() || "Guest Room",
      status,
      notes: data.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return {
        error: `Room "${room_number}" already exists for this property.`,
      };
    }
    return { error: error.message };
  }

  revalidateRoomPaths();
  return { success: true };
}

export async function deletePropertyRoom(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("property_rooms")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidateRoomPaths();
  return { success: true };
}
