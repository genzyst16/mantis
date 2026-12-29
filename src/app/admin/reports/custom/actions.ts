"use server";

import { revalidatePath } from "next/cache";
import {
  getCustomReportSource,
  type CustomReportConfig,
  type SavedCustomReportPreset,
} from "@/lib/custom-reports";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const PRESETS_SETTING_KEY = "custom_report_templates";

function toDateStr(val: string | null | undefined): string {
  if (!val) return "";
  return String(val).slice(0, 10);
}

export async function runCustomReport(config: CustomReportConfig) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { data: callerProfile } = await supabaseAdmin
    .from("profiles")
    .select("full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  const generatedBy =
    callerProfile?.full_name?.trim() ||
    callerProfile?.email ||
    user.email ||
    "Authenticated User";
  const generatedAt = new Date().toISOString();

  const [{ data: propertiesData }, { data: profilesData }] = await Promise.all([
    supabaseAdmin.from("properties").select("id, property_name"),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const propertyMap = new Map(
    (propertiesData || []).map((p) => [p.id, p.property_name])
  );
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const sourceDef = getCustomReportSource(config.source);
  const validColKeys = new Set(sourceDef.columns.map((c) => c.key));
  const selectedCols = config.columns.filter((k) => validColKeys.has(k));
  if (selectedCols.length === 0) {
    return { error: "Please select at least one column." };
  }

  let rawRows: Record<string, string | number>[] = [];

  if (config.source === "inspections") {
    const [{ data: reports }, { data: checkpoints }] = await Promise.all([
      supabaseAdmin
        .from("inspection_reports")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1500),
      supabaseAdmin.from("checkpoints").select("id, checkpoint_name"),
    ]);
    const cpMap = new Map(
      (checkpoints || []).map((c) => [c.id, c.checkpoint_name])
    );
    rawRows = (reports || []).map((r) => ({
      __property_id: r.property_id || "",
      __date: toDateStr(r.created_at),
      reference_number: r.reference_number || "",
      property_name: propertyMap.get(r.property_id) || "N/A",
      checkpoint_name: cpMap.get(r.checkpoint_id) || "N/A",
      personnel_name: profileMap.get(r.user_id) || "Unknown",
      verification_status: r.verification_status || "",
      finding_severity: r.finding_severity || "",
      distance_m:
        r.final_distance_meters !== null && r.final_distance_meters !== undefined
          ? Math.round(Number(r.final_distance_meters))
          : "",
      remarks: r.remarks || "",
      created_at: toDateStr(r.created_at),
    }));
  } else if (config.source === "tasks") {
    const { data: tasks } = await supabaseAdmin
      .from("corrective_actions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1500);
    rawRows = (tasks || []).map((t) => ({
      __property_id: t.property_id || "",
      __date: toDateStr(t.created_at),
      finding_description: t.finding_description || "",
      property_name: propertyMap.get(t.property_id) || "N/A",
      assigned_name: t.assigned_user_id
        ? profileMap.get(t.assigned_user_id) || "Unknown"
        : "Unassigned",
      severity: t.severity || "",
      status: t.status || "",
      due_date: toDateStr(t.due_date),
      action_required: t.action_required || "",
      completion_remarks: t.completion_remarks || "",
      created_at: toDateStr(t.created_at),
    }));
  } else if (config.source === "equipment") {
    const { data: equip } = await supabaseAdmin
      .from("equipment")
      .select("*")
      .order("equipment_name", { ascending: true })
      .limit(1500);
    rawRows = (equip || []).map((e) => ({
      __property_id: e.property_id || "",
      __date: toDateStr(e.created_at),
      equipment_code: e.equipment_code || "",
      equipment_name: e.equipment_name || "",
      equipment_category: e.equipment_category || "",
      property_name: propertyMap.get(e.property_id) || "N/A",
      status: e.status || "",
      manufacturer: e.manufacturer || "",
      model: e.model || "",
      serial_number: e.serial_number || "",
      load_capacity: e.load_capacity || "",
      created_at: toDateStr(e.created_at),
    }));
  } else if (config.source === "repairs") {
    const [{ data: logs }, { data: equip }] = await Promise.all([
      supabaseAdmin
        .from("equipment_maintenance_logs")
        .select("*")
        .order("service_date", { ascending: false })
        .limit(1500),
      supabaseAdmin.from("equipment").select("id, equipment_name, equipment_code"),
    ]);
    const eqMap = new Map(
      (equip || []).map((e) => [e.id, `${e.equipment_code} - ${e.equipment_name}`])
    );
    rawRows = (logs || []).map((l) => ({
      __property_id: l.property_id || "",
      __date: toDateStr(l.service_date || l.created_at),
      service_date: toDateStr(l.service_date),
      property_name: propertyMap.get(l.property_id) || "N/A",
      equipment_name: eqMap.get(l.equipment_id) || "N/A",
      record_type: l.record_type || "",
      title: l.title || "",
      parts_used: l.parts_used || "",
      cost: Number(l.cost) || 0,
      performed_by:
        l.performed_by_name ||
        (l.performed_by_user_id ? profileMap.get(l.performed_by_user_id) : "") ||
        "Unknown",
      next_due_date: toDateStr(l.next_due_date),
      status: l.status || "",
    }));
  } else if (config.source === "job_orders") {
    const [{ data: orders }, { data: categories }] = await Promise.all([
      supabaseAdmin
        .from("job_orders")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1500),
      supabaseAdmin.from("job_order_categories").select("id, name"),
    ]);
    const catMap = new Map((categories || []).map((c) => [c.id, c.name]));
    rawRows = (orders || []).map((o) => ({
      __property_id: o.property_id || "",
      __date: toDateStr(o.created_at),
      reference_number: o.reference_number || "",
      title: o.title || "",
      category_name: o.category_id ? catMap.get(o.category_id) || "N/A" : "N/A",
      property_name: propertyMap.get(o.property_id) || "N/A",
      location_area: o.location_area || "",
      priority: o.priority || "",
      status: o.status || "",
      requested_by: o.requested_by ? profileMap.get(o.requested_by) || "Unknown" : "Unknown",
      assigned_to: o.assigned_to ? profileMap.get(o.assigned_to) || "Unassigned" : "Unassigned",
      due_date: toDateStr(o.due_date),
      created_at: toDateStr(o.created_at),
    }));
  } else if (config.source === "utilities") {
    const [{ data: readings }, { data: outlets }] = await Promise.all([
      supabaseAdmin
        .from("utility_readings")
        .select("*")
        .order("recorded_at", { ascending: false })
        .limit(1500),
      supabaseAdmin.from("utility_outlets").select("id, outlet_name, utility_type"),
    ]);
    const outMap = new Map((outlets || []).map((o) => [o.id, o]));
    rawRows = (readings || []).map((r) => {
      const outlet = outMap.get(r.outlet_id);
      return {
        __property_id: r.property_id || "",
        __date: toDateStr(r.recorded_at),
        recorded_at: toDateStr(r.recorded_at),
        property_name: propertyMap.get(r.property_id) || "N/A",
        outlet_name: outlet?.outlet_name || "Unknown",
        utility_type: outlet?.utility_type || "",
        previous_reading: Number(r.previous_reading) || 0,
        current_reading: Number(r.current_reading) || 0,
        multiplier: Number(r.multiplier) || 1,
        actual_consumption: Number(r.actual_consumption ?? r.consumption ?? 0) || 0,
        occupancy_rate:
          r.occupancy_rate !== null && r.occupancy_rate !== undefined
            ? Number(r.occupancy_rate)
            : "",
        recorded_by: r.recorded_by
          ? profileMap.get(r.recorded_by) || "Unknown"
          : "Unknown",
      };
    });
  } else if (config.source === "hvac") {
    const [{ data: logs }, { data: units }] = await Promise.all([
      supabaseAdmin
        .from("hvac_service_logs")
        .select("*")
        .order("service_date", { ascending: false })
        .limit(1500),
      supabaseAdmin.from("hvac_units").select("id, unit_code, unit_name"),
    ]);
    const unitMap = new Map((units || []).map((u) => [u.id, u]));
    rawRows = (logs || []).map((l) => {
      const unit = unitMap.get(l.unit_id);
      return {
        __property_id: l.property_id || "",
        __date: toDateStr(l.service_date || l.created_at),
        service_date: toDateStr(l.service_date),
        property_name: propertyMap.get(l.property_id) || "N/A",
        unit_code: unit?.unit_code || "",
        unit_name: unit?.unit_name || "Unknown",
        service_type: l.service_type || "",
        supply_temp_c: l.supply_temp_c ?? "",
        ambient_temp_c: l.ambient_temp_c ?? "",
        refrigerant_added_kg: l.refrigerant_added_kg ?? "",
        filter_condition: l.filter_condition || "",
        cost: Number(l.cost) || 0,
        performed_by:
          l.performed_by_name ||
          (l.performed_by_user_id ? profileMap.get(l.performed_by_user_id) : "") ||
          "Unknown",
        next_due_date: toDateStr(l.next_due_date),
        status: l.status || "",
      };
    });
  } else if (config.source === "projects") {
    const { data: projects } = await supabaseAdmin
      .from("projects")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000);
    rawRows = (projects || []).map((p) => ({
      __property_id: p.property_id || "",
      __date: toDateStr(p.start_date || p.created_at),
      project_code: p.project_code || "",
      project_name: p.project_name || "",
      property_name: p.property_id
        ? propertyMap.get(p.property_id) || "N/A"
        : "Company-Wide",
      category: p.category || "",
      manager_name: p.manager_id
        ? profileMap.get(p.manager_id) || "Unassigned"
        : "Unassigned",
      priority: p.priority || "",
      status: p.status || "",
      progress: Number(p.progress) || 0,
      budget: Number(p.budget) || 0,
      actual_cost: Number(p.actual_cost) || 0,
      start_date: toDateStr(p.start_date),
      target_end_date: toDateStr(p.target_end_date),
    }));
  } else if (config.source === "room_checklists") {
    const [{ data: checks }, { data: rooms }] = await Promise.all([
      supabaseAdmin
        .from("room_daily_checklists")
        .select("*")
        .order("check_date", { ascending: false })
        .limit(1500),
      supabaseAdmin.from("property_rooms").select("id, room_number, room_name"),
    ]);
    const roomMap = new Map((rooms || []).map((r) => [r.id, r]));
    rawRows = (checks || []).map((c) => {
      const room = roomMap.get(c.room_id);
      return {
        __property_id: c.property_id || "",
        __date: toDateStr(c.check_date),
        check_date: toDateStr(c.check_date),
        property_name: propertyMap.get(c.property_id) || "N/A",
        room_number: room?.room_number || "",
        room_name: room?.room_name || "",
        was_used: c.was_used ? "Yes" : "No",
        overall_status: c.overall_status || "",
        remarks: c.remarks || "",
        checked_by: c.checked_by
          ? profileMap.get(c.checked_by) || "Unknown"
          : "Unknown",
        resolution_notes: c.resolution_notes || "",
      };
    });
  } else if (config.source === "properties") {
    const { data: props } = await supabaseAdmin
      .from("properties")
      .select("*")
      .order("property_name", { ascending: true })
      .limit(500);
    rawRows = (props || []).map((p) => ({
      __property_id: p.id || "",
      __date: toDateStr(p.created_at),
      property_name: p.property_name || "",
      description: p.description || "",
      is_active: p.is_active ? "Active" : "Inactive",
      created_at: toDateStr(p.created_at),
    }));
  }

  // Filter
  const searchLower = (config.searchQuery || "").trim().toLowerCase();
  const filtered = rawRows.filter((row) => {
    if (config.propertyId && config.propertyId !== "all") {
      if (String(row.__property_id) !== config.propertyId) return false;
    }
    if (config.startDate && String(row.__date) < config.startDate) return false;
    if (config.endDate && String(row.__date) > config.endDate) return false;
    if (searchLower) {
      const matched = selectedCols.some((colKey) =>
        String(row[colKey] ?? "")
          .toLowerCase()
          .includes(searchLower)
      );
      if (!matched) return false;
    }
    return true;
  });

  // Sort
  const sortKey =
    config.sortBy && validColKeys.has(config.sortBy)
      ? config.sortBy
      : selectedCols[0];
  const dir = config.sortDir === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    if (typeof av === "number" && typeof bv === "number") {
      return (av - bv) * dir;
    }
    return String(av ?? "").localeCompare(String(bv ?? "")) * dir;
  });

  const maxRows = Math.min(Math.max(Number(config.limit) || 200, 10), 1000);
  const sliced = filtered.slice(0, maxRows).map((row) => {
    const clean: Record<string, string | number> = {};
    for (const colKey of selectedCols) {
      clean[colKey] = row[colKey] ?? "";
    }
    return clean;
  });

  return {
    rows: sliced,
    totalCount: filtered.length,
    generatedAt,
    generatedBy,
  };
}

export async function saveCustomReportPreset(input: {
  id?: string;
  name: string;
  config: CustomReportConfig;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const name = (input.name || "").trim();
  if (!name) return { error: "Preset name is required." };

  const supabaseAdmin = createAdminClient();
  const { data: existing } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", PRESETS_SETTING_KEY)
    .maybeSingle();

  const currentPresets: SavedCustomReportPreset[] = Array.isArray(existing?.value)
    ? (existing.value as SavedCustomReportPreset[])
    : [];

  const presetId = input.id || `preset_${Date.now()}`;
  const newPreset: SavedCustomReportPreset = {
    id: presetId,
    name,
    config: input.config,
    updatedAt: new Date().toISOString(),
  };

  const nextPresets = input.id
    ? currentPresets.map((p) => (p.id === input.id ? newPreset : p))
    : [newPreset, ...currentPresets];

  const { error } = await supabaseAdmin.from("app_settings").upsert(
    {
      key: PRESETS_SETTING_KEY,
      value: nextPresets,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) return { error: error.message };

  revalidatePath("/admin/reports/custom");
  return { success: true, presets: nextPresets, savedId: presetId };
}

export async function deleteCustomReportPreset(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { data: existing } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", PRESETS_SETTING_KEY)
    .maybeSingle();

  const currentPresets: SavedCustomReportPreset[] = Array.isArray(existing?.value)
    ? (existing.value as SavedCustomReportPreset[])
    : [];

  const nextPresets = currentPresets.filter((p) => p.id !== id);

  const { error } = await supabaseAdmin.from("app_settings").upsert(
    {
      key: PRESETS_SETTING_KEY,
      value: nextPresets,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) return { error: error.message };

  revalidatePath("/admin/reports/custom");
  return { success: true, presets: nextPresets };
}
