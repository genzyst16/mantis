import {
  ReportsInsightsClient,
  type InsightsEquipment,
  type InsightsInspection,
  type InsightsJobOrder,
  type InsightsMaintenanceLog,
  type InsightsProject,
  type InsightsProperty,
  type InsightsRoomCheck,
  type InsightsTask,
  type InsightsUtilityReading,
} from "@/components/ReportsInsightsClient";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ReportsInsightsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const supabaseAdmin = createAdminClient();

  const [
    { data: rawProperties },
    { data: rawInspections },
    { data: rawTasks },
    { data: rawJobOrders },
    { data: rawEquipment },
    { data: rawMaintenanceLogs },
    { data: rawUtilityOutlets },
    { data: rawUtilityReadings },
    { data: rawProjects },
    { data: rawRoomChecks },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name", { ascending: true }),
    supabaseAdmin
      .from("inspection_reports")
      .select("id, property_id, verification_status, created_at")
      .order("created_at", { ascending: false })
      .limit(1500),
    supabaseAdmin
      .from("corrective_actions")
      .select("id, property_id, status, severity, created_at")
      .order("created_at", { ascending: false })
      .limit(1500),
    supabaseAdmin
      .from("job_orders")
      .select("id, property_id, status, priority, created_at")
      .order("created_at", { ascending: false })
      .limit(1500),
    supabaseAdmin
      .from("equipment")
      .select("id, property_id, equipment_category, status")
      .limit(1500),
    supabaseAdmin
      .from("equipment_maintenance_logs")
      .select("id, property_id, record_type, cost, service_date, created_at")
      .order("created_at", { ascending: false })
      .limit(1500),
    supabaseAdmin.from("utility_outlets").select("id, utility_type"),
    supabaseAdmin
      .from("utility_readings")
      .select(
        "id, outlet_id, property_id, actual_consumption, consumption, recorded_at"
      )
      .order("recorded_at", { ascending: false })
      .limit(2000),
    supabaseAdmin
      .from("projects")
      .select(
        "id, property_id, project_name, status, budget, actual_cost, progress"
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabaseAdmin
      .from("room_daily_checklists")
      .select("id, property_id, check_date, overall_status")
      .order("check_date", { ascending: false })
      .limit(1500),
  ]);

  const outletTypeMap = new Map(
    (rawUtilityOutlets || []).map((o) => [o.id, o.utility_type || ""])
  );

  const properties: InsightsProperty[] = (rawProperties || []).map((p) => ({
    id: p.id,
    property_name: p.property_name,
  }));

  const inspections: InsightsInspection[] = (rawInspections || []).map((r) => ({
    id: r.id,
    property_id: r.property_id || null,
    verification_status: r.verification_status || "Unknown",
    created_at: r.created_at,
  }));

  const tasks: InsightsTask[] = (rawTasks || []).map((t) => ({
    id: t.id,
    property_id: t.property_id || null,
    status: t.status || "Unknown",
    severity: t.severity || null,
    created_at: t.created_at,
  }));

  const jobOrders: InsightsJobOrder[] = (rawJobOrders || []).map((j) => ({
    id: j.id,
    property_id: j.property_id || null,
    status: j.status || "Unknown",
    priority: j.priority || null,
    created_at: j.created_at,
  }));

  const equipment: InsightsEquipment[] = (rawEquipment || []).map((e) => ({
    id: e.id,
    property_id: e.property_id || null,
    equipment_category: e.equipment_category || null,
    status: e.status || null,
  }));

  const maintenanceLogs: InsightsMaintenanceLog[] = (
    rawMaintenanceLogs || []
  ).map((m) => ({
    id: m.id,
    property_id: m.property_id || null,
    record_type: m.record_type || null,
    cost: Number(m.cost) || 0,
    service_date: m.service_date || null,
    created_at: m.created_at,
  }));

  const utilityReadings: InsightsUtilityReading[] = (
    rawUtilityReadings || []
  ).map((u) => ({
    id: u.id,
    property_id: u.property_id || null,
    utility_type: outletTypeMap.get(u.outlet_id) || "",
    actual_consumption: Number(u.actual_consumption ?? u.consumption ?? 0) || 0,
    recorded_at: u.recorded_at,
  }));

  const projects: InsightsProject[] = (rawProjects || []).map((p) => ({
    id: p.id,
    property_id: p.property_id || null,
    project_name: p.project_name || "Untitled Project",
    status: p.status || "Planning",
    budget: Number(p.budget) || 0,
    actual_cost: Number(p.actual_cost) || 0,
    progress: Number(p.progress) || 0,
  }));

  const roomChecks: InsightsRoomCheck[] = (rawRoomChecks || []).map((rc) => ({
    id: rc.id,
    property_id: rc.property_id || null,
    check_date: rc.check_date,
    overall_status: rc.overall_status || "OK",
  }));

  return (
    <ReportsInsightsClient
      properties={properties}
      inspections={inspections}
      tasks={tasks}
      jobOrders={jobOrders}
      equipment={equipment}
      maintenanceLogs={maintenanceLogs}
      utilityReadings={utilityReadings}
      projects={projects}
      roomChecks={roomChecks}
    />
  );
}
