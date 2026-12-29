import { format } from "date-fns";
import {
  RoomChecklistClient,
  type ChecklistEntryItem,
  type ChecklistRoomItem,
  type RoomChecklistRecord,
  type RoomEquipmentBadge,
} from "@/components/RoomChecklistClient";
import type { RoomChecklistHistoryEntry } from "@/components/RoomChecklistHistoryModal";
import { getUserPermissions, hasAnyPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminRoomChecklistPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (
    !hasAnyPermission(userPerms, [
      "room_checklist.view",
      "room_checklist.manage",
    ])
  ) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view Room Checklists.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();

  const [
    { data: propertiesData },
    { data: roomsData },
    { data: equipmentData },
    { data: checklistsData },
    { data: historyData },
    { data: inspectionItemsData },
    { data: profilesData },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("property_rooms")
      .select("id, property_id, room_number, room_name, floor, room_type, status")
      .neq("status", "Inactive")
      .order("room_number"),
    supabaseAdmin
      .from("equipment")
      .select("id, equipment_code, equipment_name, room_id")
      .not("room_id", "is", null)
      .order("equipment_code"),
    supabaseAdmin
      .from("room_daily_checklists")
      .select("*")
      .order("check_date", { ascending: false })
      .order("checked_at", { ascending: false })
      .limit(1000),
    supabaseAdmin
      .from("room_checklist_history")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabaseAdmin
      .from("room_inspection_items")
      .select("item_key, label")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("label", { ascending: true }),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const properties = propertiesData || [];
  const rawRooms = roomsData || [];
  const rawEquipment = equipmentData || [];
  const rawChecklists = checklistsData || [];

  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const equipmentByRoom = new Map<string, RoomEquipmentBadge[]>();
  for (const eq of rawEquipment) {
    if (!eq.room_id) continue;
    const arr = equipmentByRoom.get(eq.room_id) || [];
    arr.push({
      id: eq.id,
      equipment_code: eq.equipment_code,
      equipment_name: eq.equipment_name,
    });
    equipmentByRoom.set(eq.room_id, arr);
  }

  const rooms: ChecklistRoomItem[] = rawRooms.map((r) => ({
    id: r.id,
    property_id: r.property_id,
    property_name: propertyMap.get(r.property_id) || "Unknown Property",
    room_number: r.room_number,
    room_name: r.room_name || null,
    floor: r.floor || null,
    room_type: r.room_type || "Guest Room",
    status: r.status || "Active",
    equipment: equipmentByRoom.get(r.id) || [],
  }));

  rooms.sort((a, b) => {
    const propCmp = a.property_name.localeCompare(b.property_name);
    if (propCmp !== 0) return propCmp;
    return a.room_number.localeCompare(b.room_number, undefined, { numeric: true });
  });

  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const checklists: RoomChecklistRecord[] = rawChecklists.map((c) => {
    const room = roomMap.get(c.room_id);
    return {
      id: c.id,
      room_id: c.room_id,
      room_number: room?.room_number || "—",
      room_name: room?.room_name || null,
      property_id: c.property_id,
      property_name: propertyMap.get(c.property_id) || "Unknown Property",
      check_date: c.check_date,
      was_used: Boolean(c.was_used),
      overall_status: (c.overall_status ||
        "Passed") as RoomChecklistRecord["overall_status"],
      checklist_items_json: Array.isArray(c.checklist_items_json)
        ? (c.checklist_items_json as ChecklistEntryItem[])
        : [],
      remarks: c.remarks || null,
      photo_url: c.photo_url || null,
      checked_by_name: c.checked_by
        ? profileMap.get(c.checked_by) || "Unknown"
        : "Unknown",
      checked_at: c.checked_at,
      resolved_at: c.resolved_at || null,
      resolved_by_name: c.resolved_by
        ? profileMap.get(c.resolved_by) || "Unknown"
        : null,
      resolution_notes: c.resolution_notes || null,
    };
  });

  const history: RoomChecklistHistoryEntry[] = (historyData || []).map((h) => ({
    id: h.id,
    room_id: h.room_id,
    property_id: h.property_id,
    check_date: h.check_date,
    event_type: h.event_type,
    summary: h.summary,
    details: h.details || null,
    actor_id: h.actor_id || null,
    actor_name: h.actor_id
      ? profileMap.get(h.actor_id) || "Unknown"
      : "System",
    created_at: h.created_at,
  }));

  const inspectionItems = (inspectionItemsData || []).map((i) => ({
    key: i.item_key,
    label: i.label,
  }));

  const initialDate = format(new Date(), "yyyy-MM-dd");

  return (
    <RoomChecklistClient
      properties={properties}
      rooms={rooms}
      checklists={checklists}
      history={history}
      inspectionItems={inspectionItems}
      initialDate={initialDate}
    />
  );
}
