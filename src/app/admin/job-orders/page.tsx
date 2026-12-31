import { JobOrdersAdminClient } from "@/components/JobOrdersAdminClient";
import type {
  JobOrderHistoryEntry,
  JobOrderSummary,
} from "@/components/JobOrderHistoryModal";
import { getUserPermissions, hasAnyPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminJobOrdersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasAnyPermission(userPerms, ["job_orders.view", "job_orders.manage"])) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view Job Orders.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();

  const [
    { data: rawJobOrders },
    { data: rawHistory },
    { data: rawCategories },
    { data: rawProperties },
    { data: rawProfiles },
  ] = await Promise.all([
    supabaseAdmin
      .from("job_orders")
      .select("*")
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("job_order_history")
      .select("*")
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("job_order_categories")
      .select("id, name, is_active")
      .order("name", { ascending: true }),
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name", { ascending: true }),
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, email")
      .order("full_name", { ascending: true }),
  ]);

  const categoryMap = new Map(
    (rawCategories || []).map((c) => [c.id, c.name])
  );
  const propertyMap = new Map(
    (rawProperties || []).map((p) => [p.id, p.property_name])
  );
  const profileMap = new Map(
    (rawProfiles || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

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

  const historyByJobOrder: Record<string, JobOrderHistoryEntry[]> = {};
  for (const h of rawHistory || []) {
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
    if (!historyByJobOrder[h.job_order_id]) {
      historyByJobOrder[h.job_order_id] = [];
    }
    historyByJobOrder[h.job_order_id].push(entry);
  }

  return (
    <JobOrdersAdminClient
      jobOrders={jobOrders}
      historyByJobOrder={historyByJobOrder}
      categories={(rawCategories || []).map((c) => ({
        id: c.id,
        label: c.name,
        is_active: Boolean(c.is_active),
      }))}
      properties={(rawProperties || []).map((p) => ({
        id: p.id,
        label: p.property_name,
      }))}
      personnel={(rawProfiles || []).map((p) => ({
        id: p.id,
        label: p.full_name || p.email || "Unknown",
      }))}
    />
  );
}
