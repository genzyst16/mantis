import { RepairsMaintenanceDashboardClient } from "@/components/RepairsMaintenanceDashboardClient";
import type {
  MaintenanceLogItem,
  MaintenanceRecordType,
  MaintenanceStatus,
  PersonnelOption,
} from "@/components/MaintenanceLogModal";
import { getUserPermissions, hasAnyPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminRepairsMaintenancePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasAnyPermission(userPerms, ["repairs.view", "repairs.manage"])) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view Repairs &amp; Maintenance.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();

  const [
    { data: propertiesData },
    { data: equipmentData },
    { data: logsData },
    { data: profilesData },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("equipment")
      .select("id, equipment_code, equipment_name, equipment_category, property_id, status")
      .order("equipment_name"),
    supabaseAdmin
      .from("equipment_maintenance_logs")
      .select("*")
      .order("service_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, email")
      .order("full_name"),
  ]);

  const properties = propertiesData || [];
  const rawEquipment = equipmentData || [];
  const rawLogs = logsData || [];
  const rawProfiles = profilesData || [];

  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const profileMap = new Map(
    rawProfiles.map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const equipmentList = rawEquipment.map((eq) => ({
    id: eq.id,
    equipment_code: eq.equipment_code,
    equipment_name: eq.equipment_name,
    equipment_category: eq.equipment_category || null,
    property_id: eq.property_id || null,
    property_name: eq.property_id
      ? propertyMap.get(eq.property_id) || "Unknown Property"
      : "Unassigned",
    status: eq.status || null,
  }));

  const equipmentMap = new Map(equipmentList.map((eq) => [eq.id, eq]));

  const personnelOptions: PersonnelOption[] = rawProfiles.map((p) => ({
    id: p.id,
    full_name: p.full_name || p.email || "Unknown",
  }));

  const logs: MaintenanceLogItem[] = rawLogs.map((l) => {
    const eq = equipmentMap.get(l.equipment_id);
    const propId = l.property_id || eq?.property_id || null;
    const internalName = l.performed_by_user_id
      ? profileMap.get(l.performed_by_user_id) || null
      : null;
    const technicianDisplay =
      [internalName, l.performed_by_name].filter(Boolean).join(" / ") ||
      "Unspecified";

    return {
      id: l.id,
      equipment_id: l.equipment_id,
      equipment_code: eq?.equipment_code || "—",
      equipment_name: eq?.equipment_name || "Unknown Equipment",
      property_id: propId,
      property_name: propId
        ? propertyMap.get(propId) || "Unknown Property"
        : "Unassigned",
      record_type: (l.record_type || "repair") as MaintenanceRecordType,
      title: l.title,
      description: l.description || null,
      parts_used: l.parts_used || null,
      cost: l.cost !== null && l.cost !== undefined ? Number(l.cost) : null,
      performed_by_user_id: l.performed_by_user_id || null,
      performed_by_name: l.performed_by_name || null,
      technician_display: technicianDisplay,
      status: (l.status || "Completed") as MaintenanceStatus,
      service_date: l.service_date,
      next_due_date: l.next_due_date || null,
      photo_url: l.photo_url || null,
      created_at: l.created_at,
    };
  });

  return (
    <RepairsMaintenanceDashboardClient
      properties={properties}
      equipmentList={equipmentList}
      logs={logs}
      personnelOptions={personnelOptions}
    />
  );
}
