"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getUserPermissions, hasPermission } from "@/lib/permissions";
import { isGeneratorSetsCategory } from "@/lib/equipment";

export async function addProperty(propertyName: string, propertyCode: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("properties").insert({
    property_name: propertyName,
    property_code: propertyCode
  });
  if (error) return { error: error.message };
  revalidatePath("/admin/properties");
  return { success: true };
}

export async function updateProperty(id: string, propertyName: string, propertyCode: string, isActive: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.from("properties").update({
    property_name: propertyName,
    property_code: propertyCode,
    is_active: isActive
  }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/properties");
  return { success: true };
}

export async function deleteProperty(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("properties").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/properties");
  return { success: true };
}

function revalidateEquipmentPaths() {
  revalidatePath("/admin/equipment");
  revalidatePath("/admin/checkpoints");
  revalidatePath("/admin/reports/equipment");
  revalidatePath("/admin/properties");
  revalidatePath("/admin/room-checklist");
}

export async function addEquipment(data: {
  equipment_code: string;
  equipment_name: string;
  equipment_category: string;
  property_id: string;
  room_id?: string | null;
  load_capacity?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "equipment.create")) {
    return { error: "You do not have permission to add equipment." };
  }

  const equipment_code = (data.equipment_code ?? "").trim();
  const equipment_name = (data.equipment_name ?? "").trim();
  const equipment_category = (data.equipment_category ?? "").trim();
  const property_id = (data.property_id ?? "").trim();

  if (!equipment_code || !equipment_name || !property_id) {
    return { error: "Equipment code, name, and property are required." };
  }

  const { error } = await supabase.from("equipment").insert({
    equipment_code,
    equipment_name,
    equipment_category: equipment_category || null,
    property_id,
    room_id: data.room_id?.trim() || null,
    load_capacity: isGeneratorSetsCategory(equipment_category)
      ? data.load_capacity?.trim() || null
      : null,
  });
  if (error) return { error: error.message };
  revalidateEquipmentPaths();
  return { success: true };
}

export interface BulkEquipmentInput {
  equipment_code: string;
  equipment_name: string;
  equipment_category?: string;
  property_id: string;
  room_id?: string | null;
  load_capacity?: string;
  manufacturer?: string;
  model?: string;
  serial_number?: string;
}

export async function bulkAddEquipment(
  items: BulkEquipmentInput[],
  options?: { skipDuplicates?: boolean }
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "equipment.create")) {
    return { error: "You do not have permission to add equipment." };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { error: "Please provide at least one equipment item." };
  }

  if (items.length > 500) {
    return { error: "Maximum 500 equipment items can be added at once." };
  }

  const normalized = items.map((item) => ({
    equipment_code: (item.equipment_code ?? "").trim(),
    equipment_name: (item.equipment_name ?? "").trim(),
    equipment_category: (item.equipment_category ?? "").trim(),
    property_id: (item.property_id ?? "").trim(),
    room_id: (item.room_id ?? "").trim(),
    load_capacity: (item.load_capacity ?? "").trim(),
    manufacturer: (item.manufacturer ?? "").trim(),
    model: (item.model ?? "").trim(),
    serial_number: (item.serial_number ?? "").trim(),
  }));

  const invalidRows: number[] = [];
  normalized.forEach((row, index) => {
    if (!row.equipment_code || !row.equipment_name || !row.property_id) {
      invalidRows.push(index + 1);
    }
  });

  if (invalidRows.length > 0) {
    const sample = invalidRows.slice(0, 5).join(", ");
    const suffix = invalidRows.length > 5 ? ` (and ${invalidRows.length - 5} more)` : "";
    return {
      error: `Row(s) ${sample}${suffix} are missing required fields (equipment code, name, or property).`,
    };
  }

  const seenCodes = new Set<string>();
  const batchDuplicates: string[] = [];
  for (const row of normalized) {
    if (seenCodes.has(row.equipment_code)) {
      if (!batchDuplicates.includes(row.equipment_code)) {
        batchDuplicates.push(row.equipment_code);
      }
    } else {
      seenCodes.add(row.equipment_code);
    }
  }

  if (batchDuplicates.length > 0) {
    const sample = batchDuplicates.slice(0, 10).join(", ");
    const suffix = batchDuplicates.length > 10 ? ` (and ${batchDuplicates.length - 10} more)` : "";
    return {
      error: `Duplicate equipment codes found in submission: ${sample}${suffix}`,
    };
  }

  const codes = normalized.map((r) => r.equipment_code);
  const { data: existingRows, error: checkError } = await supabase
    .from("equipment")
    .select("equipment_code")
    .in("equipment_code", codes);

  if (checkError) {
    return { error: checkError.message };
  }

  const existingCodeSet = new Set((existingRows || []).map((r) => r.equipment_code));
  const skippedCodes = codes.filter((c) => existingCodeSet.has(c));

  if (skippedCodes.length > 0 && !options?.skipDuplicates) {
    const sample = skippedCodes.slice(0, 10).join(", ");
    const suffix = skippedCodes.length > 10 ? ` (and ${skippedCodes.length - 10} more)` : "";
    return {
      error: `The following equipment code(s) already exist: ${sample}${suffix}`,
    };
  }

  const rowsToInsert = normalized.filter((r) => !existingCodeSet.has(r.equipment_code));

  if (rowsToInsert.length === 0) {
    return { error: "All provided equipment codes already exist in the registry." };
  }

  const payload = rowsToInsert.map((r) => ({
    equipment_code: r.equipment_code,
    equipment_name: r.equipment_name,
    property_id: r.property_id,
    room_id: r.room_id || null,
    equipment_category: r.equipment_category || null,
    load_capacity: isGeneratorSetsCategory(r.equipment_category)
      ? r.load_capacity || null
      : null,
    manufacturer: r.manufacturer || null,
    model: r.model || null,
    serial_number: r.serial_number || null,
  }));

  const { error } = await supabase.from("equipment").insert(payload);
  if (error) return { error: error.message };

  revalidateEquipmentPaths();
  return {
    success: true,
    insertedCount: payload.length,
    skippedCount: skippedCodes.length,
    skippedCodes,
  };
}

export async function updateEquipment(
  id: string,
  data: {
    equipment_code: string;
    equipment_name: string;
    equipment_category?: string;
    property_id: string;
    room_id?: string | null;
    load_capacity?: string;
    status?: string;
  }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "equipment.edit")) {
    return { error: "You do not have permission to edit equipment." };
  }

  const equipment_code = (data.equipment_code ?? "").trim();
  const equipment_name = (data.equipment_name ?? "").trim();
  const property_id = (data.property_id ?? "").trim();
  const equipment_category = (data.equipment_category ?? "").trim();

  if (!equipment_code || !equipment_name || !property_id) {
    return { error: "Equipment code, name, and property are required." };
  }

  const { error } = await supabase
    .from("equipment")
    .update({
      equipment_code,
      equipment_name,
      equipment_category: equipment_category || null,
      property_id,
      room_id: data.room_id?.trim() || null,
      load_capacity: isGeneratorSetsCategory(equipment_category)
        ? data.load_capacity?.trim() || null
        : null,
      status: data.status || "Active",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };
  revalidateEquipmentPaths();
  return { success: true };
}

export async function archiveEquipment(id: string, archive: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "equipment.edit")) {
    return { error: "You do not have permission to archive or restore equipment." };
  }

  const { error } = await supabase
    .from("equipment")
    .update({
      status: archive ? "Archived" : "Active",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };
  revalidateEquipmentPaths();
  return { success: true };
}

export async function deleteEquipment(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "equipment.delete")) {
    return { error: "You do not have permission to delete equipment." };
  }

  const { error } = await supabase.from("equipment").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidateEquipmentPaths();
  return { success: true };
}

export async function createTemplate(
  name: string,
  description: string,
  fields: any[],
  moduleType: string = "general",
  equipmentCategory?: string | null
) {
  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();

  const resolvedModule = moduleType || "general";
  const resolvedCategory =
    resolvedModule === "equipment" ? equipmentCategory?.trim() || null : null;

  // 1. Insert template
  const { data: template, error: tError } = await supabase
    .from("inspection_templates")
    .insert({
      template_name: name,
      description,
      module_type: resolvedModule,
      equipment_category: resolvedCategory,
      created_by: user.user?.id
    })
    .select()
    .single();

  if (tError || !template) return { error: tError?.message || "Failed to create template" };

  // 2. Insert fields
  const fieldsToInsert = fields.map((f, idx) => ({
    template_id: template.id,
    field_key: f.field_key,
    field_label: f.field_label,
    field_type: f.field_type,
    is_required: f.is_required,
    display_order: idx,
    options_json: f.options && f.options.length > 0 ? f.options : null,
    validation_rules_json: f.max_length ? { max_length: f.max_length } : null
  }));

  const { error: fError } = await supabase.from("inspection_template_fields").insert(fieldsToInsert);

  if (fError) return { error: fError.message };

  revalidatePath("/admin/templates");
  return { success: true };
}

export async function deleteTemplate(id: string) {
  const supabase = await createClient();
  // We'll soft-delete by setting is_active = false to prevent breaking existing reports/checkpoints
  const { error } = await supabase
    .from("inspection_templates")
    .update({ is_active: false })
    .eq("id", id);
  if (error) return { error: error.message };

  revalidatePath("/admin/templates");
  return { success: true };
}

export async function updateTemplate(
  id: string,
  name: string,
  description: string,
  fields: any[],
  moduleType: string = "general",
  equipmentCategory?: string | null
) {
  const supabase = await createClient();

  const resolvedModule = moduleType || "general";
  const resolvedCategory =
    resolvedModule === "equipment" ? equipmentCategory?.trim() || null : null;

  // 1. Update template basic info
  const { error: tError } = await supabase
    .from("inspection_templates")
    .update({
      template_name: name,
      description,
      module_type: resolvedModule,
      equipment_category: resolvedCategory,
      updated_at: new Date().toISOString()
    })
    .eq("id", id);

  if (tError) return { error: tError.message };

  // 2. Delete old fields
  await supabase.from("inspection_template_fields").delete().eq("template_id", id);

  // 3. Insert new fields
  const fieldsToInsert = fields.map((f, idx) => ({
    template_id: id,
    field_key: f.field_key,
    field_label: f.field_label,
    field_type: f.field_type,
    is_required: f.is_required,
    display_order: idx,
    options_json: f.options && f.options.length > 0 ? f.options : null,
    validation_rules_json: f.max_length ? { max_length: f.max_length } : null
  }));

  const { error: fError } = await supabase.from("inspection_template_fields").insert(fieldsToInsert);

  if (fError) return { error: fError.message };

  revalidatePath("/admin/templates");
  return { success: true };
}
