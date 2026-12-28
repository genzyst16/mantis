"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const BUCKET_NAME = "maintenance-photos";
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB

const VALID_RECORD_TYPES = [
  "repair",
  "preventive_maintenance",
  "inspection_service",
  "replacement",
] as const;

const VALID_STATUSES = [
  "Scheduled",
  "In Progress",
  "Completed",
  "Cancelled",
] as const;

function revalidateMaintenancePaths(equipmentId?: string) {
  revalidatePath("/admin/repairs-maintenance");
  revalidatePath("/admin/equipment");
  if (equipmentId) {
    revalidatePath(`/admin/equipment/${equipmentId}`);
  }
}

async function uploadMaintenancePhoto(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  equipmentId: string,
  file: File
): Promise<{ url?: string; error?: string }> {
  if (file.size > MAX_PHOTO_BYTES) {
    return { error: "Image must be 4 MB or smaller." };
  }
  const contentType = file.type || "image/jpeg";
  if (!contentType.startsWith("image/")) {
    return { error: "Uploaded file must be an image." };
  }

  const extFromName = file.name.split(".").pop()?.toLowerCase();
  const ext =
    extFromName && ["jpg", "jpeg", "png", "webp", "heic"].includes(extFromName)
      ? extFromName
      : contentType.split("/")[1] || "jpg";

  const filePath = `${equipmentId}/${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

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

  return { url: publicData.publicUrl };
}

function parseCost(rawCost: string): { value: number | null; error?: string } {
  if (!rawCost) return { value: null };
  const parsed = Number(rawCost);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { value: null, error: "Cost must be a non-negative number." };
  }
  return { value: parsed };
}

export async function createMaintenanceLog(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const equipmentId = String(formData.get("equipment_id") ?? "").trim();
  const recordType = String(formData.get("record_type") ?? "repair").trim();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const partsUsed = String(formData.get("parts_used") ?? "").trim();
  const rawCost = String(formData.get("cost") ?? "").trim();
  const performedByUserId = String(formData.get("performed_by_user_id") ?? "").trim();
  const performedByName = String(formData.get("performed_by_name") ?? "").trim();
  const status = String(formData.get("status") ?? "Completed").trim();
  const serviceDate = String(formData.get("service_date") ?? "").trim();
  const nextDueDate = String(formData.get("next_due_date") ?? "").trim();
  const photoEntry = formData.get("photo");

  if (!equipmentId) {
    return { error: "Please select an equipment item." };
  }
  if (!title) {
    return { error: "Title is required." };
  }
  if (!serviceDate) {
    return { error: "Service date is required." };
  }
  if (!(VALID_RECORD_TYPES as readonly string[]).includes(recordType)) {
    return { error: "Invalid record type." };
  }
  if (!(VALID_STATUSES as readonly string[]).includes(status)) {
    return { error: "Invalid status." };
  }

  const costResult = parseCost(rawCost);
  if (costResult.error) {
    return { error: costResult.error };
  }

  const supabaseAdmin = createAdminClient();
  const { data: equipment, error: eqError } = await supabaseAdmin
    .from("equipment")
    .select("id, property_id")
    .eq("id", equipmentId)
    .single();

  if (eqError || !equipment) {
    return { error: "Selected equipment was not found." };
  }

  let photoUrl: string | null = null;
  if (photoEntry instanceof File && photoEntry.size > 0) {
    const uploadRes = await uploadMaintenancePhoto(supabaseAdmin, equipmentId, photoEntry);
    if (uploadRes.error) return { error: uploadRes.error };
    photoUrl = uploadRes.url ?? null;
  }

  const { error: insertError } = await supabaseAdmin
    .from("equipment_maintenance_logs")
    .insert({
      equipment_id: equipment.id,
      property_id: equipment.property_id,
      record_type: recordType,
      title,
      description: description || null,
      parts_used: partsUsed || null,
      cost: costResult.value,
      performed_by_user_id: performedByUserId || null,
      performed_by_name: performedByName || null,
      status,
      service_date: serviceDate,
      next_due_date: nextDueDate || null,
      photo_url: photoUrl,
      created_by: user.id,
    });

  if (insertError) {
    return { error: insertError.message };
  }

  revalidateMaintenancePaths(equipment.id);
  return { success: true };
}

export async function updateMaintenanceLog(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const id = String(formData.get("id") ?? "").trim();
  const equipmentId = String(formData.get("equipment_id") ?? "").trim();
  const recordType = String(formData.get("record_type") ?? "repair").trim();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const partsUsed = String(formData.get("parts_used") ?? "").trim();
  const rawCost = String(formData.get("cost") ?? "").trim();
  const performedByUserId = String(formData.get("performed_by_user_id") ?? "").trim();
  const performedByName = String(formData.get("performed_by_name") ?? "").trim();
  const status = String(formData.get("status") ?? "Completed").trim();
  const serviceDate = String(formData.get("service_date") ?? "").trim();
  const nextDueDate = String(formData.get("next_due_date") ?? "").trim();
  const removePhoto = formData.get("remove_photo") === "true";
  const photoEntry = formData.get("photo");

  if (!id || !equipmentId) {
    return { error: "Log ID and equipment are required." };
  }
  if (!title) {
    return { error: "Title is required." };
  }
  if (!serviceDate) {
    return { error: "Service date is required." };
  }
  if (!(VALID_RECORD_TYPES as readonly string[]).includes(recordType)) {
    return { error: "Invalid record type." };
  }
  if (!(VALID_STATUSES as readonly string[]).includes(status)) {
    return { error: "Invalid status." };
  }

  const costResult = parseCost(rawCost);
  if (costResult.error) {
    return { error: costResult.error };
  }

  const supabaseAdmin = createAdminClient();
  const [{ data: existing }, { data: equipment, error: eqError }] = await Promise.all([
    supabaseAdmin
      .from("equipment_maintenance_logs")
      .select("id, equipment_id, photo_url")
      .eq("id", id)
      .single(),
    supabaseAdmin
      .from("equipment")
      .select("id, property_id")
      .eq("id", equipmentId)
      .single(),
  ]);

  if (!existing) {
    return { error: "Maintenance log not found." };
  }
  if (eqError || !equipment) {
    return { error: "Selected equipment was not found." };
  }

  let photoUrl: string | null = existing.photo_url;
  if (removePhoto) {
    photoUrl = null;
  }
  if (photoEntry instanceof File && photoEntry.size > 0) {
    const uploadRes = await uploadMaintenancePhoto(supabaseAdmin, equipmentId, photoEntry);
    if (uploadRes.error) return { error: uploadRes.error };
    photoUrl = uploadRes.url ?? null;
  }

  const { error: updateError } = await supabaseAdmin
    .from("equipment_maintenance_logs")
    .update({
      equipment_id: equipment.id,
      property_id: equipment.property_id,
      record_type: recordType,
      title,
      description: description || null,
      parts_used: partsUsed || null,
      cost: costResult.value,
      performed_by_user_id: performedByUserId || null,
      performed_by_name: performedByName || null,
      status,
      service_date: serviceDate,
      next_due_date: nextDueDate || null,
      photo_url: photoUrl,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (updateError) {
    return { error: updateError.message };
  }

  revalidateMaintenancePaths(equipment.id);
  if (existing.equipment_id && existing.equipment_id !== equipment.id) {
    revalidateMaintenancePaths(existing.equipment_id);
  }
  return { success: true };
}

export async function deleteMaintenanceLog(id: string, equipmentId?: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("equipment_maintenance_logs")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidateMaintenancePaths(equipmentId);
  return { success: true };
}
