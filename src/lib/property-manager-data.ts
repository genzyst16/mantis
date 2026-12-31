import { format } from "date-fns";
import type {
  ManagedProperty,
  ManagerEquipmentItem,
  ManagerHvacItem,
  ManagerOption,
  ManagerRoomChecklistItem,
  ManagerTaskItem,
} from "@/components/PropertyManagerPortalClient";
import type {
  JobOrderHistoryEntry,
  JobOrderSummary,
} from "@/components/JobOrderHistoryModal";
import type { UtilityOutletSummary } from "@/components/LogUtilityReadingModal";
import type { TaskHistoryEntry } from "@/components/TaskHistoryModal";
import type { UtilityReadingRecord } from "@/components/UtilityOutletHistoryModal";
import { createAdminClient } from "@/lib/supabase/server";

export interface PropertyManagerData {
  managerName: string;
  todayLabel: string;
  properties: ManagedProperty[];
  jobOrders: JobOrderSummary[];
  jobOrderHistory: Record<string, JobOrderHistoryEntry[]>;
  jobOrderCategories: ManagerOption[];
  tasks: ManagerTaskItem[];
  taskHistory: Record<string, TaskHistoryEntry[]>;
  roomChecklist: ManagerRoomChecklistItem[];
  equipment: ManagerEquipmentItem[];
  hvacUnits: ManagerHvacItem[];
  utilityOutlets: UtilityOutletSummary[];
  utilityReadings: UtilityReadingRecord[];
  personnel: { id: string; full_name?: string; email?: string }[];
}

export async function loadPropertyManagerData(user: {
  id: string;
  email?: string | null;
}): Promise<PropertyManagerData> {
  const supabaseAdmin = createAdminClient();
  const todayIso = new Date().toISOString().split("T")[0];
  const todayLabel = format(new Date(), "MMM d, yyyy");

  const [{ data: myProfile }, { data: myPropertyLinks }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, email, is_super_admin, access_level")
      .eq("id", user.id)
      .single(),
    supabaseAdmin
      .from("personnel_properties")
      .select("property_id")
      .eq("user_id", user.id),
  ]);

  const managerName =
    myProfile?.full_name || myProfile?.email || user.email || "Property Manager";
  const assignedPropertyIds = (myPropertyLinks || [])
    .map((l) => l.property_id)
    .filter(Boolean);

  let scopedProperties: ManagedProperty[] = [];
  if (assignedPropertyIds.length > 0) {
    const { data } = await supabaseAdmin
      .from("properties")
      .select("id, property_name, property_code")
      .eq("is_active", true)
      .in("id", assignedPropertyIds)
      .order("property_name", { ascending: true });
    scopedProperties = data || [];
  } else if (
    myProfile?.is_super_admin ||
    myProfile?.access_level === "admin" ||
    myProfile?.access_level === "both"
  ) {
    const { data } = await supabaseAdmin
      .from("properties")
      .select("id, property_name, property_code")
      .eq("is_active", true)
      .order("property_name", { ascending: true });
    scopedProperties = data || [];
  }

  const scopedPropertyIds = scopedProperties.map((p) => p.id);

  if (scopedPropertyIds.length === 0) {
    return {
      managerName,
      todayLabel,
      properties: [],
      jobOrders: [],
      jobOrderHistory: {},
      jobOrderCategories: [],
      tasks: [],
      taskHistory: {},
      roomChecklist: [],
      equipment: [],
      hvacUnits: [],
      utilityOutlets: [],
      utilityReadings: [],
      personnel: [],
    };
  }

  const [
    { data: rawJobOrders },
    { data: rawJobOrderCategories },
    { data: rawTasks },
    { data: rawRooms },
    { data: rawTodayChecklists },
    { data: rawEquipment },
    { data: rawHvac },
    { data: rawOutlets },
    { data: rawReadings },
    { data: rawProfiles },
  ] = await Promise.all([
    supabaseAdmin
      .from("job_orders")
      .select("*")
      .in("property_id", scopedPropertyIds)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("job_order_categories")
      .select("id, name, is_active")
      .order("name", { ascending: true }),
    supabaseAdmin
      .from("corrective_actions")
      .select(
        "id, property_id, finding_description, severity, status, due_date, created_by, assigned_user_id"
      )
      .in("property_id", scopedPropertyIds)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("property_rooms")
      .select("id, property_id, room_number, room_name, floor, room_type, status")
      .in("property_id", scopedPropertyIds)
      .order("room_number", { ascending: true }),
    supabaseAdmin
      .from("room_daily_checklists")
      .select("room_id, property_id, was_used, overall_status, checked_by, remarks")
      .in("property_id", scopedPropertyIds)
      .eq("check_date", todayIso),
    supabaseAdmin
      .from("equipment")
      .select(
        "id, property_id, room_id, equipment_code, equipment_name, equipment_category, status, load_capacity"
      )
      .in("property_id", scopedPropertyIds)
      .neq("status", "Archived")
      .order("equipment_name", { ascending: true }),
    supabaseAdmin
      .from("hvac_units")
      .select(
        "id, property_id, unit_code, unit_name, location_room, hvac_type, cooling_capacity, next_service_due, status"
      )
      .in("property_id", scopedPropertyIds)
      .order("unit_code", { ascending: true }),
    supabaseAdmin
      .from("utility_outlets")
      .select("*")
      .in("property_id", scopedPropertyIds)
      .order("outlet_name", { ascending: true }),
    supabaseAdmin
      .from("utility_readings")
      .select("*")
      .in("property_id", scopedPropertyIds)
      .order("recorded_at", { ascending: false })
      .limit(1000),
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, email")
      .order("full_name", { ascending: true }),
  ]);

  const jobOrderIds = (rawJobOrders || []).map((j) => j.id);
  const taskIds = (rawTasks || []).map((t) => t.id);

  const [rawJobOrderHistoryRes, rawTaskHistoryRes] = await Promise.all([
    jobOrderIds.length > 0
      ? supabaseAdmin
          .from("job_order_history")
          .select("*")
          .in("job_order_id", jobOrderIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as any[] }),
    taskIds.length > 0
      ? supabaseAdmin
          .from("task_history")
          .select("*")
          .in("task_id", taskIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const propertyMap = new Map(
    scopedProperties.map((p) => [p.id, p.property_name])
  );
  const profileMap = new Map(
    (rawProfiles || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );
  const categoryMap = new Map(
    (rawJobOrderCategories || []).map((c) => [c.id, c.name])
  );
  const roomMap = new Map(
    (rawRooms || []).map((r) => [
      r.id,
      r.room_name ? `${r.room_number} (${r.room_name})` : r.room_number,
    ])
  );
  const checklistByRoom = new Map(
    (rawTodayChecklists || []).map((c) => [c.room_id, c])
  );

  // Job Orders & history
  const jobOrders: JobOrderSummary[] = (rawJobOrders || []).map((jo) => ({
    id: jo.id,
    reference_number: jo.reference_number,
    title: jo.title,
    description: jo.description || null,
    category_id: jo.category_id || null,
    category_name: jo.category_id
      ? categoryMap.get(jo.category_id) || "Unknown"
      : null,
    property_id: jo.property_id || null,
    property_name: jo.property_id
      ? propertyMap.get(jo.property_id) || "Unknown"
      : null,
    location_area: jo.location_area || null,
    priority: jo.priority,
    status: jo.status,
    requested_by: jo.requested_by,
    requestor_name: profileMap.get(jo.requested_by) || "Unknown",
    assigned_to: jo.assigned_to || null,
    assignee_name: jo.assigned_to
      ? profileMap.get(jo.assigned_to) || "Unknown"
      : null,
    due_date: jo.due_date || null,
    completed_at: jo.completed_at || null,
    resolution_notes: jo.resolution_notes || null,
    attachment_urls: Array.isArray(jo.attachment_urls) ? jo.attachment_urls : [],
    created_at: jo.created_at,
  }));

  const jobOrderHistory: Record<string, JobOrderHistoryEntry[]> = {};
  for (const h of rawJobOrderHistoryRes.data || []) {
    const entry: JobOrderHistoryEntry = {
      id: h.id,
      job_order_id: h.job_order_id,
      event_type: h.event_type,
      summary: h.summary,
      details: h.details || null,
      actor_id: h.actor_id || null,
      actor_name: h.actor_id
        ? profileMap.get(h.actor_id) || "Unknown"
        : "System",
      created_at: h.created_at,
    };
    if (!jobOrderHistory[h.job_order_id]) {
      jobOrderHistory[h.job_order_id] = [];
    }
    jobOrderHistory[h.job_order_id].push(entry);
  }

  // Tasks & history
  const tasks: ManagerTaskItem[] = (rawTasks || []).map((t) => ({
    id: t.id,
    property_id: t.property_id || null,
    property_name: t.property_id
      ? propertyMap.get(t.property_id) || "Unknown"
      : null,
    finding_description: t.finding_description,
    severity: t.severity,
    status: t.status || "Unassigned",
    due_date: t.due_date || null,
    created_by_name: t.created_by
      ? profileMap.get(t.created_by) || "Unknown"
      : "System",
    assigned_to_name: t.assigned_user_id
      ? profileMap.get(t.assigned_user_id) || "Unknown"
      : null,
  }));

  const taskHistory: Record<string, TaskHistoryEntry[]> = {};
  for (const h of rawTaskHistoryRes.data || []) {
    const entry: TaskHistoryEntry = {
      id: h.id,
      task_id: h.task_id,
      event_type: h.event_type,
      summary: h.summary,
      details: h.details || null,
      actor_id: h.actor_id || null,
      actor_name: h.actor_id
        ? profileMap.get(h.actor_id) || "Unknown"
        : "System",
      created_at: h.created_at,
    };
    if (!taskHistory[h.task_id]) {
      taskHistory[h.task_id] = [];
    }
    taskHistory[h.task_id].push(entry);
  }

  // Room Checklist
  const roomChecklist: ManagerRoomChecklistItem[] = (rawRooms || []).map((r) => {
    const chk = checklistByRoom.get(r.id);
    return {
      id: r.id,
      property_id: r.property_id,
      property_name: propertyMap.get(r.property_id) || "Unknown",
      room_number: r.room_number,
      room_name: r.room_name || null,
      floor: r.floor || null,
      room_type: r.room_type || "Guest Room",
      room_status: r.status || "Active",
      was_used: chk ? Boolean(chk.was_used) : null,
      overall_status: chk?.overall_status || null,
      checked_by_name: chk?.checked_by
        ? profileMap.get(chk.checked_by) || "Unknown"
        : null,
      remarks: chk?.remarks || null,
    };
  });

  // Equipment & HVAC
  const equipment: ManagerEquipmentItem[] = (rawEquipment || []).map((eq) => ({
    id: eq.id,
    property_id: eq.property_id,
    property_name: propertyMap.get(eq.property_id) || "Unknown",
    equipment_code: eq.equipment_code,
    equipment_name: eq.equipment_name,
    equipment_category: eq.equipment_category,
    room_label: eq.room_id ? roomMap.get(eq.room_id) || null : null,
    status: eq.status || "Active",
    load_capacity: eq.load_capacity || null,
  }));

  const hvacUnits: ManagerHvacItem[] = (rawHvac || []).map((h) => ({
    id: h.id,
    property_id: h.property_id,
    property_name: propertyMap.get(h.property_id) || "Unknown",
    unit_code: h.unit_code,
    unit_name: h.unit_name,
    location_room: h.location_room || null,
    hvac_type: h.hvac_type,
    cooling_capacity: h.cooling_capacity || null,
    next_service_due: h.next_service_due || null,
    status: h.status || "Operational",
  }));

  // Utilities
  const readingsByOutlet = new Map<string, any[]>();
  for (const r of rawReadings || []) {
    const arr = readingsByOutlet.get(r.outlet_id) || [];
    arr.push(r);
    readingsByOutlet.set(r.outlet_id, arr);
  }

  const outletMetaMap = new Map<
    string,
    { outlet_name: string; utility_type: "electricity" | "water"; unit: string }
  >();
  const readingChangePctMap = new Map<string, number | null>();

  const getActualConsumption = (r: any) =>
    Number(
      r.actual_consumption ??
        (Number(r.current_reading) - Number(r.previous_reading)) *
          Number(r.multiplier ?? 1)
    );

  const calcChangePct = (current: number, previous: number): number | null =>
    previous !== 0 ? ((current - previous) / previous) * 100 : null;

  const utilityOutlets: UtilityOutletSummary[] = (rawOutlets || []).map((o) => {
    const utilityType: "electricity" | "water" =
      o.utility_type === "water" ? "water" : "electricity";
    const unit = o.unit || (utilityType === "electricity" ? "kWh" : "m³");
    outletMetaMap.set(o.id, {
      outlet_name: o.outlet_name,
      utility_type: utilityType,
      unit,
    });

    const outletReadings = readingsByOutlet.get(o.id) || [];
    for (let i = 0; i < outletReadings.length; i++) {
      const currActual = getActualConsumption(outletReadings[i]);
      const prevReading = outletReadings[i + 1];
      readingChangePctMap.set(
        outletReadings[i].id,
        prevReading
          ? calcChangePct(currActual, getActualConsumption(prevReading))
          : null
      );
    }

    const latest = outletReadings[0] || null;
    const latestChangePct = latest
      ? (readingChangePctMap.get(latest.id) ?? null)
      : null;
    const latestWithPhoto = outletReadings.find((r) => !!r.photo_url) || null;
    const startingReading = Number(o.starting_reading ?? 0);
    const totalConsumption = outletReadings.reduce(
      (sum, r) =>
        sum +
        Number(
          r.consumption ?? Number(r.current_reading) - Number(r.previous_reading)
        ),
      0
    );
    const totalActualConsumption = outletReadings.reduce(
      (sum, r) =>
        sum +
        Number(
          r.actual_consumption ??
            (Number(r.current_reading) - Number(r.previous_reading)) *
              Number(r.multiplier ?? 1)
        ),
      0
    );

    return {
      id: o.id,
      property_id: o.property_id,
      property_name: propertyMap.get(o.property_id) || "Unknown",
      utility_type: utilityType,
      outlet_name: o.outlet_name,
      meter_number: o.meter_number || null,
      unit,
      reading_frequency: o.reading_frequency === "weekly" ? "weekly" : "daily",
      starting_reading: startingReading,
      is_three_phase: Boolean(o.is_three_phase),
      multiplier: Number(o.multiplier ?? 1),
      is_active: Boolean(o.is_active),
      latest_reading: latest ? Number(latest.current_reading) : null,
      latest_recorded_at: latest ? latest.recorded_at : null,
      last_consumption: latest
        ? Number(
            latest.consumption ??
              Number(latest.current_reading) - Number(latest.previous_reading)
          )
        : null,
      last_actual_consumption: latest
        ? Number(
            latest.actual_consumption ??
              (Number(latest.current_reading) - Number(latest.previous_reading)) *
                Number(latest.multiplier ?? 1)
          )
        : null,
      total_consumption: totalConsumption,
      total_actual_consumption: totalActualConsumption,
      consumption_change_pct: latestChangePct,
      latest_occupancy_rate:
        latest &&
        latest.occupancy_rate !== null &&
        latest.occupancy_rate !== undefined
          ? Number(latest.occupancy_rate)
          : null,
      latest_photo_url: latestWithPhoto?.photo_url || null,
      reading_count: outletReadings.length,
    };
  });

  const utilityReadings: UtilityReadingRecord[] = (rawReadings || []).map(
    (r) => {
      const meta = outletMetaMap.get(r.outlet_id);
      const prev = Number(r.previous_reading ?? 0);
      const curr = Number(r.current_reading ?? 0);
      const multiplier = Number(r.multiplier ?? 1);
      const consumption = Number(r.consumption ?? curr - prev);
      const actualConsumption = Number(
        r.actual_consumption ?? consumption * multiplier
      );
      return {
        id: r.id,
        outlet_id: r.outlet_id,
        property_id: r.property_id,
        property_name: propertyMap.get(r.property_id) || "Unknown",
        outlet_name: meta?.outlet_name || "Unknown Outlet",
        utility_type: meta?.utility_type || "electricity",
        unit: meta?.unit || "kWh",
        previous_reading: prev,
        current_reading: curr,
        consumption,
        multiplier,
        actual_consumption: actualConsumption,
        consumption_change_pct: readingChangePctMap.get(r.id) ?? null,
        occupancy_rate:
          r.occupancy_rate !== null && r.occupancy_rate !== undefined
            ? Number(r.occupancy_rate)
            : null,
        photo_url: r.photo_url || null,
        notes: r.notes || null,
        recorded_by_name: r.recorded_by
          ? profileMap.get(r.recorded_by) || "Unknown"
          : "Unknown",
        recorded_at: r.recorded_at,
      };
    }
  );

  return {
    managerName,
    todayLabel,
    properties: scopedProperties,
    jobOrders,
    jobOrderHistory,
    jobOrderCategories: (rawJobOrderCategories || [])
      .filter((c) => c.is_active !== false)
      .map((c) => ({ id: c.id, label: c.name })),
    tasks,
    taskHistory,
    roomChecklist,
    equipment,
    hvacUnits,
    utilityOutlets,
    utilityReadings,
    personnel: rawProfiles || [],
  };
}
