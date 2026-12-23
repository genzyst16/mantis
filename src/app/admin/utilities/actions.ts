"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const BUCKET_NAME = "utility-readings";
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB

function getDefaultUnit(utilityType: "electricity" | "water"): string {
  return utilityType === "electricity" ? "kWh" : "m³";
}

export async function createUtilityOutlet(data: {
  property_id: string;
  utility_type: "electricity" | "water";
  outlet_name: string;
  meter_number?: string;
  unit?: string;
  reading_frequency: "daily" | "weekly";
  starting_reading: number;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const property_id = (data.property_id ?? "").trim();
  const outlet_name = (data.outlet_name ?? "").trim();
  const utility_type = data.utility_type;
  const reading_frequency = data.reading_frequency;
  const starting_reading = Number(data.starting_reading);

  if (!property_id || !outlet_name) {
    return { error: "Property and outlet name are required." };
  }
  if (utility_type !== "electricity" && utility_type !== "water") {
    return { error: "Utility type must be electricity or water." };
  }
  if (reading_frequency !== "daily" && reading_frequency !== "weekly") {
    return { error: "Reading frequency must be daily or weekly." };
  }
  if (!Number.isFinite(starting_reading) || starting_reading < 0) {
    return { error: "Starting reading must be a non-negative number." };
  }

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("utility_outlets").insert({
    property_id,
    utility_type,
    outlet_name,
    meter_number: data.meter_number?.trim() || null,
    unit: data.unit?.trim() || getDefaultUnit(utility_type),
    reading_frequency,
    starting_reading,
    created_by: user.id,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        error: `An outlet named "${outlet_name}" already exists for this property and utility type.`,
      };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/utilities");
  return { success: true };
}

export async function updateUtilityOutlet(
  id: string,
  data: {
    outlet_name: string;
    meter_number?: string;
    unit?: string;
    reading_frequency: "daily" | "weekly";
    starting_reading: number;
    is_active?: boolean;
  }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const outlet_name = (data.outlet_name ?? "").trim();
  const reading_frequency = data.reading_frequency;
  const starting_reading = Number(data.starting_reading);

  if (!outlet_name) {
    return { error: "Outlet name is required." };
  }
  if (reading_frequency !== "daily" && reading_frequency !== "weekly") {
    return { error: "Reading frequency must be daily or weekly." };
  }
  if (!Number.isFinite(starting_reading) || starting_reading < 0) {
    return { error: "Starting reading must be a non-negative number." };
  }

  const supabaseAdmin = createAdminClient();
  const payload: Record<string, unknown> = {
    outlet_name,
    meter_number: data.meter_number?.trim() || null,
    reading_frequency,
    starting_reading,
    updated_at: new Date().toISOString(),
  };
  if (data.unit?.trim()) {
    payload.unit = data.unit.trim();
  }
  if (typeof data.is_active === "boolean") {
    payload.is_active = data.is_active;
  }

  const { error } = await supabaseAdmin
    .from("utility_outlets")
    .update(payload)
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return {
        error: `An outlet named "${outlet_name}" already exists for this property and utility type.`,
      };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/utilities");
  return { success: true };
}

export async function deleteUtilityOutlet(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("utility_outlets")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/admin/utilities");
  return { success: true };
}

export async function logUtilityReading(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const outletId = String(formData.get("outlet_id") ?? "").trim();
  const rawReading = String(formData.get("current_reading") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const allowReset = formData.get("allow_reset") === "true";
  const photoEntry = formData.get("photo");

  if (!outletId) {
    return { error: "Outlet is required." };
  }

  const currentReading = Number(rawReading);
  if (!rawReading || !Number.isFinite(currentReading) || currentReading < 0) {
    return { error: "Current reading must be a non-negative number." };
  }

  const supabaseAdmin = createAdminClient();

  const { data: outlet, error: outletError } = await supabaseAdmin
    .from("utility_outlets")
    .select("id, property_id, starting_reading")
    .eq("id", outletId)
    .single();

  if (outletError || !outlet) {
    return { error: "Utility outlet not found." };
  }

  const { data: latestReadings } = await supabaseAdmin
    .from("utility_readings")
    .select("current_reading")
    .eq("outlet_id", outletId)
    .order("recorded_at", { ascending: false })
    .limit(1);

  const previousReading =
    latestReadings && latestReadings.length > 0
      ? Number(latestReadings[0].current_reading)
      : Number(outlet.starting_reading);

  if (currentReading < previousReading && !allowReset) {
    return {
      error: `Reading (${currentReading}) is lower than previous reading (${previousReading}). Check "Meter reset / rollover" if this is intentional.`,
    };
  }

  let photoUrl: string | null = null;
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

    const filePath = `${outlet.property_id}/${outlet.id}/${Date.now()}.${ext}`;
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

  const { error: insertError } = await supabaseAdmin
    .from("utility_readings")
    .insert({
      outlet_id: outlet.id,
      property_id: outlet.property_id,
      previous_reading: previousReading,
      current_reading: currentReading,
      photo_url: photoUrl,
      notes: notes || null,
      recorded_by: user.id,
      recorded_at: new Date().toISOString(),
    });

  if (insertError) {
    return { error: insertError.message };
  }

  revalidatePath("/admin/utilities");
  return { success: true };
}

export async function deleteUtilityReading(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("utility_readings")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/admin/utilities");
  return { success: true };
}
