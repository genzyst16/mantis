"use client";

import { useMemo, useState } from "react";
import { format, parseISO, subDays } from "date-fns";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface InsightsProperty {
  id: string;
  property_name: string;
}

export interface InsightsInspection {
  id: string;
  property_id: string | null;
  verification_status: string;
  created_at: string;
}

export interface InsightsTask {
  id: string;
  property_id: string | null;
  status: string;
  severity: string | null;
  created_at: string;
}

export interface InsightsJobOrder {
  id: string;
  property_id: string | null;
  status: string;
  priority: string | null;
  created_at: string;
}

export interface InsightsEquipment {
  id: string;
  property_id: string | null;
  equipment_category: string | null;
  status: string | null;
}

export interface InsightsMaintenanceLog {
  id: string;
  property_id: string | null;
  record_type: string | null;
  cost: number;
  service_date: string | null;
  created_at: string;
}

export interface InsightsUtilityReading {
  id: string;
  property_id: string | null;
  utility_type: string;
  actual_consumption: number;
  recorded_at: string;
}

export interface InsightsProject {
  id: string;
  property_id: string | null;
  project_name: string;
  status: string;
  budget: number;
  actual_cost: number;
  progress: number;
}

export interface InsightsRoomCheck {
  id: string;
  property_id: string | null;
  check_date: string;
  overall_status: string;
}

type DateRangeKey = "7d" | "30d" | "90d" | "all";

const TASK_STATUS_COLORS: Record<string, string> = {
  Unassigned: "#94a3b8",
  Assigned: "#3b82f6",
  "On-going": "#f59e0b",
  Paused: "#64748b",
  Endorsed: "#6366f1",
  Pending: "#f97316",
  Completed: "#10b981",
  Closed: "#ef4444",
};

const PIE_COLORS = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#8b5cf6",
  "#f97316",
  "#ef4444",
  "#06b6d4",
  "#64748b",
];

const selectClassName =
  "flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

function toNumeric(value: number | string | ReadonlyArray<number | string> | undefined): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function formatShortDate(dateStr: string): string {
  try {
    return format(parseISO(dateStr.slice(0, 10)), "MMM d");
  } catch {
    return dateStr.slice(0, 10);
  }
}

function formatCurrency(val: number): string {
  return val.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function truncateLabel(text: string, maxLen = 18): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="h-[260px] flex flex-col items-center justify-center text-center text-sm text-muted-foreground border border-dashed rounded-lg px-4">
      <BarChart3 className="h-8 w-8 mb-2 opacity-30" />
      <p>{message}</p>
    </div>
  );
}

export function ReportsInsightsClient({
  properties,
  inspections,
  tasks,
  jobOrders,
  equipment,
  maintenanceLogs,
  utilityReadings,
  projects,
  roomChecks,
}: {
  properties: InsightsProperty[];
  inspections: InsightsInspection[];
  tasks: InsightsTask[];
  jobOrders: InsightsJobOrder[];
  equipment: InsightsEquipment[];
  maintenanceLogs: InsightsMaintenanceLog[];
  utilityReadings: InsightsUtilityReading[];
  projects: InsightsProject[];
  roomChecks: InsightsRoomCheck[];
}) {
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [rangeFilter, setRangeFilter] = useState<DateRangeKey>("30d");

  const propertyMap = useMemo(
    () => new Map(properties.map((p) => [p.id, p.property_name])),
    [properties]
  );

  const cutoffDateStr = useMemo(() => {
    if (rangeFilter === "all") return null;
    const days = rangeFilter === "7d" ? 7 : rangeFilter === "30d" ? 30 : 90;
    return subDays(new Date(), days).toISOString().slice(0, 10);
  }, [rangeFilter]);

  const matchesProperty = (pid: string | null) =>
    propertyFilter === "all" || pid === propertyFilter;

  const matchesDate = (dateStr: string | null) => {
    if (!cutoffDateStr) return true;
    if (!dateStr) return false;
    return dateStr.slice(0, 10) >= cutoffDateStr;
  };

  const filteredInspections = useMemo(
    () =>
      inspections.filter(
        (r) => matchesProperty(r.property_id) && matchesDate(r.created_at)
      ),
    [inspections, propertyFilter, cutoffDateStr]
  );

  const filteredTasks = useMemo(
    () =>
      tasks.filter(
        (t) => matchesProperty(t.property_id) && matchesDate(t.created_at)
      ),
    [tasks, propertyFilter, cutoffDateStr]
  );

  const filteredJobOrders = useMemo(
    () =>
      jobOrders.filter(
        (j) => matchesProperty(j.property_id) && matchesDate(j.created_at)
      ),
    [jobOrders, propertyFilter, cutoffDateStr]
  );

  const filteredEquipment = useMemo(
    () => equipment.filter((e) => matchesProperty(e.property_id)),
    [equipment, propertyFilter]
  );

  const filteredMaintenance = useMemo(
    () =>
      maintenanceLogs.filter(
        (m) =>
          matchesProperty(m.property_id) &&
          matchesDate(m.service_date || m.created_at)
      ),
    [maintenanceLogs, propertyFilter, cutoffDateStr]
  );

  const filteredUtilities = useMemo(
    () =>
      utilityReadings.filter(
        (u) => matchesProperty(u.property_id) && matchesDate(u.recorded_at)
      ),
    [utilityReadings, propertyFilter, cutoffDateStr]
  );

  const filteredProjects = useMemo(
    () => projects.filter((p) => matchesProperty(p.property_id)),
    [projects, propertyFilter]
  );

  const filteredRoomChecks = useMemo(
    () =>
      roomChecks.filter(
        (rc) => matchesProperty(rc.property_id) && matchesDate(rc.check_date)
      ),
    [roomChecks, propertyFilter, cutoffDateStr]
  );

  // KPIs
  const kpis = useMemo(() => {
    const totalInspections = filteredInspections.length;
    const verifiedInspections = filteredInspections.filter(
      (i) => i.verification_status === "Verified"
    ).length;
    const verifiedPct =
      totalInspections > 0
        ? Math.round((verifiedInspections / totalInspections) * 100)
        : 0;

    const openTasks = filteredTasks.filter(
      (t) => t.status !== "Completed" && t.status !== "Closed"
    ).length;
    const completedTasks = filteredTasks.filter(
      (t) => t.status === "Completed"
    ).length;

    const totalJobOrders = filteredJobOrders.length;
    const openJobOrders = filteredJobOrders.filter(
      (j) =>
        j.status !== "Completed" &&
        j.status !== "Closed" &&
        j.status !== "Cancelled"
    ).length;

    const totalEquipment = filteredEquipment.length;
    const operationalEquipment = filteredEquipment.filter((e) => {
      const s = (e.status || "").toLowerCase();
      return !s || s === "active" || s === "operational";
    }).length;
    const operationalPct =
      totalEquipment > 0
        ? Math.round((operationalEquipment / totalEquipment) * 100)
        : 0;

    const maintenanceSpend = filteredMaintenance.reduce(
      (sum, m) => sum + (m.cost || 0),
      0
    );

    const activeProjectsList = filteredProjects.filter((p) =>
      ["Planning", "In Progress", "On Hold"].includes(p.status)
    );
    const activeProjects = activeProjectsList.length;
    const avgProgress =
      activeProjects > 0
        ? Math.round(
            activeProjectsList.reduce((sum, p) => sum + (p.progress || 0), 0) /
              activeProjects
          )
        : 0;

    return {
      totalInspections,
      verifiedPct,
      openTasks,
      completedTasks,
      totalJobOrders,
      openJobOrders,
      totalEquipment,
      operationalPct,
      maintenanceSpend,
      activeProjects,
      avgProgress,
    };
  }, [
    filteredInspections,
    filteredTasks,
    filteredJobOrders,
    filteredEquipment,
    filteredMaintenance,
    filteredProjects,
  ]);

  // 1. Inspections Over Time
  const inspectionsTrendData = useMemo(() => {
    const byDate = new Map<
      string,
      {
        rawDate: string;
        date: string;
        Verified: number;
        "Partially Verified": number;
        Flagged: number;
      }
    >();

    for (const r of filteredInspections) {
      const key = r.created_at.slice(0, 10);
      if (!byDate.has(key)) {
        byDate.set(key, {
          rawDate: key,
          date: formatShortDate(key),
          Verified: 0,
          "Partially Verified": 0,
          Flagged: 0,
        });
      }
      const bucket = byDate.get(key)!;
      if (r.verification_status === "Verified") bucket.Verified += 1;
      else if (r.verification_status === "Partially Verified")
        bucket["Partially Verified"] += 1;
      else bucket.Flagged += 1;
    }

    return Array.from(byDate.values()).sort((a, b) =>
      a.rawDate.localeCompare(b.rawDate)
    );
  }, [filteredInspections]);

  // 2. Tasks by Status
  const tasksStatusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of filteredTasks) {
      const st = t.status || "Unknown";
      counts.set(st, (counts.get(st) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([status, count]) => ({
        status,
        count,
        fill: TASK_STATUS_COLORS[status] || "#64748b",
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredTasks]);

  // 3. Utility Consumption Trend
  const utilitiesTrendData = useMemo(() => {
    const byDate = new Map<
      string,
      { rawDate: string; date: string; Electricity: number; Water: number }
    >();

    for (const u of filteredUtilities) {
      const key = u.recorded_at.slice(0, 10);
      if (!byDate.has(key)) {
        byDate.set(key, {
          rawDate: key,
          date: formatShortDate(key),
          Electricity: 0,
          Water: 0,
        });
      }
      const bucket = byDate.get(key)!;
      const typeLower = (u.utility_type || "").toLowerCase();
      if (typeLower.includes("electr")) {
        bucket.Electricity = Number(
          (bucket.Electricity + (u.actual_consumption || 0)).toFixed(2)
        );
      } else if (typeLower.includes("water")) {
        bucket.Water = Number(
          (bucket.Water + (u.actual_consumption || 0)).toFixed(2)
        );
      }
    }

    return Array.from(byDate.values()).sort((a, b) =>
      a.rawDate.localeCompare(b.rawDate)
    );
  }, [filteredUtilities]);

  // 4. Equipment by Category (Top 8)
  const equipmentCategoryData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of filteredEquipment) {
      const cat = e.equipment_category?.trim() || "Uncategorized";
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([category, count]) => ({
        category: truncateLabel(category, 20),
        fullCategory: category,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [filteredEquipment]);

  // 5. Job Orders by Status
  const jobOrderStatusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of filteredJobOrders) {
      const st = j.status || "Unknown";
      counts.set(st, (counts.get(st) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredJobOrders]);

  // 6. Room Checklist Outcomes
  const roomChecklistData = useMemo(() => {
    const byDate = new Map<
      string,
      { rawDate: string; date: string; OK: number; "Needs Attention": number }
    >();
    for (const rc of filteredRoomChecks) {
      const key = (rc.check_date || "").slice(0, 10);
      if (!key) continue;
      if (!byDate.has(key)) {
        byDate.set(key, {
          rawDate: key,
          date: formatShortDate(key),
          OK: 0,
          "Needs Attention": 0,
        });
      }
      const bucket = byDate.get(key)!;
      if ((rc.overall_status || "").toLowerCase().includes("attention")) {
        bucket["Needs Attention"] += 1;
      } else {
        bucket.OK += 1;
      }
    }
    return Array.from(byDate.values()).sort((a, b) =>
      a.rawDate.localeCompare(b.rawDate)
    );
  }, [filteredRoomChecks]);

  // 7. Activity by Property (Top 10)
  const propertyActivityData = useMemo(() => {
    const byProp = new Map<
      string,
      {
        property: string;
        fullName: string;
        Inspections: number;
        Tasks: number;
        "Job Orders": number;
        total: number;
      }
    >();

    const ensureBucket = (pid: string | null) => {
      const key = pid || "__unassigned__";
      const fullName = pid ? propertyMap.get(pid) || "Unknown" : "Unassigned";
      if (!byProp.has(key)) {
        byProp.set(key, {
          property: truncateLabel(fullName, 16),
          fullName,
          Inspections: 0,
          Tasks: 0,
          "Job Orders": 0,
          total: 0,
        });
      }
      return byProp.get(key)!;
    };

    for (const r of filteredInspections) {
      const b = ensureBucket(r.property_id);
      b.Inspections += 1;
      b.total += 1;
    }
    for (const t of filteredTasks) {
      const b = ensureBucket(t.property_id);
      b.Tasks += 1;
      b.total += 1;
    }
    for (const j of filteredJobOrders) {
      const b = ensureBucket(j.property_id);
      b["Job Orders"] += 1;
      b.total += 1;
    }

    return Array.from(byProp.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [filteredInspections, filteredTasks, filteredJobOrders, propertyMap]);

  // 8. Project Budget vs Actual Cost (Top 8 by budget or spent)
  const projectBudgetData = useMemo(() => {
    return [...filteredProjects]
      .sort(
        (a, b) =>
          Math.max(b.budget, b.actual_cost) - Math.max(a.budget, a.actual_cost)
      )
      .slice(0, 8)
      .map((p) => ({
        project: truncateLabel(p.project_name, 16),
        fullName: p.project_name,
        Budget: p.budget || 0,
        "Actual Cost": p.actual_cost || 0,
      }));
  }, [filteredProjects]);

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="insights-property-filter"
              className="text-xs font-medium text-muted-foreground"
            >
              Property
            </label>
            <select
              id="insights-property-filter"
              value={propertyFilter}
              onChange={(e) => setPropertyFilter(e.target.value)}
              className={`${selectClassName} min-w-[180px]`}
            >
              <option value="all">All Properties</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.property_name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="insights-range-filter"
              className="text-xs font-medium text-muted-foreground"
            >
              Time Range
            </label>
            <select
              id="insights-range-filter"
              value={rangeFilter}
              onChange={(e) => setRangeFilter(e.target.value as DateRangeKey)}
              className={selectClassName}
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="all">All Time</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Inspections</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.totalInspections}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {kpis.verifiedPct}% verified
            </p>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Open Tasks</span>
              <Wrench className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.openTasks}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {kpis.completedTasks} completed
            </p>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Job Orders</span>
              <ClipboardList className="h-4 w-4 text-blue-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.totalJobOrders}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {kpis.openJobOrders} open
            </p>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Equipment</span>
              <Activity className="h-4 w-4 text-indigo-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.totalEquipment}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {kpis.operationalPct}% operational
            </p>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Maint. Spend</span>
              <Wallet className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-xl">
              {formatCurrency(kpis.maintenanceSpend)}
            </CardTitle>
            <p className="text-xs text-muted-foreground">Selected period</p>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Active Projects</span>
              <FolderKanban className="h-4 w-4 text-cyan-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.activeProjects}</CardTitle>
            <p className="text-xs text-muted-foreground">
              Avg progress {kpis.avgProgress}%
            </p>
          </CardHeader>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Inspections Over Time */}
        <Card>
          <CardHeader>
            <CardTitle>Inspections Over Time</CardTitle>
            <CardDescription>
              Daily inspection submissions grouped by verification status.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {inspectionsTrendData.length === 0 ? (
              <ChartEmptyState message="No inspections recorded for the selected filters." />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={inspectionsTrendData}
                    margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="Verified"
                      stackId="1"
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.55}
                    />
                    <Area
                      type="monotone"
                      dataKey="Partially Verified"
                      stackId="1"
                      stroke="#f59e0b"
                      fill="#f59e0b"
                      fillOpacity={0.55}
                    />
                    <Area
                      type="monotone"
                      dataKey="Flagged"
                      stackId="1"
                      stroke="#ef4444"
                      fill="#ef4444"
                      fillOpacity={0.55}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 2. Tasks by Status */}
        <Card>
          <CardHeader>
            <CardTitle>Tasks by Status</CardTitle>
            <CardDescription>
              Distribution of corrective action tasks by current status.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tasksStatusData.length === 0 ? (
              <ChartEmptyState message="No tasks found for the selected filters." />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={tasksStatusData}
                    margin={{ top: 10, right: 16, left: -12, bottom: 20 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis
                      dataKey="status"
                      tick={{ fontSize: 11 }}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Tasks" radius={[4, 4, 0, 0]}>
                      {tasksStatusData.map((entry) => (
                        <Cell key={entry.status} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 3. Utility Consumption Trend */}
        <Card>
          <CardHeader>
            <CardTitle>Utility Consumption Trend</CardTitle>
            <CardDescription>
              Daily actual consumption totals for Electricity (kWh) and Water (m³).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {utilitiesTrendData.length === 0 ? (
              <ChartEmptyState message="No utility readings logged for the selected filters." />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={utilitiesTrendData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(value, name) => [
                        `${toNumeric(value).toLocaleString()} ${
                          name === "Electricity" ? "kWh" : "m³"
                        }`,
                        String(name ?? ""),
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="Electricity"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Water"
                      stroke="#0ea5e9"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. Equipment by Category */}
        <Card>
          <CardHeader>
            <CardTitle>Equipment by Category</CardTitle>
            <CardDescription>
              Top 8 equipment categories across the selected property filter.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {equipmentCategoryData.length === 0 ? (
              <ChartEmptyState message="No equipment registered for the selected property." />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={equipmentCategoryData}
                    layout="vertical"
                    margin={{ top: 6, right: 20, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={120}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      labelFormatter={(_label, payload) => {
                        const first = payload?.[0]?.payload as
                          | { fullCategory?: string }
                          | undefined;
                        return first?.fullCategory || String(_label ?? "");
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Units"
                      fill="#10b981"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 5. Job Orders by Status */}
        <Card>
          <CardHeader>
            <CardTitle>Job Orders by Status</CardTitle>
            <CardDescription>
              Breakdown of submitted job orders across workflow stages.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {jobOrderStatusData.length === 0 ? (
              <ChartEmptyState message="No job orders found for the selected filters." />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={jobOrderStatusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="48%"
                      innerRadius={56}
                      outerRadius={92}
                      paddingAngle={2}
                      label={({ name, percent }) =>
                        `${name ?? ""} ${((percent ?? 0) * 100).toFixed(0)}%`
                      }
                    >
                      {jobOrderStatusData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 6. Room Checklist Outcomes */}
        <Card>
          <CardHeader>
            <CardTitle>Room Checklist Outcomes</CardTitle>
            <CardDescription>
              Daily room checks comparing OK vs Needs Attention results.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {roomChecklistData.length === 0 ? (
              <ChartEmptyState message="No room checklist submissions for the selected filters." />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={roomChecklistData}
                    margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="OK"
                      stackId="rooms"
                      fill="#10b981"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="Needs Attention"
                      stackId="rooms"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 7. Activity by Property */}
        <Card>
          <CardHeader>
            <CardTitle>Activity by Property</CardTitle>
            <CardDescription>
              Combined Inspections, Tasks, and Job Orders across properties (top 10).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {propertyActivityData.length === 0 ? (
              <ChartEmptyState message="No property activity recorded for the selected filters." />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={propertyActivityData}
                    margin={{ top: 10, right: 16, left: -12, bottom: 24 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis
                      dataKey="property"
                      tick={{ fontSize: 11 }}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      labelFormatter={(_label, payload) => {
                        const first = payload?.[0]?.payload as
                          | { fullName?: string }
                          | undefined;
                        return first?.fullName || String(_label ?? "");
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Inspections" stackId="a" fill="#10b981" />
                    <Bar dataKey="Tasks" stackId="a" fill="#f59e0b" />
                    <Bar
                      dataKey="Job Orders"
                      stackId="a"
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 8. Project Budget vs Actual Cost */}
        <Card>
          <CardHeader>
            <CardTitle>Project Budget vs Actual Cost</CardTitle>
            <CardDescription>
              Planned budget compared with actual spend for top 8 projects.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {projectBudgetData.length === 0 ? (
              <ChartEmptyState message="No projects found for the selected property." />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={projectBudgetData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 24 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis
                      dataKey="project"
                      tick={{ fontSize: 11 }}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                    />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(value, name) => [
                        formatCurrency(toNumeric(value)),
                        String(name ?? ""),
                      ]}
                      labelFormatter={(_label, payload) => {
                        const first = payload?.[0]?.payload as
                          | { fullName?: string }
                          | undefined;
                        return first?.fullName || String(_label ?? "");
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="Budget"
                      fill="#94a3b8"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Actual Cost"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
