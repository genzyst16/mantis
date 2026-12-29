"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const BUCKET_NAME = "utility-readings";
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB

function getDefaultUnit(utilityType: "electricity" | "water"): string {
  return utilityType === "electricity" ? "kWh" : "m³";
}

function normalizePhaseAndMultiplier(
  utilityType: "electricity" | "water",
  isThreePhase: boolean | undefined,
  rawMultiplier: number | undefined
):
  | { is_three_phase: boolean; multiplier: number }
  | { error: string } {
  if (utilityType !== "electricity" || !isThreePhase) {
    return { is_three_phase: false, multiplier: 1 };
  }
  const m = rawMultiplier === undefined ? 1 : Number(rawMultiplier);
  if (!Number.isFinite(m) || m <= 0) {
    return { error: "Multiplier must be a positive number greater than 0." };
  }
  return { is_three_phase: true, multiplier: m };
}

export async function createUtilityOutlet(data: {
  property_id: string;
  utility_type: "electricity" | "water";
  outlet_name: string;
  meter_number?: string;
  unit?: string;
  reading_frequency: "daily" | "weekly";
  starting_reading: number;
  is_three_phase?: boolean;
  multiplier?: number;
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

  const phaseResult = normalizePhaseAndMultiplier(
    utility_type,
    data.is_three_phase,
    data.multiplier
  );
  if ("error" in phaseResult) {
    return { error: phaseResult.error };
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
    is_three_phase: phaseResult.is_three_phase,
    multiplier: phaseResult.multiplier,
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

export interface BulkUtilityOutletInput {
  property_id: string;
  utility_type: "electricity" | "water";
  outlet_name: string;
  meter_number?: string;
  unit?: string;
  reading_frequency: "daily" | "weekly";
  starting_reading: number;
  is_three_phase?: boolean;
  multiplier?: number;
}

export async function bulkCreateUtilityOutlets(
  items: BulkUtilityOutletInput[],
  options?: { skipDuplicates?: boolean }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  if (!Array.isArray(items) || items.length === 0) {
    return { error: "Please provide at least one utility outlet to add." };
  }
  if (items.length > 500) {
    return { error: "You can bulk add at most 500 utility outlets per batch." };
  }

  const normalizedRows: {
    property_id: string;
    utility_type: "electricity" | "water";
    outlet_name: string;
    meter_number: string | null;
    unit: string;
    reading_frequency: "daily" | "weekly";
    starting_reading: number;
    is_three_phase: boolean;
    multiplier: number;
    created_by: string;
    compositeKey: string;
  }[] = [];

  const seenKeys = new Map<string, number>();

  for (let i = 0; i < items.length; i++) {
    const rowNum = i + 1;
    const item = items[i];
    const property_id = (item.property_id ?? "").trim();
    const outlet_name = (item.outlet_name ?? "").trim();
    const utility_type = item.utility_type;
    const reading_frequency = item.reading_frequency;
    const starting_reading = Number(item.starting_reading);

    if (!property_id) {
      return { error: `Row ${rowNum}: Property is required.` };
    }
    if (!outlet_name) {
      return { error: `Row ${rowNum}: Outlet name is required.` };
    }
    if (utility_type !== "electricity" && utility_type !== "water") {
      return {
        error: `Row ${rowNum}: Utility type must be electricity or water.`,
      };
    }
    if (reading_frequency !== "daily" && reading_frequency !== "weekly") {
      return {
        error: `Row ${rowNum}: Reading frequency must be daily or weekly.`,
      };
    }
    if (!Number.isFinite(starting_reading) || starting_reading < 0) {
      return {
        error: `Row ${rowNum}: Starting reading must be a non-negative number.`,
      };
    }

    const phaseResult = normalizePhaseAndMultiplier(
      utility_type,
      item.is_three_phase,
      item.multiplier
    );
    if ("error" in phaseResult) {
      return { error: `Row ${rowNum}: ${phaseResult.error}` };
    }

    const compositeKey = `${property_id}::${utility_type}::${outlet_name.toLowerCase()}`;
    const prevRow = seenKeys.get(compositeKey);
    if (prevRow !== undefined) {
      return {
        error: `Duplicate outlet "${outlet_name}" (${utility_type}) in batch on rows ${prevRow} and ${rowNum}.`,
      };
    }
    seenKeys.set(compositeKey, rowNum);

    normalizedRows.push({
      property_id,
      utility_type,
      outlet_name,
      meter_number: item.meter_number?.trim() || null,
      unit: item.unit?.trim() || getDefaultUnit(utility_type),
      reading_frequency,
      starting_reading,
      is_three_phase: phaseResult.is_three_phase,
      multiplier: phaseResult.multiplier,
      created_by: user.id,
      compositeKey,
    });
  }

  const supabaseAdmin = createAdminClient();
  const propertyIds = Array.from(new Set(normalizedRows.map((r) => r.property_id)));

  const { data: existingOutlets, error: lookupError } = await supabaseAdmin
    .from("utility_outlets")
    .select("property_id, utility_type, outlet_name")
    .in("property_id", propertyIds);

  if (lookupError) {
    return { error: lookupError.message };
  }

  const existingKeys = new Set<string>();
  for (const row of existingOutlets ?? []) {
    existingKeys.add(
      `${row.property_id}::${row.utility_type}::${String(row.outlet_name).trim().toLowerCase()}`
    );
  }

  const duplicates = normalizedRows.filter((r) => existingKeys.has(r.compositeKey));
  const rowsToInsert = normalizedRows.filter((r) => !existingKeys.has(r.compositeKey));

  if (duplicates.length > 0 && !options?.skipDuplicates) {
    const sample = duplicates
      .slice(0, 5)
      .map((d) => `"${d.outlet_name}" (${d.utility_type})`)
      .join(", ");
    const suffix = duplicates.length > 5 ? ` and ${duplicates.length - 5} more` : "";
    return {
      error: `${duplicates.length} outlet(s) already exist for the selected property and utility type: ${sample}${suffix}. Enable "Skip outlets that already exist" to import only new outlets.`,
    };
  }

  if (rowsToInsert.length === 0) {
    return {
      error:
        "All outlets in this batch already exist for the selected property and utility type.",
    };
  }

  const insertPayload = rowsToInsert.map((r) => ({
    property_id: r.property_id,
    utility_type: r.utility_type,
    outlet_name: r.outlet_name,
    meter_number: r.meter_number,
    unit: r.unit,
    reading_frequency: r.reading_frequency,
    starting_reading: r.starting_reading,
    is_three_phase: r.is_three_phase,
    multiplier: r.multiplier,
    created_by: r.created_by,
  }));

  const { error: insertError } = await supabaseAdmin
    .from("utility_outlets")
    .insert(insertPayload);

  if (insertError) {
    if (insertError.code === "23505") {
      return {
        error:
          "One or more outlets already exist for the selected property and utility type. Please refresh and try again.",
      };
    }
    return { error: insertError.message };
  }

  revalidatePath("/admin/utilities");
  return {
    success: true,
    insertedCount: insertPayload.length,
    skippedCount: duplicates.length,
    skippedNames: duplicates.map((d) => d.outlet_name),
  };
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
    is_three_phase?: boolean;
    multiplier?: number;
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
  if (data.is_three_phase !== undefined || data.multiplier !== undefined) {
    const { data: existingOutlet, error: outletErr } = await supabaseAdmin
      .from("utility_outlets")
      .select("utility_type")
      .eq("id", id)
      .single();

    if (outletErr || !existingOutlet) {
      return { error: "Utility outlet not found." };
    }

    const utilityType: "electricity" | "water" =
      existingOutlet.utility_type === "water" ? "water" : "electricity";
    const phaseResult = normalizePhaseAndMultiplier(
      utilityType,
      data.is_three_phase,
      data.multiplier
    );
    if ("error" in phaseResult) {
      return { error: phaseResult.error };
    }
    payload.is_three_phase = phaseResult.is_three_phase;
    payload.multiplier = phaseResult.multiplier;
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
  revalidatePath("/property-manager", "layout");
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
  const rawOccupancy = String(formData.get("occupancy_rate") ?? "").trim();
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

  let occupancyRate: number | null = null;
  if (rawOccupancy !== "") {
    const parsedOccupancy = Number(rawOccupancy);
    if (!Number.isFinite(parsedOccupancy) || parsedOccupancy < 0 || parsedOccupancy > 100) {
      return { error: "Occupancy rate must be between 0 and 100." };
    }
    occupancyRate = parsedOccupancy;
  }

  const supabaseAdmin = createAdminClient();

  const { data: outlet, error: outletError } = await supabaseAdmin
    .from("utility_outlets")
    .select("id, property_id, starting_reading, utility_type, is_three_phase, multiplier")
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

  const readingMultiplier =
    outlet.utility_type === "electricity" && outlet.is_three_phase
      ? Number(outlet.multiplier ?? 1)
      : 1;

  const { error: insertError } = await supabaseAdmin
    .from("utility_readings")
    .insert({
      outlet_id: outlet.id,
      property_id: outlet.property_id,
      previous_reading: previousReading,
      current_reading: currentReading,
      multiplier: readingMultiplier,
      occupancy_rate: occupancyRate,
      photo_url: photoUrl,
      notes: notes || null,
      recorded_by: user.id,
      recorded_at: new Date().toISOString(),
    });

  if (insertError) {
    return { error: insertError.message };
  }

  revalidatePath("/admin/utilities");
  revalidatePath("/property-manager", "layout");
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
  revalidatePath("/property-manager", "layout");
  return { success: true };
}
