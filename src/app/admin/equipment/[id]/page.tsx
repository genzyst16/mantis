import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowLeft,
  CalendarClock,
  ClipboardCheck,
  MapPin,
  QrCode,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EquipmentTrendsCharts,
  type MetricSeries,
} from "@/components/EquipmentTrendsCharts";
import { EquipmentMaintenanceSection } from "@/components/EquipmentMaintenanceSection";
import type {
  MaintenanceLogItem,
  MaintenanceRecordType,
  MaintenanceStatus,
  PersonnelOption,
} from "@/components/MaintenanceLogModal";
import { ReportDetailsModal } from "@/components/ReportDetailsModal";
import { isGeneratorSetsCategory } from "@/lib/equipment";
import { getUserPermissions, hasPermission } from "@/lib/permissions";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function formatFieldKey(key: string): string {
  return key
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function normalizeToArray<T>(value: T | T[] | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function getVerificationBadge(status: string) {
  switch (status) {
    case "Verified":
      return <Badge className="bg-emerald-500 text-white">{status}</Badge>;
    case "Partially Verified":
      return <Badge className="bg-amber-500 text-white">{status}</Badge>;
    case "Flagged":
      return <Badge variant="destructive">{status}</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

function getTaskStatusBadge(status: string | null) {
  switch (status) {
    case "Completed":
    case "Closed":
      return (
        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {status}
        </Badge>
      );
    case "In Progress":
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          {status}
        </Badge>
      );
    default:
      return <Badge variant="secondary">{status || "Open"}</Badge>;
  }
}

function getSeverityBadge(severity: string | null) {
  switch ((severity || "").toLowerCase()) {
    case "critical":
    case "high":
      return <Badge variant="destructive">{severity}</Badge>;
    case "medium":
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          {severity}
        </Badge>
      );
    default:
      return <Badge variant="outline">{severity || "Low"}</Badge>;
  }
}

export default async function EquipmentHistoryPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "equipment.view")) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to view equipment history.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();

  // 1. Fetch equipment metadata
  const { data: equipment, error: eqError } = await supabaseAdmin
    .from("equipment")
    .select("*, properties(property_name, property_code), maintenance_areas(area_name), property_rooms(room_number, room_name)")
    .eq("id", id)
    .single();

  if (eqError || !equipment) {
    notFound();
  }

  // 2. Fetch linked checkpoints and their template fields
  const { data: checkpointsData } = await supabaseAdmin
    .from("checkpoints")
    .select(
      "id, checkpoint_code, checkpoint_name, is_active, inspection_templates(id, template_name, inspection_template_fields(field_key, field_label, field_type))"
    )
    .eq("equipment_id", id)
    .order("created_at", { ascending: false });

  const checkpoints = checkpointsData || [];
  const checkpointIds = checkpoints.map((cp: any) => cp.id);

  // 3. Fetch inspection reports & values for linked checkpoints
  let reports: any[] = [];
  if (checkpointIds.length > 0) {
    const { data: reportsData } = await supabaseAdmin
      .from("inspection_reports")
      .select(`
        id,
        reference_number,
        created_at,
        verification_status,
        finding_severity,
        remarks,
        user_id,
        checkpoint_id,
        final_distance_meters,
        checkpoints(checkpoint_name, checkpoint_code),
        inspection_values(id, field_key, text_value, numeric_value, boolean_value, date_value)
      `)
      .in("checkpoint_id", checkpointIds)
      .order("created_at", { ascending: false })
      .limit(200);

    reports = reportsData || [];
  }

  // 4. Fetch related corrective actions
  const reportIds = reports.map((r) => r.id);
  let correctiveActions: any[] = [];
  if (reportIds.length > 0) {
    const { data: actionsData } = await supabaseAdmin
      .from("corrective_actions")
      .select(
        "id, report_id, finding_description, severity, status, due_date, assigned_user_id, created_at, completed_at, completion_remarks"
      )
      .in("report_id", reportIds)
      .order("created_at", { ascending: false });

    correctiveActions = actionsData || [];
  }

  // 4b. Fetch repairs & maintenance logs for this equipment + personnel list
  const [{ data: maintenanceLogsData }, { data: allProfilesData }] =
    await Promise.all([
      supabaseAdmin
        .from("equipment_maintenance_logs")
        .select("*")
        .eq("equipment_id", id)
        .order("service_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("profiles")
        .select("id, full_name, email")
        .order("full_name"),
    ]);

  const rawProfiles = allProfilesData || [];
  const allProfileMap = new Map(
    rawProfiles.map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );
  const personnelOptions: PersonnelOption[] = rawProfiles.map((p) => ({
    id: p.id,
    full_name: p.full_name || p.email || "Unknown",
  }));

  // 5. Resolve profile display names without ambiguous FK joins
  const userIds = Array.from(
    new Set(
      [
        ...reports.map((r) => r.user_id),
        ...correctiveActions.map((a) => a.assigned_user_id),
      ].filter(Boolean)
    )
  ) as string[];

  const profileMap = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profilesData } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", userIds);

    for (const p of profilesData || []) {
      profileMap.set(p.id, p.full_name || p.email || "Unknown");
    }
  }

  // 6. Build field metadata map from linked checkpoint templates
  const fieldMetaMap = new Map<string, { label: string; type: string }>();
  for (const cp of checkpoints) {
    const templates = normalizeToArray((cp as any).inspection_templates);
    for (const tpl of templates) {
      const fields = normalizeToArray(tpl?.inspection_template_fields);
      for (const f of fields) {
        if (f?.field_key && !fieldMetaMap.has(f.field_key)) {
          fieldMetaMap.set(f.field_key, {
            label: f.field_label || formatFieldKey(f.field_key),
            type: f.field_type || "text",
          });
        }
      }
    }
  }

  // 7. Build chronological numeric series for Recharts
  const seriesMap = new Map<string, MetricSeries>();
  const chronologicalReports = [...reports].reverse();

  for (const report of chronologicalReports) {
    const cpObj = normalizeToArray(report.checkpoints)[0];
    const checkpointName = cpObj?.checkpoint_name || "Checkpoint";
    const dateObj = new Date(report.created_at);
    const shortDate = format(dateObj, "MMM d");
    const fullDate = format(dateObj, "MMM d, yyyy h:mm a");

    for (const val of report.inspection_values || []) {
      const meta = fieldMetaMap.get(val.field_key);
      let numValue: number | null = null;

      if (val.numeric_value !== null && val.numeric_value !== undefined) {
        const parsed = Number(val.numeric_value);
        if (Number.isFinite(parsed)) numValue = parsed;
      } else if (meta?.type === "number" && val.text_value !== null && val.text_value !== "") {
        const parsed = Number(val.text_value);
        if (Number.isFinite(parsed)) numValue = parsed;
      }

      if (numValue === null) continue;

      if (!seriesMap.has(val.field_key)) {
        seriesMap.set(val.field_key, {
          fieldKey: val.field_key,
          label: meta?.label || formatFieldKey(val.field_key),
          points: [],
        });
      }

      seriesMap.get(val.field_key)!.points.push({
        date: shortDate,
        fullDate,
        value: numValue,
        checkpointName,
        referenceNumber: report.reference_number,
      });
    }
  }

  const metricSeries = Array.from(seriesMap.values()).sort((a, b) =>
    a.label.localeCompare(b.label)
  );

  // Derived summary metrics
  const propertyObj = normalizeToArray(equipment.properties)[0];
  const areaObj = normalizeToArray(equipment.maintenance_areas)[0];
  const isArchived = equipment.status === "Archived";
  const showLoadCapacity = isGeneratorSetsCategory(equipment.equipment_category);
  const openTasksCount = correctiveActions.filter(
    (a) => a.status !== "Completed" && a.status !== "Closed"
  ).length;
  const lastInspected =
    reports.length > 0 ? format(new Date(reports[0].created_at), "MMM d, yyyy") : "Never";

  const equipmentOption = {
    id: equipment.id,
    equipment_code: equipment.equipment_code,
    equipment_name: equipment.equipment_name,
    property_id: equipment.property_id || null,
    property_name: propertyObj?.property_name || "Unassigned",
  };

  const maintenanceLogs: MaintenanceLogItem[] = (maintenanceLogsData || []).map(
    (l) => {
      const internalName = l.performed_by_user_id
        ? allProfileMap.get(l.performed_by_user_id) || null
        : null;
      const technicianDisplay =
        [internalName, l.performed_by_name].filter(Boolean).join(" / ") ||
        "Unspecified";

      return {
        id: l.id,
        equipment_id: l.equipment_id,
        equipment_code: equipment.equipment_code,
        equipment_name: equipment.equipment_name,
        property_id: equipment.property_id || null,
        property_name: propertyObj?.property_name || "Unassigned",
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
    }
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href="/admin/equipment"
          className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Back to Equipment Registry
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {equipment.equipment_name}
            </h2>
            <p className="text-slate-500 mt-1">
              {equipment.equipment_code}
              {equipment.equipment_category ? ` · ${equipment.equipment_category}` : ""}
              {propertyObj?.property_name ? ` · ${propertyObj.property_name}` : ""}
              {areaObj?.area_name ? ` (${areaObj.area_name})` : ""}
            </p>
          </div>

          {isArchived ? (
            <Badge variant="secondary" className="text-sm px-3 py-1">
              Archived
            </Badge>
          ) : (
            <Badge className="bg-emerald-500 text-white text-sm px-3 py-1">
              {equipment.status || "Active"}
            </Badge>
          )}
        </div>

        {/* Metadata Pills */}
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center rounded-md border bg-card px-2.5 py-1 text-muted-foreground">
            <strong className="mr-1 text-foreground">Category:</strong>
            {equipment.equipment_category || "Uncategorized"}
          </span>
          <span className="inline-flex items-center rounded-md border bg-card px-2.5 py-1 text-muted-foreground">
            <MapPin className="mr-1 h-3 w-3" />
            <strong className="mr-1 text-foreground">Location:</strong>
            {propertyObj?.property_name || "Unassigned"}
            {areaObj?.area_name ? ` - ${areaObj.area_name}` : ""}
            {normalizeToArray((equipment as any).property_rooms)[0]?.room_number
              ? ` · Room ${normalizeToArray((equipment as any).property_rooms)[0].room_number}`
              : ""}
          </span>
          {showLoadCapacity && (
            <span className="inline-flex items-center rounded-md border bg-card px-2.5 py-1 text-muted-foreground">
              <strong className="mr-1 text-foreground">Load Capacity:</strong>
              {equipment.load_capacity || "Not specified"}
            </span>
          )}
          {equipment.manufacturer && (
            <span className="inline-flex items-center rounded-md border bg-card px-2.5 py-1 text-muted-foreground">
              <strong className="mr-1 text-foreground">Manufacturer:</strong>
              {equipment.manufacturer}
            </span>
          )}
          {equipment.model && (
            <span className="inline-flex items-center rounded-md border bg-card px-2.5 py-1 text-muted-foreground">
              <strong className="mr-1 text-foreground">Model:</strong>
              {equipment.model}
            </span>
          )}
          {equipment.serial_number && (
            <span className="inline-flex items-center rounded-md border bg-card px-2.5 py-1 text-muted-foreground">
              <strong className="mr-1 text-foreground">Serial #:</strong>
              {equipment.serial_number}
            </span>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Inspections</span>
              <ClipboardCheck className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{reports.length}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Linked Checkpoints</span>
              <QrCode className="h-4 w-4 text-sky-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{checkpoints.length}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Open Tasks</span>
              <Wrench className="h-4 w-4 text-amber-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{openTasksCount}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Last Inspected</span>
              <CalendarClock className="h-4 w-4 text-slate-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{lastInspected}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Repairs & Maintenance Section */}
      <EquipmentMaintenanceSection
        equipment={equipmentOption}
        logs={maintenanceLogs}
        personnelOptions={personnelOptions}
      />

      {/* Numeric Parameter Trends */}
      <EquipmentTrendsCharts series={metricSeries} />

      {/* Inspection History Table */}
      <Card>
        <CardHeader>
          <CardTitle>Inspection History</CardTitle>
          <CardDescription>
            Latest submissions recorded across checkpoints assigned to this equipment.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date &amp; Time</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Checkpoint</TableHead>
                <TableHead>Inspector</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Recorded Readings</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-slate-500 py-8">
                    {checkpoints.length === 0 ? (
                      <span>
                        No checkpoints are linked to this equipment yet.{" "}
                        <Link
                          href="/admin/checkpoints"
                          className="text-emerald-600 underline hover:text-emerald-700"
                        >
                          Link a checkpoint
                        </Link>{" "}
                        to start tracking inspections.
                      </span>
                    ) : (
                      "No inspection reports have been submitted for this equipment yet."
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                reports.map((report) => {
                  const cpObj = normalizeToArray(report.checkpoints)[0];
                  const inspectorName = report.user_id
                    ? profileMap.get(report.user_id) || "Unknown"
                    : "Unknown";
                  const values = report.inspection_values || [];
                  const previewValues = values.slice(0, 3);
                  const remainingCount = Math.max(0, values.length - previewValues.length);

                  return (
                    <TableRow key={report.id}>
                      <TableCell className="text-sm text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {format(new Date(report.created_at), "MMM d, yyyy h:mm a")}
                      </TableCell>
                      <TableCell className="font-medium text-xs">
                        {report.reference_number}
                      </TableCell>
                      <TableCell>{cpObj?.checkpoint_name || "Unknown"}</TableCell>
                      <TableCell>{inspectorName}</TableCell>
                      <TableCell>{getVerificationBadge(report.verification_status)}</TableCell>
                      <TableCell>
                        {values.length === 0 ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {previewValues.map((val: any) => {
                              const meta = fieldMetaMap.get(val.field_key);
                              const label = meta?.label || formatFieldKey(val.field_key);
                              const isPhoto = meta?.type === "photo";
                              const displayVal = isPhoto
                                ? "Photo"
                                : val.text_value ??
                                  val.numeric_value ??
                                  (val.boolean_value !== null && val.boolean_value !== undefined
                                    ? val.boolean_value
                                      ? "Yes"
                                      : "No"
                                    : val.date_value
                                      ? format(new Date(val.date_value), "MMM d, yyyy")
                                      : "N/A");

                              return (
                                <span
                                  key={val.id}
                                  className="inline-flex items-center rounded bg-muted px-2 py-0.5 text-xs"
                                >
                                  <span className="text-muted-foreground mr-1">{label}:</span>
                                  <span className="font-medium truncate max-w-[140px]">
                                    {String(displayVal)}
                                  </span>
                                </span>
                              );
                            })}
                            {remainingCount > 0 && (
                              <span className="text-xs text-muted-foreground">
                                +{remainingCount} more
                              </span>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <ReportDetailsModal
                          reportId={report.id}
                          referenceNumber={report.reference_number}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Corrective Actions & Linked Checkpoints */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Corrective Actions</CardTitle>
            <CardDescription>
              Follow-up tasks created from inspection reports on this equipment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Finding</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Assigned To</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {correctiveActions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-slate-500 py-6">
                      No corrective tasks linked to this equipment.
                    </TableCell>
                  </TableRow>
                ) : (
                  correctiveActions.map((task) => (
                    <TableRow key={task.id}>
                      <TableCell className="font-medium max-w-[220px] truncate">
                        {task.finding_description}
                      </TableCell>
                      <TableCell>{getSeverityBadge(task.severity)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {task.assigned_user_id
                          ? profileMap.get(task.assigned_user_id) || "Unknown"
                          : "Unassigned"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        {task.due_date ? format(new Date(task.due_date), "MMM d, yyyy") : "—"}
                      </TableCell>
                      <TableCell>{getTaskStatusBadge(task.status)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Linked Checkpoints</CardTitle>
              <CardDescription>
                QR / NFC inspection checkpoints tied to this equipment.
              </CardDescription>
            </div>
            <Link
              href="/admin/checkpoints"
              className="text-xs font-medium text-emerald-600 hover:underline"
            >
              Manage Checkpoints
            </Link>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Template</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {checkpoints.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-slate-500 py-6">
                      No checkpoints linked to this equipment.
                    </TableCell>
                  </TableRow>
                ) : (
                  checkpoints.map((cp: any) => {
                    const tpl = normalizeToArray(cp.inspection_templates)[0];
                    return (
                      <TableRow key={cp.id}>
                        <TableCell className="font-medium text-xs">
                          {cp.checkpoint_code}
                        </TableCell>
                        <TableCell>{cp.checkpoint_name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {tpl?.template_name || "None"}
                        </TableCell>
                        <TableCell>
                          {cp.is_active ? (
                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              Active
                            </Badge>
                          ) : (
                            <Badge variant="secondary">Inactive</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
