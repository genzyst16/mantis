"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const BUCKET_NAME = "hvac-photos";
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB

const VALID_HVAC_TYPES = [
  "Split Type",
  "Window Type",
  "Cassette",
  "Floor Standing",
  "VRF / VRV",
  "Chiller",
  "AHU / FCU",
  "Package Unit",
  "Exhaust / Ventilation",
  "Other",
] as const;

const VALID_UNIT_STATUSES = [
  "Operational",
  "Needs Cleaning",
  "Under Repair",
  "Out of Service",
  "Decommissioned",
] as const;

const VALID_SERVICE_TYPES = [
  "Filter Cleaning",
  "General Cleaning / Chemical Wash",
  "Freon / Refrigerant Top-Up",
  "Leak Check",
  "Repair / Troubleshooting",
  "Parts Replacement",
  "Preventive Checkup",
] as const;

const VALID_SERVICE_STATUSES = [
  "Scheduled",
  "In Progress",
  "Completed",
  "Cancelled",
] as const;

function addDaysToDateString(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

function parseOptionalNumber(
  raw: string,
  label: string
): { value: number | null; error?: string } {
  if (!raw) return { value: null };
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return { value: null, error: `${label} must be a valid number.` };
  }
  return { value: parsed };
}

async function uploadHvacPhoto(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  unitId: string,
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

  const filePath = `${unitId}/${Date.now()}.${ext}`;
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

export interface HvacUnitPayload {
  property_id: string;
  equipment_id?: string | null;
  unit_code: string;
  unit_name: string;
  location_room?: string;
  hvac_type: string;
  brand?: string;
  model?: string;
  serial_number?: string;
  cooling_capacity?: string;
  refrigerant_type?: string;
  install_date?: string;
  warranty_expiry?: string;
  cleaning_interval_days: number;
  last_service_date?: string;
  next_service_due?: string;
  status: string;
  notes?: string;
}

export async function createHvacUnit(data: HvacUnitPayload) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const property_id = (data.property_id ?? "").trim();
  const unit_code = (data.unit_code ?? "").trim();
  const unit_name = (data.unit_name ?? "").trim();
  const intervalDays = Number(data.cleaning_interval_days || 90);

  if (!property_id || !unit_code || !unit_name) {
    return { error: "Property, unit code, and unit name are required." };
  }
  if (!(VALID_HVAC_TYPES as readonly string[]).includes(data.hvac_type)) {
    return { error: "Invalid HVAC type." };
  }
  if (!(VALID_UNIT_STATUSES as readonly string[]).includes(data.status)) {
    return { error: "Invalid unit status." };
  }
  if (!Number.isInteger(intervalDays) || intervalDays < 1) {
    return { error: "Cleaning interval must be a positive number of days." };
  }

  const lastServiceDate = data.last_service_date?.trim() || null;
  const nextServiceDue =
    data.next_service_due?.trim() ||
    (lastServiceDate ? addDaysToDateString(lastServiceDate, intervalDays) : null);

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("hvac_units").insert({
    property_id,
    equipment_id: data.equipment_id?.trim() || null,
    unit_code,
    unit_name,
    location_room: data.location_room?.trim() || null,
    hvac_type: data.hvac_type,
    brand: data.brand?.trim() || null,
    model: data.model?.trim() || null,
    serial_number: data.serial_number?.trim() || null,
    cooling_capacity: data.cooling_capacity?.trim() || null,
    refrigerant_type: data.refrigerant_type?.trim() || null,
    install_date: data.install_date?.trim() || null,
    warranty_expiry: data.warranty_expiry?.trim() || null,
    cleaning_interval_days: intervalDays,
    last_service_date: lastServiceDate,
    next_service_due: nextServiceDue,
    status: data.status,
    notes: data.notes?.trim() || null,
    created_by: user.id,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        error: `An HVAC unit with code "${unit_code}" already exists for this property.`,
      };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/hvac");
  return { success: true };
}

export async function updateHvacUnit(id: string, data: HvacUnitPayload) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const property_id = (data.property_id ?? "").trim();
  const unit_code = (data.unit_code ?? "").trim();
  const unit_name = (data.unit_name ?? "").trim();
  const intervalDays = Number(data.cleaning_interval_days || 90);

  if (!property_id || !unit_code || !unit_name) {
    return { error: "Property, unit code, and unit name are required." };
  }
  if (!(VALID_HVAC_TYPES as readonly string[]).includes(data.hvac_type)) {
    return { error: "Invalid HVAC type." };
  }
  if (!(VALID_UNIT_STATUSES as readonly string[]).includes(data.status)) {
    return { error: "Invalid unit status." };
  }
  if (!Number.isInteger(intervalDays) || intervalDays < 1) {
    return { error: "Cleaning interval must be a positive number of days." };
  }

  const lastServiceDate = data.last_service_date?.trim() || null;
  const nextServiceDue =
    data.next_service_due?.trim() ||
    (lastServiceDate ? addDaysToDateString(lastServiceDate, intervalDays) : null);

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("hvac_units")
    .update({
      property_id,
      equipment_id: data.equipment_id?.trim() || null,
      unit_code,
      unit_name,
      location_room: data.location_room?.trim() || null,
      hvac_type: data.hvac_type,
      brand: data.brand?.trim() || null,
      model: data.model?.trim() || null,
      serial_number: data.serial_number?.trim() || null,
      cooling_capacity: data.cooling_capacity?.trim() || null,
      refrigerant_type: data.refrigerant_type?.trim() || null,
      install_date: data.install_date?.trim() || null,
      warranty_expiry: data.warranty_expiry?.trim() || null,
      cleaning_interval_days: intervalDays,
      last_service_date: lastServiceDate,
      next_service_due: nextServiceDue,
      status: data.status,
      notes: data.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return {
        error: `An HVAC unit with code "${unit_code}" already exists for this property.`,
      };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/hvac");
  return { success: true };
}

export async function bulkCreateHvacUnits(
  items: HvacUnitPayload[],
  options?: { skipDuplicates?: boolean }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  if (!Array.isArray(items) || items.length === 0) {
    return { error: "Please provide at least one HVAC unit." };
  }

  if (items.length > 500) {
    return { error: "Maximum 500 HVAC units can be added at once." };
  }

  const normalized = items.map((item) => {
    const intervalDays = Number(item.cleaning_interval_days || 90);
    const lastServiceDate = item.last_service_date?.trim() || null;
    const nextServiceDue =
      item.next_service_due?.trim() ||
      (lastServiceDate && Number.isInteger(intervalDays) && intervalDays >= 1
        ? addDaysToDateString(lastServiceDate, intervalDays)
        : null);

    return {
      property_id: (item.property_id ?? "").trim(),
      equipment_id: item.equipment_id?.trim() || null,
      unit_code: (item.unit_code ?? "").trim(),
      unit_name: (item.unit_name ?? "").trim(),
      location_room: item.location_room?.trim() || null,
      hvac_type: (item.hvac_type ?? "Split Type").trim(),
      brand: item.brand?.trim() || null,
      model: item.model?.trim() || null,
      serial_number: item.serial_number?.trim() || null,
      cooling_capacity: item.cooling_capacity?.trim() || null,
      refrigerant_type: item.refrigerant_type?.trim() || null,
      install_date: item.install_date?.trim() || null,
      warranty_expiry: item.warranty_expiry?.trim() || null,
      cleaning_interval_days: intervalDays,
      last_service_date: lastServiceDate,
      next_service_due: nextServiceDue,
      status: (item.status ?? "Operational").trim(),
      notes: item.notes?.trim() || null,
    };
  });

  const invalidRows: number[] = [];
  normalized.forEach((row, index) => {
    const typeOk = (VALID_HVAC_TYPES as readonly string[]).includes(row.hvac_type);
    const statusOk = (VALID_UNIT_STATUSES as readonly string[]).includes(row.status);
    const intervalOk =
      Number.isInteger(row.cleaning_interval_days) &&
      row.cleaning_interval_days >= 1;
    if (
      !row.property_id ||
      !row.unit_code ||
      !row.unit_name ||
      !typeOk ||
      !statusOk ||
      !intervalOk
    ) {
      invalidRows.push(index + 1);
    }
  });

  if (invalidRows.length > 0) {
    const sample = invalidRows.slice(0, 5).join(", ");
    const suffix = invalidRows.length > 5 ? ` (and ${invalidRows.length - 5} more)` : "";
    return {
      error: `Row(s) ${sample}${suffix} have missing or invalid fields (property, unit code, unit name, type, status, or interval).`,
    };
  }

  const seenKeys = new Set<string>();
  const batchDuplicates: string[] = [];
  for (const row of normalized) {
    const key = `${row.property_id}::${row.unit_code}`;
    if (seenKeys.has(key)) {
      if (!batchDuplicates.includes(row.unit_code)) {
        batchDuplicates.push(row.unit_code);
      }
    } else {
      seenKeys.add(key);
    }
  }

  if (batchDuplicates.length > 0) {
    const sample = batchDuplicates.slice(0, 10).join(", ");
    const suffix =
      batchDuplicates.length > 10 ? ` (and ${batchDuplicates.length - 10} more)` : "";
    return {
      error: `Duplicate HVAC unit code(s) found for the same property in submission: ${sample}${suffix}`,
    };
  }

  const propertyIds = Array.from(new Set(normalized.map((r) => r.property_id)));
  const supabaseAdmin = createAdminClient();
  const { data: existingRows, error: checkError } = await supabaseAdmin
    .from("hvac_units")
    .select("property_id, unit_code")
    .in("property_id", propertyIds);

  if (checkError) {
    return { error: checkError.message };
  }

  const existingKeySet = new Set(
    (existingRows || []).map((r) => `${r.property_id}::${r.unit_code}`)
  );

  const conflicts = normalized.filter((r) =>
    existingKeySet.has(`${r.property_id}::${r.unit_code}`)
  );
  const skippedCodes = conflicts.map((r) => r.unit_code);

  if (conflicts.length > 0 && !options?.skipDuplicates) {
    const sample = skippedCodes.slice(0, 10).join(", ");
    const suffix =
      skippedCodes.length > 10 ? ` (and ${skippedCodes.length - 10} more)` : "";
    return {
      error: `The following HVAC unit code(s) already exist for their property: ${sample}${suffix}`,
    };
  }

  const rowsToInsert = normalized
    .filter((r) => !existingKeySet.has(`${r.property_id}::${r.unit_code}`))
    .map((r) => ({
      ...r,
      created_by: user.id,
    }));

  if (rowsToInsert.length === 0) {
    return {
      error: "All provided HVAC unit codes already exist for their selected properties.",
    };
  }

  const { error: insertError } = await supabaseAdmin
    .from("hvac_units")
    .insert(rowsToInsert);

  if (insertError) {
    return { error: insertError.message };
  }

  revalidatePath("/admin/hvac");
  return {
    success: true,
    insertedCount: rowsToInsert.length,
    skippedCount: skippedCodes.length,
    skippedCodes,
  };
}

export async function deleteHvacUnit(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("hvac_units").delete().eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/admin/hvac");
  return { success: true };
}

export async function createHvacServiceLog(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const unitId = String(formData.get("unit_id") ?? "").trim();
  const serviceType = String(formData.get("service_type") ?? "").trim();
  const serviceDate = String(formData.get("service_date") ?? "").trim();
  const rawNextDue = String(formData.get("next_due_date") ?? "").trim();
  const status = String(formData.get("status") ?? "Completed").trim();
  const unitStatusAfter = String(formData.get("unit_status_after") ?? "").trim();
  const psiReading = String(formData.get("psi_reading") ?? "").trim();
  const filterCondition = String(formData.get("filter_condition") ?? "").trim();
  const coilCondition = String(formData.get("coil_condition") ?? "").trim();
  const drainLineStatus = String(formData.get("drain_line_status") ?? "").trim();
  const performedByUserId = String(formData.get("performed_by_user_id") ?? "").trim();
  const performedByName = String(formData.get("performed_by_name") ?? "").trim();
  const findings = String(formData.get("findings") ?? "").trim();
  const photoEntry = formData.get("photo");

  if (!unitId) return { error: "HVAC unit is required." };
  if (!serviceDate) return { error: "Service date is required." };
  if (!(VALID_SERVICE_TYPES as readonly string[]).includes(serviceType)) {
    return { error: "Invalid service type." };
  }
  if (!(VALID_SERVICE_STATUSES as readonly string[]).includes(status)) {
    return { error: "Invalid status." };
  }

  const supplyTemp = parseOptionalNumber(
    String(formData.get("supply_temp_c") ?? "").trim(),
    "Supply temperature"
  );
  if (supplyTemp.error) return { error: supplyTemp.error };

  const ambientTemp = parseOptionalNumber(
    String(formData.get("ambient_temp_c") ?? "").trim(),
    "Ambient temperature"
  );
  if (ambientTemp.error) return { error: ambientTemp.error };

  const refrigerantAdded = parseOptionalNumber(
    String(formData.get("refrigerant_added_kg") ?? "").trim(),
    "Refrigerant added"
  );
  if (refrigerantAdded.error) return { error: refrigerantAdded.error };

  const cost = parseOptionalNumber(
    String(formData.get("cost") ?? "").trim(),
    "Cost"
  );
  if (cost.error) return { error: cost.error };
  if (cost.value !== null && cost.value < 0) {
    return { error: "Cost must be a non-negative number." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: unit, error: unitError } = await supabaseAdmin
    .from("hvac_units")
    .select("id, property_id, cleaning_interval_days, last_service_date")
    .eq("id", unitId)
    .single();

  if (unitError || !unit) {
    return { error: "HVAC unit not found." };
  }

  let photoUrl: string | null = null;
  if (photoEntry instanceof File && photoEntry.size > 0) {
    const uploadRes = await uploadHvacPhoto(supabaseAdmin, unit.id, photoEntry);
    if (uploadRes.error) return { error: uploadRes.error };
    photoUrl = uploadRes.url ?? null;
  }

  const effectiveNextDue =
    rawNextDue ||
    (status === "Completed"
      ? addDaysToDateString(serviceDate, Number(unit.cleaning_interval_days || 90))
      : null);

  const { error: insertError } = await supabaseAdmin
    .from("hvac_service_logs")
    .insert({
      unit_id: unit.id,
      property_id: unit.property_id,
      service_type: serviceType,
      service_date: serviceDate,
      next_due_date: effectiveNextDue,
      supply_temp_c: supplyTemp.value,
      ambient_temp_c: ambientTemp.value,
      refrigerant_added_kg: refrigerantAdded.value,
      psi_reading: psiReading || null,
      filter_condition: filterCondition || null,
      coil_condition: coilCondition || null,
      drain_line_status: drainLineStatus || null,
      performed_by_user_id: performedByUserId || null,
      performed_by_name: performedByName || null,
      cost: cost.value,
      status,
      findings: findings || null,
      photo_url: photoUrl,
      created_by: user.id,
    });

  if (insertError) {
    return { error: insertError.message };
  }

  if (status === "Completed") {
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (!unit.last_service_date || serviceDate >= unit.last_service_date) {
      updatePayload.last_service_date = serviceDate;
      if (effectiveNextDue) {
        updatePayload.next_service_due = effectiveNextDue;
      }
    }
    if (
      unitStatusAfter &&
      (VALID_UNIT_STATUSES as readonly string[]).includes(unitStatusAfter)
    ) {
      updatePayload.status = unitStatusAfter;
    }

    await supabaseAdmin
      .from("hvac_units")
      .update(updatePayload)
      .eq("id", unit.id);
  }

  revalidatePath("/admin/hvac");
  return { success: true };
}

export async function deleteHvacServiceLog(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("hvac_service_logs")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/admin/hvac");
  return { success: true };
}
