import { HvacDashboardClient } from "@/components/HvacDashboardClient";
import type {
  HvacPersonnelOption,
  HvacServiceLogItem,
  HvacServiceStatus,
  HvacServiceType,
  HvacType,
  HvacUnitItem,
  HvacUnitStatus,
} from "@/components/HvacUnitModal";
import { getUserPermissions, hasAnyPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminHvacPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasAnyPermission(userPerms, ["hvac.view", "hvac.manage"])) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view HVAC Management.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();

  const [
    { data: propertiesData },
    { data: unitsData },
    { data: logsData },
    { data: profilesData },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name, property_code")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("hvac_units")
      .select("*")
      .order("unit_code"),
    supabaseAdmin
      .from("hvac_service_logs")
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
  const rawUnits = unitsData || [];
  const rawLogs = logsData || [];
  const rawProfiles = profilesData || [];

  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const profileMap = new Map(
    rawProfiles.map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  // Aggregate log stats per unit
  const logStatsByUnit = new Map<
    string,
    { count: number; totalCost: number; totalRefrigerant: number }
  >();
  for (const l of rawLogs) {
    const prev = logStatsByUnit.get(l.unit_id) || {
      count: 0,
      totalCost: 0,
      totalRefrigerant: 0,
    };
    prev.count += 1;
    prev.totalCost += l.cost !== null && l.cost !== undefined ? Number(l.cost) : 0;
    prev.totalRefrigerant +=
      l.refrigerant_added_kg !== null && l.refrigerant_added_kg !== undefined
        ? Number(l.refrigerant_added_kg)
        : 0;
    logStatsByUnit.set(l.unit_id, prev);
  }

  const units: HvacUnitItem[] = rawUnits.map((u) => {
    const stats = logStatsByUnit.get(u.id) || {
      count: 0,
      totalCost: 0,
      totalRefrigerant: 0,
    };
    return {
      id: u.id,
      property_id: u.property_id,
      property_name: propertyMap.get(u.property_id) || "Unknown Property",
      equipment_id: u.equipment_id || null,
      unit_code: u.unit_code,
      unit_name: u.unit_name,
      location_room: u.location_room || null,
      hvac_type: (u.hvac_type || "Split Type") as HvacType,
      brand: u.brand || null,
      model: u.model || null,
      serial_number: u.serial_number || null,
      cooling_capacity: u.cooling_capacity || null,
      refrigerant_type: u.refrigerant_type || null,
      install_date: u.install_date || null,
      warranty_expiry: u.warranty_expiry || null,
      cleaning_interval_days: Number(u.cleaning_interval_days ?? 90),
      last_service_date: u.last_service_date || null,
      next_service_due: u.next_service_due || null,
      status: (u.status || "Operational") as HvacUnitStatus,
      notes: u.notes || null,
      service_count: stats.count,
      total_service_cost: stats.totalCost,
      total_refrigerant_kg: stats.totalRefrigerant,
    };
  });

  units.sort((a, b) => {
    const propCmp = a.property_name.localeCompare(b.property_name);
    if (propCmp !== 0) return propCmp;
    return a.unit_code.localeCompare(b.unit_code);
  });

  const unitMap = new Map(units.map((u) => [u.id, u]));

  const logs: HvacServiceLogItem[] = rawLogs.map((l) => {
    const unit = unitMap.get(l.unit_id);
    const internalName = l.performed_by_user_id
      ? profileMap.get(l.performed_by_user_id) || null
      : null;
    const technicianDisplay =
      [internalName, l.performed_by_name].filter(Boolean).join(" / ") ||
      "Unspecified";

    return {
      id: l.id,
      unit_id: l.unit_id,
      unit_code: unit?.unit_code || "—",
      unit_name: unit?.unit_name || "Unknown Unit",
      property_id: l.property_id,
      property_name: propertyMap.get(l.property_id) || "Unknown Property",
      service_type: l.service_type as HvacServiceType,
      service_date: l.service_date,
      next_due_date: l.next_due_date || null,
      supply_temp_c:
        l.supply_temp_c !== null && l.supply_temp_c !== undefined
          ? Number(l.supply_temp_c)
          : null,
      ambient_temp_c:
        l.ambient_temp_c !== null && l.ambient_temp_c !== undefined
          ? Number(l.ambient_temp_c)
          : null,
      refrigerant_added_kg:
        l.refrigerant_added_kg !== null && l.refrigerant_added_kg !== undefined
          ? Number(l.refrigerant_added_kg)
          : null,
      psi_reading: l.psi_reading || null,
      filter_condition: l.filter_condition || null,
      coil_condition: l.coil_condition || null,
      drain_line_status: l.drain_line_status || null,
      performed_by_user_id: l.performed_by_user_id || null,
      performed_by_name: l.performed_by_name || null,
      technician_display: technicianDisplay,
      cost: l.cost !== null && l.cost !== undefined ? Number(l.cost) : null,
      status: (l.status || "Completed") as HvacServiceStatus,
      findings: l.findings || null,
      photo_url: l.photo_url || null,
      created_at: l.created_at,
    };
  });

  const personnelOptions: HvacPersonnelOption[] = rawProfiles.map((p) => ({
    id: p.id,
    full_name: p.full_name || p.email || "Unknown",
  }));

  return (
    <HvacDashboardClient
      properties={properties}
      units={units}
      logs={logs}
      personnelOptions={personnelOptions}
    />
  );
}
