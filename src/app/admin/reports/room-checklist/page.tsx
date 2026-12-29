import Link from "next/link";
import { format } from "date-fns";
import { ExportButtons } from "@/components/ExportButtons";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const selectClassName =
  "flex h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950";

export default async function RoomChecklistDailyReportPage(props: {
  searchParams: Promise<{
    property?: string;
    room?: string;
    status?: string;
    used?: string;
    start?: string;
    end?: string;
  }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const sp = await props.searchParams;
  const propertyFilter = sp.property || "all";
  const roomFilter = sp.room || "all";
  const statusFilter = sp.status || "all";
  const usedFilter = sp.used || "all";
  const startFilter = sp.start || "";
  const endFilter = sp.end || "";

  const supabaseAdmin = createAdminClient();

  let checksQuery = supabaseAdmin
    .from("room_daily_checklists")
    .select("*")
    .order("check_date", { ascending: false })
    .order("checked_at", { ascending: false });

  if (propertyFilter !== "all") checksQuery = checksQuery.eq("property_id", propertyFilter);
  if (roomFilter !== "all") checksQuery = checksQuery.eq("room_id", roomFilter);
  if (statusFilter !== "all") checksQuery = checksQuery.eq("overall_status", statusFilter);
  if (usedFilter === "yes") checksQuery = checksQuery.eq("was_used", true);
  if (usedFilter === "no") checksQuery = checksQuery.eq("was_used", false);
  if (startFilter) checksQuery = checksQuery.gte("check_date", startFilter);
  if (endFilter) checksQuery = checksQuery.lte("check_date", endFilter);

  const [
    { data: propertiesData },
    { data: roomsData },
    { data: checksData },
    { data: profilesData },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, property_name")
      .eq("is_active", true)
      .order("property_name"),
    supabaseAdmin
      .from("property_rooms")
      .select("id, property_id, room_number, room_name")
      .order("room_number"),
    checksQuery.limit(1500),
    supabaseAdmin.from("profiles").select("id, full_name, email"),
  ]);

  const properties = propertiesData || [];
  const rooms = roomsData || [];
  const checks = checksData || [];
  const propertyMap = new Map(properties.map((p) => [p.id, p.property_name]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const profileMap = new Map(
    (profilesData || []).map((p) => [p.id, p.full_name || p.email || "Unknown"])
  );

  const okCount = checks.filter((c) => c.overall_status === "OK").length;
  const attentionCount = checks.filter((c) =>
    (c.overall_status || "").toLowerCase().includes("attention")
  ).length;
  const usedCount = checks.filter((c) => c.was_used).length;

  const formatDate = (d: string | null) => {
    if (!d) return "—";
    try {
      return format(new Date(d), "MMM d, yyyy");
    } catch {
      return d.slice(0, 10);
    }
  };

  const filterSummary = [
    `Property: ${
      propertyFilter === "all" ? "All" : propertyMap.get(propertyFilter) || propertyFilter
    }`,
    roomFilter !== "all"
      ? `Room: ${roomMap.get(roomFilter)?.room_number || roomFilter}`
      : null,
    statusFilter !== "all" ? `Status: ${statusFilter}` : null,
    usedFilter !== "all" ? `Used: ${usedFilter}` : null,
    startFilter || endFilter
      ? `Dates: ${startFilter || "Start"} to ${endFilter || "Present"}`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const excelData = checks.map((c) => {
    const room = roomMap.get(c.room_id);
    const resolution = c.resolved_at
      ? `Resolved (${formatDate(c.resolved_at)})${
          c.resolution_notes ? `: ${c.resolution_notes}` : ""
        }`
      : (c.overall_status || "").toLowerCase().includes("attention")
      ? "Pending Resolution"
      : "—";
    return {
      "Check Date": c.check_date || "",
      Property: propertyMap.get(c.property_id) || "N/A",
      Room: room ? `${room.room_number}${room.room_name ? ` - ${room.room_name}` : ""}` : "Unknown",
      "Room Used": c.was_used ? "Yes" : "No",
      Status: c.overall_status || "",
      Remarks: c.remarks || "",
      "Checked By": c.checked_by ? profileMap.get(c.checked_by) || "Unknown" : "Unknown",
      Resolution: resolution,
    };
  });

  const pdfColumns = [
    "Date",
    "Property",
    "Room",
    "Used?",
    "Status",
    "Remarks",
    "Checked By",
    "Resolution",
  ];
  const pdfRows = checks.map((c) => {
    const room = roomMap.get(c.room_id);
    const resolution = c.resolved_at
      ? `Resolved${c.resolution_notes ? `: ${c.resolution_notes}` : ""}`
      : (c.overall_status || "").toLowerCase().includes("attention")
      ? "Pending"
      : "—";
    return [
      formatDate(c.check_date),
      propertyMap.get(c.property_id) || "N/A",
      room ? `${room.room_number}` : "Unknown",
      c.was_used ? "Yes" : "No",
      c.overall_status || "",
      c.remarks || "—",
      c.checked_by ? profileMap.get(c.checked_by) || "Unknown" : "Unknown",
      resolution,
    ];
  });

  const visibleRooms =
    propertyFilter === "all"
      ? rooms
      : rooms.filter((r) => r.property_id === propertyFilter);

  const hasFilters =
    propertyFilter !== "all" ||
    roomFilter !== "all" ||
    statusFilter !== "all" ||
    usedFilter !== "all" ||
    Boolean(startFilter) ||
    Boolean(endFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">
        <form className="flex flex-wrap items-end gap-3 w-full">
          <div className="space-y-1">
            <Label className="text-xs">Property</Label>
            <select
              name="property"
              defaultValue={propertyFilter}
              className={`${selectClassName} min-w-[150px]`}
            >
              <option value="all">All Properties</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.property_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Room</Label>
            <select
              name="room"
              defaultValue={roomFilter}
              className={`${selectClassName} min-w-[150px]`}
            >
              <option value="all">All Rooms</option>
              {visibleRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.room_number} {r.room_name ? `— ${r.room_name}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Status</Label>
            <select
              name="status"
              defaultValue={statusFilter}
              className={selectClassName}
            >
              <option value="all">All Statuses</option>
              <option value="OK">OK</option>
              <option value="Needs Attention">Needs Attention</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Room Used</Label>
            <select
              name="used"
              defaultValue={usedFilter}
              className={selectClassName}
            >
              <option value="all">All</option>
              <option value="yes">Used</option>
              <option value="no">Not Used</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">From Date</Label>
            <Input type="date" name="start" defaultValue={startFilter} className="h-9" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">To Date</Label>
            <Input type="date" name="end" defaultValue={endFilter} className="h-9" />
          </div>

          <button
            type="submit"
            className="h-9 px-4 bg-slate-900 text-white rounded-md text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            Filter
          </button>

          {hasFilters && (
            <Link
              href="/admin/reports/room-checklist"
              className="h-9 px-4 flex items-center justify-center bg-slate-100 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="shrink-0">
          <ExportButtons
            filename="MANTIS_Rooms_Daily_Report"
            pdfTitle="MANTIS Rooms Checking Daily Report"
            pdfColumns={pdfColumns}
            pdfRows={pdfRows}
            excelData={excelData}
            filterSummary={filterSummary}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Checks</CardDescription>
            <CardTitle className="text-2xl">{checks.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>OK</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">{okCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Needs Attention</CardDescription>
            <CardTitle className="text-2xl text-amber-600">{attentionCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Rooms Used</CardDescription>
            <CardTitle className="text-2xl">{usedCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daily Room Checklist Records</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Check Date</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Room</TableHead>
                <TableHead>Used?</TableHead>
                <TableHead>Overall Status</TableHead>
                <TableHead className="min-w-[180px]">Remarks</TableHead>
                <TableHead>Checked By</TableHead>
                <TableHead className="min-w-[180px]">Resolution</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {checks.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="text-center text-slate-500 py-8"
                  >
                    No room checklist records match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                checks.map((c) => {
                  const room = roomMap.get(c.room_id);
                  const needsAttn = (c.overall_status || "")
                    .toLowerCase()
                    .includes("attention");
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDate(c.check_date)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {propertyMap.get(c.property_id) || "N/A"}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="font-medium">
                          {room?.room_number || "Unknown"}
                        </div>
                        {room?.room_name && (
                          <div className="text-xs text-muted-foreground">
                            {room.room_name}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {c.was_used ? "Yes" : "No"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            needsAttn
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          }
                        >
                          {c.overall_status || "OK"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.remarks || "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {c.checked_by
                          ? profileMap.get(c.checked_by) || "Unknown"
                          : "Unknown"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {c.resolved_at ? (
                          <div>
                            <Badge variant="outline" className="text-emerald-700 border-emerald-200 mb-0.5">
                              Resolved
                            </Badge>
                            {c.resolution_notes && (
                              <p className="text-xs text-muted-foreground">
                                {c.resolution_notes}
                              </p>
                            )}
                          </div>
                        ) : needsAttn ? (
                          <Badge variant="outline" className="text-amber-700 border-amber-200">
                            Pending Resolution
                          </Badge>
                        ) : (
                          "—"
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
  );
}
