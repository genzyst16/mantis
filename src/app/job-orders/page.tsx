import { redirect } from "next/navigation";
import { JobOrderPortalClient } from "@/components/JobOrderPortalClient";
import { JobOrderSsoGate } from "@/components/JobOrderSsoGate";
import type {
  JobOrderHistoryEntry,
  JobOrderSummary,
} from "@/components/JobOrderHistoryModal";
import { getAcumaticaConfig } from "@/lib/acumatica";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function JobOrderPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ embed?: string; sso?: string; error?: string }>;
}) {
  const params = await searchParams;
  const isEmbedded = params.embed === "1";
  const ssoParam = params.sso;
  const errorCode = params.error;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const config = getAcumaticaConfig();
    if (ssoParam === "acumatica" && config.configured && !errorCode) {
      const next = isEmbedded ? "/job-orders?embed=1" : "/job-orders";
      redirect(
        `/api/auth/acumatica/login?next=${encodeURIComponent(next)}${
          isEmbedded ? "&embed=1" : ""
        }`
      );
    }

    return (
      <JobOrderSsoGate
        embedProp={isEmbedded}
        acumaticaBaseUrl={config.baseUrl}
        acumaticaConfigured={config.configured}
        errorCode={errorCode}
      />
    );
  }

  const supabaseAdmin = createAdminClient();

  const [
    { data: myProfile },
    { data: rawJobOrders },
    { data: rawCategories },
    { data: rawProperties },
    { data: rawProfiles },
  ] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, email, access_level")
      .eq("id", user.id)
      .single(),
    supabaseAdmin
      .from("job_orders")
      .select("*")
      .eq("requested_by", user.id)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("job_order_categories")
      .select("id, name, is_active")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name", { ascending: true }),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const myOrderIds = (rawJobOrders || []).map((jo) => jo.id);

  let rawHistory: any[] = [];
  if (myOrderIds.length > 0) {
    const { data } = await supabaseAdmin
      .from("job_order_history")
      .select("*")
      .in("job_order_id", myOrderIds)
      .order("created_at", { ascending: false });
    rawHistory = data || [];
  }

  const categoryMap = new Map(
    (rawCategories || []).map((c) => [c.id, c.name])
  );
  const propertyMap = new Map(
    (rawProperties || []).map((p) => [p.id, p.property_name])
  );
  const profileMap = new Map(
    (rawProfiles || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  // If a job order references an inactive category, still resolve its name
  const missingCategoryIds = Array.from(
    new Set(
      (rawJobOrders || [])
        .map((jo) => jo.category_id)
        .filter((id): id is string => !!id && !categoryMap.has(id))
    )
  );
  if (missingCategoryIds.length > 0) {
    const { data: extraCats } = await supabaseAdmin
      .from("job_order_categories")
      .select("id, name")
      .in("id", missingCategoryIds);
    for (const c of extraCats || []) {
      categoryMap.set(c.id, c.name);
    }
  }

  const requestorName =
    myProfile?.full_name || myProfile?.email || user.email || "Requestor";
  const homeHref = myProfile?.access_level === "admin" ? "/admin" : "/dashboard";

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
    requestor_name: requestorName,
    assigned_to: jo.assigned_to || null,
    assignee_name: jo.assigned_to
      ? profileMap.get(jo.assigned_to) || "Unknown"
      : null,
    due_date: jo.due_date || null,
    completed_at: jo.completed_at || null,
    resolution_notes: jo.resolution_notes || null,
    created_at: jo.created_at,
  }));

  const historyByJobOrder: Record<string, JobOrderHistoryEntry[]> = {};
  for (const h of rawHistory) {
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
    <JobOrderPortalClient
      jobOrders={jobOrders}
      historyByJobOrder={historyByJobOrder}
      categories={(rawCategories || []).map((c) => ({
        id: c.id,
        label: c.name,
      }))}
      properties={(rawProperties || []).map((p) => ({
        id: p.id,
        label: p.property_name,
      }))}
      homeHref={homeHref}
      requestorName={requestorName}
      isEmbedded={isEmbedded}
    />
  );
}
