"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Archive,
  BedDouble,
  CheckCircle2,
  Search,
  Settings,
} from "lucide-react";
import { AddEquipmentModal } from "@/components/AddEquipmentModal";
import { ArchiveEquipmentButton } from "@/components/ArchiveEquipmentButton";
import { BulkAddEquipmentModal } from "@/components/BulkAddEquipmentModal";
import { DeleteEquipmentButton } from "@/components/DeleteEquipmentButton";
import { EditEquipmentModal } from "@/components/EditEquipmentModal";
import { ExportButtons } from "@/components/ExportButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isGeneratorSetsCategory } from "@/lib/equipment";

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export function EquipmentRegistryClient({
  equipmentList,
  properties,
  categories,
  rooms,
  canCreate,
  canEdit,
  canDelete,
}: {
  equipmentList: any[];
  properties: any[];
  categories: any[];
  rooms: any[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Build deduplicated category and extra status lists
  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of categories) {
      if (c?.name) set.add(String(c.name));
    }
    for (const eq of equipmentList) {
      if (eq?.equipment_category) set.add(String(eq.equipment_category));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [categories, equipmentList]);

  const extraStatuses = useMemo(() => {
    const set = new Set<string>();
    for (const eq of equipmentList) {
      const s = eq?.status ? String(eq.status) : "Active";
      if (s !== "Active" && s !== "Archived") {
        set.add(s);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [equipmentList]);

  const filteredEquipment = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipmentList.filter((eq) => {
      if (
        selectedPropertyId !== "all" &&
        eq.property_id !== selectedPropertyId
      ) {
        return false;
      }
      if (
        categoryFilter !== "all" &&
        String(eq.equipment_category || "") !== categoryFilter
      ) {
        return false;
      }
      const status = eq.status ? String(eq.status) : "Active";
      if (statusFilter === "active_only") {
        if (status === "Archived" || status === "Inactive") return false;
      } else if (statusFilter !== "all") {
        if (status !== statusFilter) return false;
      }
      if (q) {
        const roomText = eq.property_rooms?.room_number
          ? `Room ${eq.property_rooms.room_number} ${eq.property_rooms.room_name || ""}`
          : "";
        const haystack = [
          eq.equipment_code || "",
          eq.equipment_name || "",
          eq.equipment_category || "",
          eq.load_capacity || "",
          eq.properties?.property_name || "",
          eq.maintenance_areas?.area_name || "",
          roomText,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    equipmentList,
    selectedPropertyId,
    categoryFilter,
    statusFilter,
    search,
  ]);

  const kpis = useMemo(() => {
    const total = filteredEquipment.length;
    const active = filteredEquipment.filter((eq) => {
      const s = eq.status ? String(eq.status) : "Active";
      return s !== "Archived" && s !== "Inactive";
    }).length;
    const taggedToRooms = filteredEquipment.filter((eq) =>
      Boolean(eq.room_id)
    ).length;
    const archived = filteredEquipment.filter(
      (eq) => eq.status === "Archived"
    ).length;
    return { total, active, taggedToRooms, archived };
  }, [filteredEquipment]);

  const hasGeneratorSets = filteredEquipment.some((eq) =>
    isGeneratorSetsCategory(eq.equipment_category)
  );
  const colSpan = hasGeneratorSets ? 8 : 7;

  const excelData = filteredEquipment.map((eq) => ({
    Code: eq.equipment_code || "",
    Name: eq.equipment_name || "",
    Category: eq.equipment_category || "",
    "Load Capacity": isGeneratorSetsCategory(eq.equipment_category)
      ? eq.load_capacity || ""
      : "",
    Property: eq.properties?.property_name || "",
    Area: eq.maintenance_areas?.area_name || "",
    Room: eq.property_rooms?.room_number
      ? `Room ${eq.property_rooms.room_number}${
          eq.property_rooms.room_name ? ` (${eq.property_rooms.room_name})` : ""
        }`
      : "",
    Status: eq.status || "Active",
  }));

  const pdfColumns = [
    "Code",
    "Name",
    "Category",
    "Load Cap.",
    "Property",
    "Room",
    "Status",
  ];
  const pdfRows = filteredEquipment.map((eq) => [
    eq.equipment_code || "—",
    eq.equipment_name || "—",
    eq.equipment_category || "—",
    isGeneratorSetsCategory(eq.equipment_category)
      ? eq.load_capacity || "—"
      : "—",
    eq.properties?.property_name || "—",
    eq.property_rooms?.room_number
      ? `Rm ${eq.property_rooms.room_number}`
      : "—",
    eq.status || "Active",
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Equipment Registry
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Track, filter, tag to rooms, and export registered equipment across
            all properties.
          </p>
        </div>

        {canCreate && (
          <div className="flex flex-wrap items-center gap-2">
            <BulkAddEquipmentModal
              properties={properties}
              categories={categories}
              rooms={rooms}
            />
            <AddEquipmentModal
              properties={properties}
              categories={categories}
              rooms={rooms}
            />
          </div>
        )}
      </div>

      {/* Property Filter Tabs */}
      <div className="flex space-x-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-px">
        <button
          type="button"
          onClick={() => setSelectedPropertyId("all")}
          className={`px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            selectedPropertyId === "all"
              ? "border-b-2 border-emerald-600 text-emerald-600"
              : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
          }`}
        >
          All Properties
        </button>
        {properties.map((p: any) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedPropertyId(p.id)}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              selectedPropertyId === p.id
                ? "border-b-2 border-emerald-600 text-emerald-600"
                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {p.property_name}
          </button>
        ))}
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Equipment</span>
              <Settings className="h-4 w-4 text-slate-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.total}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Active Equipment</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.active}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Tagged to Rooms</span>
              <BedDouble className="h-4 w-4 text-sky-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.taggedToRooms}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Archived</span>
              <Archive className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.archived}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, name, room, load capacity..."
            className="pl-8"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Categories</option>
          {categoryOptions.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Statuses</option>
          <option value="active_only">Active Only</option>
          <option value="Archived">Archived</option>
          {extraStatuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </div>

      {/* Table Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle>Registered Equipment</CardTitle>
            <CardDescription>
              Showing {filteredEquipment.length} of {equipmentList.length}{" "}
              equipment item(s).
            </CardDescription>
          </div>
          <ExportButtons
            filename="MANTIS_Equipment_Registry"
            pdfTitle="MANTIS Equipment Registry"
            pdfColumns={pdfColumns}
            pdfRows={pdfRows}
            excelData={excelData}
          />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                {hasGeneratorSets && <TableHead>Load Capacity</TableHead>}
                <TableHead>Location</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>History</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEquipment.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={colSpan}
                    className="text-center text-slate-500 py-8"
                  >
                    No equipment found matching your filters.
                  </TableCell>
                </TableRow>
              ) : (
                filteredEquipment.map((eq: any) => {
                  const isArchived = eq.status === "Archived";
                  return (
                    <TableRow
                      key={eq.id}
                      className={isArchived ? "opacity-65" : undefined}
                    >
                      <TableCell className="font-medium">
                        {eq.equipment_code}
                      </TableCell>
                      <TableCell>{eq.equipment_name}</TableCell>
                      <TableCell>{eq.equipment_category}</TableCell>
                      {hasGeneratorSets && (
                        <TableCell>
                          {isGeneratorSetsCategory(eq.equipment_category)
                            ? eq.load_capacity || "—"
                            : "—"}
                        </TableCell>
                      )}
                      <TableCell className="text-slate-500 text-sm">
                        <div>
                          {eq.properties?.property_name}
                          {eq.maintenance_areas?.area_name
                            ? ` - ${eq.maintenance_areas.area_name}`
                            : ""}
                        </div>
                        {eq.property_rooms?.room_number && (
                          <Badge
                            variant="outline"
                            className="mt-1 text-[11px] font-normal"
                          >
                            Room {eq.property_rooms.room_number}
                            {eq.property_rooms.room_name
                              ? ` (${eq.property_rooms.room_name})`
                              : ""}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {isArchived ? (
                          <Badge variant="secondary">Archived</Badge>
                        ) : (
                          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            {eq.status || "Active"}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Link href={`/admin/equipment/${eq.id}`}>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                          >
                            <Activity className="mr-1.5 h-3.5 w-3.5" /> View
                            History
                          </Button>
                        </Link>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <>
                              <EditEquipmentModal
                                equipment={eq}
                                properties={properties}
                                categories={categories}
                                rooms={rooms}
                              />
                              <ArchiveEquipmentButton equipment={eq} />
                            </>
                          )}
                          {canDelete && <DeleteEquipmentButton equipment={eq} />}
                        </div>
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
