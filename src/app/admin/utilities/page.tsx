import { UtilitiesDashboardClient } from "@/components/UtilitiesDashboardClient";
import type { UtilityOutletSummary } from "@/components/LogUtilityReadingModal";
import type { UtilityReadingRecord } from "@/components/UtilityOutletHistoryModal";
import { getUserPermissions, hasAnyPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminUtilitiesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasAnyPermission(userPerms, ["utilities.view", "utilities.manage"])) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view Utilities.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();

  const [
    { data: propertiesData },
    { data: outletsData },
    { data: readingsData },
    { data: profilesData },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name, property_code")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("utility_outlets")
      .select("*")
      .order("property_id")
      .order("utility_type")
      .order("outlet_name"),
    supabaseAdmin
      .from("utility_readings")
      .select("*")
      .order("recorded_at", { ascending: false })
      .limit(1000),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const properties = propertiesData || [];
  const rawOutlets = outletsData || [];
  const rawReadings = readingsData || [];

  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  // Group readings by outlet (already ordered newest-first)
  const readingsByOutlet = new Map<string, typeof rawReadings>();
  for (const r of rawReadings) {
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

  const outlets: UtilityOutletSummary[] = rawOutlets.map((o) => {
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
    const latestChangePct = latest ? (readingChangePctMap.get(latest.id) ?? null) : null;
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
    const lastConsumption = latest
      ? Number(
          latest.consumption ??
            Number(latest.current_reading) - Number(latest.previous_reading)
        )
      : null;
    const lastActualConsumption = latest
      ? Number(
          latest.actual_consumption ??
            (Number(latest.current_reading) - Number(latest.previous_reading)) *
              Number(latest.multiplier ?? 1)
        )
      : null;

    return {
      id: o.id,
      property_id: o.property_id,
      property_name: propertyMap.get(o.property_id) || "Unknown Property",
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
      last_consumption: lastConsumption,
      last_actual_consumption: lastActualConsumption,
      total_consumption: totalConsumption,
      total_actual_consumption: totalActualConsumption,
      consumption_change_pct: latestChangePct,
      latest_occupancy_rate:
        latest && latest.occupancy_rate !== null && latest.occupancy_rate !== undefined
          ? Number(latest.occupancy_rate)
          : null,
      latest_photo_url: latestWithPhoto?.photo_url || null,
      reading_count: outletReadings.length,
    };
  });

  // Sort outlets nicely by property name, utility type, then outlet name
  outlets.sort((a, b) => {
    const propCmp = a.property_name.localeCompare(b.property_name);
    if (propCmp !== 0) return propCmp;
    const typeCmp = a.utility_type.localeCompare(b.utility_type);
    if (typeCmp !== 0) return typeCmp;
    return a.outlet_name.localeCompare(b.outlet_name);
  });

  const readings: UtilityReadingRecord[] = rawReadings.map((r) => {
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
      property_name: propertyMap.get(r.property_id) || "Unknown Property",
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
  });

  return (
    <UtilitiesDashboardClient
      properties={properties}
      outlets={outlets}
      readings={readings}
    />
  );
}
