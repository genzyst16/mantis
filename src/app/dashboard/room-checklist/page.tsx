import { redirect } from "next/navigation";
import { subDays, format } from "date-fns";
import { DashboardRoomChecklistClient } from "@/components/DashboardRoomChecklistClient";
import type {
  ChecklistEntryItem,
  ChecklistRoomItem,
  RoomChecklistRecord,
  RoomEquipmentBadge,
} from "@/components/RoomChecklistClient";
import type { RoomChecklistHistoryEntry } from "@/components/RoomChecklistHistoryModal";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DashboardRoomChecklistPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const supabaseAdmin = createAdminClient();

  // Strictly fetch only properties tagged to this personnel
  const { data: myPropertyLinks } = await supabaseAdmin
    .from("personnel_properties")
    .select("property_id")
    .eq("user_id", user.id);

  const taggedPropertyIds = Array.from(
    new Set((myPropertyLinks || []).map((l) => l.property_id).filter(Boolean))
  );

  if (taggedPropertyIds.length === 0) {
    return (
      <DashboardRoomChecklistClient
        properties={[]}
        rooms={[]}
        checklists={[]}
      />
    );
  }

  const sinceDate = format(subDays(new Date(), 60), "yyyy-MM-dd");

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
      .in("id", taggedPropertyIds)
      .order("property_name", { ascending: true }),
    supabaseAdmin
      .from("property_rooms")
      .select("id, property_id, room_number, room_name, floor, room_type, status")
      .in("property_id", taggedPropertyIds)
      .order("room_number", { ascending: true }),
    supabaseAdmin
      .from("equipment")
      .select("id, room_id, equipment_code, equipment_name")
      .in("property_id", taggedPropertyIds)
      .not("room_id", "is", null)
      .neq("status", "Archived"),
    supabaseAdmin
      .from("room_daily_checklists")
      .select("*")
      .in("property_id", taggedPropertyIds)
      .gte("check_date", sinceDate)
      .order("check_date", { ascending: false }),
    supabaseAdmin
      .from("room_checklist_history")
      .select("*")
      .in("property_id", taggedPropertyIds)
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
  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const equipmentByRoom = new Map<string, RoomEquipmentBadge[]>();
  for (const eq of equipmentData || []) {
    if (!eq.room_id) continue;
    const arr = equipmentByRoom.get(eq.room_id) || [];
    arr.push({
      id: eq.id,
      equipment_code: eq.equipment_code,
      equipment_name: eq.equipment_name,
    });
    equipmentByRoom.set(eq.room_id, arr);
  }

  const rooms: ChecklistRoomItem[] = (roomsData || [])
    .filter((r) => propertyMap.has(r.property_id))
    .map((r) => ({
      id: r.id,
      property_id: r.property_id,
      property_name: propertyMap.get(r.property_id) || "Unknown",
      room_number: r.room_number,
      room_name: r.room_name || null,
      floor: r.floor || null,
      room_type: r.room_type || "Guest Room",
      status: r.status || "Active",
      equipment: equipmentByRoom.get(r.id) || [],
    }));

  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const checklists: RoomChecklistRecord[] = (checklistsData || [])
    .filter((c) => propertyMap.has(c.property_id))
    .map((c) => {
      const room = roomMap.get(c.room_id);
      return {
        id: c.id,
        room_id: c.room_id,
        room_number: room?.room_number || "—",
        room_name: room?.room_name || null,
        property_id: c.property_id,
        property_name: propertyMap.get(c.property_id) || "Unknown",
        check_date: c.check_date,
        was_used: Boolean(c.was_used),
        overall_status: c.overall_status as RoomChecklistRecord["overall_status"],
        checklist_items_json: (Array.isArray(c.checklist_items_json)
          ? c.checklist_items_json
          : []) as ChecklistEntryItem[],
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

  const history: RoomChecklistHistoryEntry[] = (historyData || [])
    .filter((h) => propertyMap.has(h.property_id))
    .map((h) => ({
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

  return (
    <DashboardRoomChecklistClient
      properties={properties}
      rooms={rooms}
      checklists={checklists}
      history={history}
      inspectionItems={inspectionItems}
    />
  );
}
