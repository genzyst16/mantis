import { createAdminClient, createClient } from "@/lib/supabase/server";
import { EquipmentRegistryClient } from "@/components/EquipmentRegistryClient";
import { getUserPermissions, hasPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function AdminEquipmentPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  const canCreate = hasPermission(userPerms, "equipment.create");
  const canEdit = hasPermission(userPerms, "equipment.edit");
  const canDelete = hasPermission(userPerms, "equipment.delete");

  const supabaseAdmin = createAdminClient();

  const [
    { data: equipmentList },
    { data: properties },
    { data: categories },
    { data: rooms },
  ] = await Promise.all([
    supabase
      .from("equipment")
      .select(
        "*, properties(property_name), maintenance_areas(area_name), property_rooms(room_number, room_name)"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("properties")
      .select("id, property_name, property_code")
      .order("property_name"),
    supabase.from("equipment_categories").select("id, name").order("name"),
    supabaseAdmin
      .from("property_rooms")
      .select("id, property_id, room_number, room_name")
      .order("room_number"),
  ]);

  return (
    <EquipmentRegistryClient
      equipmentList={equipmentList || []}
      properties={properties || []}
      categories={categories || []}
      rooms={rooms || []}
      canCreate={canCreate}
      canEdit={canEdit}
      canDelete={canDelete}
    />
  );
}
