"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  BedDouble,
  Building2,
  ClipboardList,
  Droplets,
  ExternalLink,
  ListChecks,
  Loader2,
  LogOut,
  Plus,
  Settings,
  Smartphone,
  Wind,
  Wrench,
  Zap,
} from "lucide-react";
import {
  createJobOrder,
  updateJobOrderStatus,
} from "@/app/admin/job-orders/actions";
import {
  AttachmentUploader,
  revokeAttachmentUrls,
  uploadAttachmentsToStorage,
  type AttachmentItem,
} from "@/components/AttachmentUploader";
import { CreateTaskModal } from "@/components/CreateTaskModal";
import {
  JobOrderHistoryModal,
  type JobOrderHistoryEntry,
  type JobOrderSummary,
} from "@/components/JobOrderHistoryModal";
import {
  LogUtilityReadingModal,
  type UtilityOutletSummary,
} from "@/components/LogUtilityReadingModal";
import {
  TaskHistoryModal,
  type TaskHistoryEntry,
} from "@/components/TaskHistoryModal";
import {
  UtilityOutletHistoryModal,
  type UtilityReadingRecord,
} from "@/components/UtilityOutletHistoryModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export interface ManagedProperty {
  id: string;
  property_name: string;
  property_code?: string | null;
}

export interface ManagerOption {
  id: string;
  label: string;
}

export interface ManagerTaskItem {
  id: string;
  property_id: string | null;
  property_name: string | null;
  finding_description: string;
  severity: string;
  status: string;
  due_date: string | null;
  created_by_name: string | null;
  assigned_to_name: string | null;
}

export interface ManagerRoomChecklistItem {
  id: string;
  property_id: string;
  property_name: string;
  room_number: string;
  room_name: string | null;
  floor: string | null;
  room_type: string;
  room_status: string;
  was_used: boolean | null;
  overall_status: string | null;
  checked_by_name: string | null;
  remarks: string | null;
}

export interface ManagerEquipmentItem {
  id: string;
  property_id: string;
  property_name: string;
  equipment_code: string;
  equipment_name: string;
  equipment_category: string;
  room_label: string | null;
  status: string;
  load_capacity: string | null;
}

export interface ManagerHvacItem {
  id: string;
  property_id: string;
  property_name: string;
  unit_code: string;
  unit_name: string;
  location_room: string | null;
  hvac_type: string;
  cooling_capacity: string | null;
  next_service_due: string | null;
  status: string;
}

const JOB_ORDER_PRIORITIES = ["Low", "Medium", "High", "Urgent"] as const;
const JOB_ORDER_STATUSES = [
  "Submitted",
  "Approved",
  "Assigned",
  "In Progress",
  "On Hold",
  "Completed",
  "Closed",
  "Rejected",
] as const;

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

function getPriorityBadgeClass(priority: string): string {
  switch (priority) {
    case "Urgent":
      return "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
    case "High":
      return "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300";
    case "Medium":
      return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
    default:
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
  }
}

function getStatusSelectClass(status: string): string {
  switch (status) {
    case "Completed":
      return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
    case "Closed":
      return "border-slate-300 bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200";
    case "In Progress":
      return "border-purple-300 bg-purple-50 text-purple-800 dark:bg-purple-950 dark:text-purple-300";
    case "Assigned":
      return "border-blue-300 bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-300";
    case "Approved":
      return "border-cyan-300 bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300";
    case "On Hold":
      return "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
    case "Rejected":
      return "border-red-300 bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300";
    default:
      return "border-slate-200 bg-background text-foreground";
  }
}

function getSeverityBadge(severity: string) {
  switch (severity) {
    case "Critical":
      return <Badge variant="destructive">Critical</Badge>;
    case "High":
      return <Badge className="bg-orange-500 text-white">High</Badge>;
    case "Medium":
      return <Badge className="bg-amber-500 text-white">Medium</Badge>;
    case "Low":
      return <Badge className="bg-emerald-500 text-white">Low</Badge>;
    default:
      return <Badge variant="secondary">{severity}</Badge>;
  }
}

function NewManagerJobOrderModal({
  properties,
  defaultPropertyId,
  categories,
  personnel,
}: {
  properties: ManagedProperty[];
  defaultPropertyId: string;
  categories: ManagerOption[];
  personnel: ManagerOption[];
}) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [priority, setPriority] =
    useState<(typeof JOB_ORDER_PRIORITIES)[number]>("Medium");
  const [assignedTo, setAssignedTo] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      revokeAttachmentUrls(attachments);
      setAttachments([]);
      setAttachmentError(null);
    }
    setOpen(nextOpen);
    if (nextOpen) {
      setTitle("");
      setDescription("");
      setCategoryId("");
      setPropertyId(
        defaultPropertyId !== "all"
          ? defaultPropertyId
          : properties[0]?.id || ""
      );
      setLocationArea("");
      setPriority("Medium");
      setAssignedTo("");
      setDueDate("");
      setAttachments([]);
      setAttachmentError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttachmentError(null);
    setIsSubmitting(true);

    let uploadedAttachments: {
      name: string;
      url: string;
      content_type: string;
      size: number;
    }[] = [];

    if (attachments.length > 0) {
      const uploadRes = await uploadAttachmentsToStorage({
        bucket: "job-order-attachments",
        folder: "orders",
        items: attachments,
      });
      if (uploadRes.error) {
        setIsSubmitting(false);
        setAttachmentError(uploadRes.error);
        return;
      }
      uploadedAttachments = uploadRes.attachments;
    }

    const res = await createJobOrder({
      title,
      description,
      category_id: categoryId || null,
      property_id: propertyId || null,
      location_area: locationArea,
      priority,
      assigned_to: assignedTo || null,
      due_date: dueDate || null,
      attachments: uploadedAttachments,
    });
    setIsSubmitting(false);

    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      revokeAttachmentUrls(attachments);
      setAttachments([]);
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" />
        }
      >
        <Plus className="mr-2 h-4 w-4" /> New Job Order
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Job Order</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>Title / Request Summary *</Label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Fix corridor lighting on 2nd floor"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={selectClassName}
              >
                <option value="">Select category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(
                    e.target.value as (typeof JOB_ORDER_PRIORITIES)[number]
                  )
                }
                className={selectClassName}
              >
                {JOB_ORDER_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Property *</Label>
              <select
                required
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className={selectClassName}
              >
                <option value="">Select property...</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.property_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Location / Room</Label>
              <Input
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="e.g. 2F Room 201"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Assign To</Label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className={selectClassName}
              >
                <option value="">Unassigned</option>
                {personnel.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Due Date</Label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Provide details for the maintenance team..."
            />
          </div>

          <AttachmentUploader
            items={attachments}
            onChange={(next) => {
              setAttachmentError(null);
              setAttachments(next);
            }}
            disabled={isSubmitting}
            error={attachmentError}
            helperText="Attach photos or supporting documents (optional)."
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isSubmitting}
            >
              {isSubmitting && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Submit Job Order
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StatusSelectCell({ jobOrder }: { jobOrder: JobOrderSummary }) {
  const [updating, setUpdating] = useState(false);

  const handleChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextStatus = e.target.value;
    setUpdating(true);
    const res = await updateJobOrderStatus(jobOrder.id, nextStatus);
    setUpdating(false);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  return (
    <select
      value={jobOrder.status}
      onChange={handleChange}
      disabled={updating}
      className={`h-8 rounded-md border px-2 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50 ${getStatusSelectClass(
        jobOrder.status
      )}`}
    >
      {JOB_ORDER_STATUSES.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  );
}

export function PropertyManagerPortalClient({
  managerName,
  todayLabel,
  properties,
  jobOrders,
  jobOrderHistory,
  jobOrderCategories,
  tasks,
  taskHistory,
  roomChecklist,
  equipment,
  hvacUnits,
  utilityOutlets,
  utilityReadings,
  personnel,
  allowDesktopView = false,
}: {
  managerName: string;
  todayLabel: string;
  properties: ManagedProperty[];
  jobOrders: JobOrderSummary[];
  jobOrderHistory: Record<string, JobOrderHistoryEntry[]>;
  jobOrderCategories: ManagerOption[];
  tasks: ManagerTaskItem[];
  taskHistory: Record<string, TaskHistoryEntry[]>;
  roomChecklist: ManagerRoomChecklistItem[];
  equipment: ManagerEquipmentItem[];
  hvacUnits: ManagerHvacItem[];
  utilityOutlets: UtilityOutletSummary[];
  utilityReadings: UtilityReadingRecord[];
  personnel: { id: string; full_name?: string; email?: string }[];
  allowDesktopView?: boolean;
}) {
  const router = useRouter();
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    properties.length === 1 ? properties[0].id : "all"
  );

  useEffect(() => {
    if (!allowDesktopView && window.innerWidth < 768) {
      router.replace("/property-manager/mobile");
    }
  }, [allowDesktopView, router]);
  const [jobOrderStatusFilter, setJobOrderStatusFilter] = useState("all");
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(
    null
  );

  const personnelOptions: ManagerOption[] = useMemo(
    () =>
      personnel.map((p) => ({
        id: p.id,
        label: p.full_name || p.email || "Unknown",
      })),
    [personnel]
  );

  const filteredJobOrders = useMemo(
    () =>
      jobOrders.filter((jo) => {
        if (selectedPropertyId !== "all" && jo.property_id !== selectedPropertyId) {
          return false;
        }
        if (jobOrderStatusFilter !== "all" && jo.status !== jobOrderStatusFilter) {
          return false;
        }
        return true;
      }),
    [jobOrders, selectedPropertyId, jobOrderStatusFilter]
  );

  const propertyJobOrders = useMemo(
    () =>
      jobOrders.filter(
        (jo) => selectedPropertyId === "all" || jo.property_id === selectedPropertyId
      ),
    [jobOrders, selectedPropertyId]
  );

  const filteredTasks = useMemo(
    () =>
      tasks.filter(
        (t) => selectedPropertyId === "all" || t.property_id === selectedPropertyId
      ),
    [tasks, selectedPropertyId]
  );

  const filteredRooms = useMemo(
    () =>
      roomChecklist.filter(
        (r) => selectedPropertyId === "all" || r.property_id === selectedPropertyId
      ),
    [roomChecklist, selectedPropertyId]
  );

  const filteredEquipment = useMemo(
    () =>
      equipment.filter(
        (e) => selectedPropertyId === "all" || e.property_id === selectedPropertyId
      ),
    [equipment, selectedPropertyId]
  );

  const filteredHvac = useMemo(
    () =>
      hvacUnits.filter(
        (h) => selectedPropertyId === "all" || h.property_id === selectedPropertyId
      ),
    [hvacUnits, selectedPropertyId]
  );

  const filteredOutlets = useMemo(
    () =>
      utilityOutlets.filter(
        (o) => selectedPropertyId === "all" || o.property_id === selectedPropertyId
      ),
    [utilityOutlets, selectedPropertyId]
  );

  const readingsByOutlet = useMemo(() => {
    const map = new Map<string, UtilityReadingRecord[]>();
    for (const r of utilityReadings) {
      const arr = map.get(r.outlet_id) || [];
      arr.push(r);
      map.set(r.outlet_id, arr);
    }
    return map;
  }, [utilityReadings]);

  const kpis = useMemo(() => {
    const openJobOrders = propertyJobOrders.filter((j) =>
      ["Submitted", "Approved", "Assigned", "In Progress", "On Hold"].includes(
        j.status
      )
    ).length;

    const openTasks = filteredTasks.filter(
      (t) => t.status !== "Completed" && t.status !== "Closed"
    ).length;

    const roomsTotal = filteredRooms.length;
    const roomsChecked = filteredRooms.filter((r) => r.was_used !== null).length;
    const roomsUsed = filteredRooms.filter((r) => r.was_used === true).length;

    const assetCount = filteredEquipment.length + filteredHvac.length;
    const todayStr = new Date().toISOString().split("T")[0];
    const equipAlerts = filteredEquipment.filter(
      (e) => e.status && !["Active", "Operational"].includes(e.status)
    ).length;
    const hvacAlerts = filteredHvac.filter(
      (h) =>
        h.status !== "Operational" ||
        (h.next_service_due && h.next_service_due < todayStr)
    ).length;

    let electricityTotal = 0;
    let waterTotal = 0;
    for (const o of filteredOutlets) {
      if (o.utility_type === "electricity") {
        electricityTotal += o.total_actual_consumption;
      } else {
        waterTotal += o.total_actual_consumption;
      }
    }

    return {
      openJobOrders,
      openTasks,
      roomsTotal,
      roomsChecked,
      roomsUsed,
      assetCount,
      assetAlerts: equipAlerts + hvacAlerts,
      electricityTotal,
      waterTotal,
    };
  }, [
    propertyJobOrders,
    filteredTasks,
    filteredRooms,
    filteredEquipment,
    filteredHvac,
    filteredOutlets,
  ]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white dark:bg-slate-900 border-b sticky top-0 z-10 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Image
              src="/logo.png"
              alt="Mantis Logo"
              width={96}
              height={30}
              className="h-7 w-auto object-contain shrink-0"
            />
            <div className="border-l pl-3 min-w-0">
              <p className="text-sm font-semibold truncate flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-emerald-600 shrink-0" />
                Property Manager Portal
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {managerName} · {todayLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link href="/property-manager/mobile">
              <Button variant="outline" size="sm" title="Switch to Mobile View">
                <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                <span className="hidden sm:inline">Mobile</span>
              </Button>
            </Link>
            <Link href="/job-orders">
              <Button variant="outline" size="sm">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                <span className="hidden sm:inline">Request Portal</span>
              </Button>
            </Link>
            <form action="/auth/signout" method="post">
              <Button
                variant="ghost"
                size="icon"
                type="submit"
                title="Sign Out"
              >
                <LogOut className="h-4 w-4 text-slate-500" />
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {properties.length === 0 ? (
          <Card className="max-w-xl mx-auto mt-12">
            <CardHeader className="text-center">
              <Building2 className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
              <CardTitle>No Assigned Properties</CardTitle>
              <CardDescription>
                Your account does not have any properties assigned yet. Ask an
                administrator to assign properties under{" "}
                <strong>Users (/admin/personnel)</strong> to view operations
                here.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <>
            {/* Property Filter Tabs */}
            <div className="flex space-x-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto pb-px">
              {properties.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedPropertyId("all")}
                  className={`px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                    selectedPropertyId === "all"
                      ? "border-b-2 border-emerald-600 text-emerald-600"
                      : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                  }`}
                >
                  All My Properties ({properties.length})
                </button>
              )}
              {properties.map((p) => (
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

            {/* 5 KPI Summary Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center justify-between">
                    <span>Open Job Orders</span>
                    <ClipboardList className="h-4 w-4 text-blue-500" />
                  </CardDescription>
                  <CardTitle className="text-2xl">
                    {kpis.openJobOrders}
                  </CardTitle>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center justify-between">
                    <span>Open Tasks</span>
                    <ListChecks className="h-4 w-4 text-amber-500" />
                  </CardDescription>
                  <CardTitle className="text-2xl">{kpis.openTasks}</CardTitle>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center justify-between">
                    <span>Rooms Used Today</span>
                    <BedDouble className="h-4 w-4 text-emerald-600" />
                  </CardDescription>
                  <CardTitle className="text-2xl">
                    {kpis.roomsUsed}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      / {kpis.roomsTotal}
                    </span>
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground">
                    {kpis.roomsChecked} checked today
                  </p>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center justify-between">
                    <span>Assets (Equip. / HVAC)</span>
                    <Wrench className="h-4 w-4 text-slate-500" />
                  </CardDescription>
                  <CardTitle className="text-2xl">{kpis.assetCount}</CardTitle>
                  <p className="text-[11px] text-muted-foreground">
                    {kpis.assetAlerts > 0
                      ? `${kpis.assetAlerts} attention / overdue`
                      : "All operational"}
                  </p>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center justify-between">
                    <span>Utilities Used</span>
                    <Zap className="h-4 w-4 text-amber-500" />
                  </CardDescription>
                  <div className="space-y-0.5 pt-0.5">
                    <p className="text-sm font-bold flex items-center gap-1">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      {kpis.electricityTotal.toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        kWh
                      </span>
                    </p>
                    <p className="text-sm font-bold flex items-center gap-1">
                      <Droplets className="h-3.5 w-3.5 text-sky-500" />
                      {kpis.waterTotal.toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        m³
                      </span>
                    </p>
                  </div>
                </CardHeader>
              </Card>
            </div>

            {/* 5 Main Operational Tabs */}
            <Tabs defaultValue="job-orders" className="w-full space-y-4">
              <TabsList className="flex flex-wrap h-auto">
                <TabsTrigger value="job-orders">Job Orders</TabsTrigger>
                <TabsTrigger value="tasks">Tasks</TabsTrigger>
                <TabsTrigger value="rooms">Room Checklist (Today)</TabsTrigger>
                <TabsTrigger value="assets">Equipment &amp; HVAC</TabsTrigger>
                <TabsTrigger value="utilities">Utilities</TabsTrigger>
              </TabsList>

              {/* TAB 1: JOB ORDERS */}
              <TabsContent value="job-orders" className="m-0">
                <Card>
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <CardTitle>Job Orders</CardTitle>
                      <CardDescription>
                        Track and update Job Order Requests for your properties.
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={jobOrderStatusFilter}
                        onChange={(e) => setJobOrderStatusFilter(e.target.value)}
                        className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                      >
                        <option value="all">All Statuses</option>
                        {JOB_ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <NewManagerJobOrderModal
                        properties={properties}
                        defaultPropertyId={selectedPropertyId}
                        categories={jobOrderCategories}
                        personnel={personnelOptions}
                      />
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Ref #</TableHead>
                          <TableHead className="min-w-[180px]">Job Order</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>Property</TableHead>
                          <TableHead>Requestor</TableHead>
                          <TableHead>Assignee</TableHead>
                          <TableHead>Priority</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">History</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredJobOrders.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={9}
                              className="text-center text-muted-foreground py-8"
                            >
                              No job orders found for this selection.
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredJobOrders.map((jo) => (
                            <TableRow key={jo.id}>
                              <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                                {jo.reference_number}
                              </TableCell>
                              <TableCell>
                                <p className="font-medium text-sm">{jo.title}</p>
                                {jo.location_area && (
                                  <p className="text-xs text-muted-foreground">
                                    {jo.location_area}
                                  </p>
                                )}
                              </TableCell>
                              <TableCell className="text-sm">
                                {jo.category_name || "—"}
                              </TableCell>
                              <TableCell className="text-sm">
                                {jo.property_name || "—"}
                              </TableCell>
                              <TableCell className="text-sm">
                                {jo.requestor_name}
                              </TableCell>
                              <TableCell className="text-sm">
                                {jo.assignee_name || (
                                  <span className="italic text-muted-foreground">
                                    Unassigned
                                  </span>
                                )}
                              </TableCell>
                              <TableCell>
                                <Badge className={getPriorityBadgeClass(jo.priority)}>
                                  {jo.priority}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <StatusSelectCell jobOrder={jo} />
                              </TableCell>
                              <TableCell className="text-right">
                                <JobOrderHistoryModal
                                  jobOrder={jo}
                                  history={jobOrderHistory[jo.id] || []}
                                />
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* TAB 2: TASKS */}
              <TabsContent value="tasks" className="m-0">
                <Card>
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <CardTitle>Corrective Action Tasks</CardTitle>
                      <CardDescription>
                        View tasks and activity history for your properties.
                      </CardDescription>
                    </div>
                    <CreateTaskModal
                      properties={properties}
                      personnel={personnel}
                    />
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="min-w-[220px]">Task</TableHead>
                          <TableHead>Property</TableHead>
                          <TableHead>Assignee</TableHead>
                          <TableHead>Severity</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Due Date</TableHead>
                          <TableHead className="text-right">History</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredTasks.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={7}
                              className="text-center text-muted-foreground py-8"
                            >
                              No tasks found for your properties.
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredTasks.map((task) => (
                            <TableRow key={task.id}>
                              <TableCell className="font-medium text-sm">
                                {task.finding_description}
                              </TableCell>
                              <TableCell className="text-sm">
                                {task.property_name || "—"}
                              </TableCell>
                              <TableCell className="text-sm">
                                {task.assigned_to_name || (
                                  <span className="italic text-muted-foreground">
                                    Unassigned
                                  </span>
                                )}
                              </TableCell>
                              <TableCell>
                                {getSeverityBadge(task.severity)}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">
                                  {task.status || "Unassigned"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap">
                                {task.due_date
                                  ? format(new Date(task.due_date), "MMM d, yyyy")
                                  : "—"}
                              </TableCell>
                              <TableCell className="text-right">
                                <TaskHistoryModal
                                  task={task}
                                  history={taskHistory[task.id] || []}
                                />
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* TAB 3: ROOM CHECKLIST */}
              <TabsContent value="rooms" className="m-0">
                <Card>
                  <CardHeader>
                    <CardTitle>Room Checklist — Today ({todayLabel})</CardTitle>
                    <CardDescription>
                      Daily usage and inspection status across rooms in your
                      properties.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Property</TableHead>
                          <TableHead>Room #</TableHead>
                          <TableHead>Floor / Type</TableHead>
                          <TableHead>Room Status</TableHead>
                          <TableHead>Used Today</TableHead>
                          <TableHead>Checklist Status</TableHead>
                          <TableHead>Checked By</TableHead>
                          <TableHead>Remarks</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredRooms.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={8}
                              className="text-center text-muted-foreground py-8"
                            >
                              No rooms configured for the selected property.
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredRooms.map((r) => (
                            <TableRow key={r.id}>
                              <TableCell className="text-sm">
                                {r.property_name}
                              </TableCell>
                              <TableCell>
                                <div className="font-medium text-sm">
                                  {r.room_number}
                                </div>
                                {r.room_name && (
                                  <div className="text-xs text-muted-foreground">
                                    {r.room_name}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {[r.floor, r.room_type].filter(Boolean).join(" · ") ||
                                  "—"}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">{r.room_status}</Badge>
                              </TableCell>
                              <TableCell>
                                {r.was_used === true ? (
                                  <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                    Yes
                                  </Badge>
                                ) : r.was_used === false ? (
                                  <Badge variant="secondary">No</Badge>
                                ) : (
                                  <Badge variant="outline" className="text-muted-foreground">
                                    Unchecked
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-sm">
                                {r.overall_status || "—"}
                              </TableCell>
                              <TableCell className="text-xs">
                                {r.checked_by_name || "—"}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">
                                {r.remarks || "—"}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* TAB 4: EQUIPMENT & HVAC */}
              <TabsContent value="assets" className="m-0 space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Settings className="h-4 w-4 text-slate-600" />
                      Equipment Inventory ({filteredEquipment.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>Property</TableHead>
                          <TableHead>Room</TableHead>
                          <TableHead>Load Capacity</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredEquipment.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={6}
                              className="text-center text-muted-foreground py-8"
                            >
                              No equipment found for the selected property.
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredEquipment.map((eq) => (
                            <TableRow key={eq.id}>
                              <TableCell>
                                <div className="font-medium text-sm">
                                  {eq.equipment_name}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {eq.equipment_code}
                                </div>
                              </TableCell>
                              <TableCell className="text-sm">
                                {eq.equipment_category}
                              </TableCell>
                              <TableCell className="text-sm">
                                {eq.property_name}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {eq.room_label || "—"}
                              </TableCell>
                              <TableCell className="text-xs">
                                {eq.load_capacity || "—"}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">{eq.status}</Badge>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Wind className="h-4 w-4 text-sky-600" />
                      HVAC Units ({filteredHvac.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Code</TableHead>
                          <TableHead>Unit Name</TableHead>
                          <TableHead>Property</TableHead>
                          <TableHead>Location</TableHead>
                          <TableHead>Type / Capacity</TableHead>
                          <TableHead>Next Service Due</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredHvac.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={7}
                              className="text-center text-muted-foreground py-8"
                            >
                              No HVAC units found for the selected property.
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredHvac.map((h) => (
                            <TableRow key={h.id}>
                              <TableCell className="font-mono text-xs font-semibold">
                                {h.unit_code}
                              </TableCell>
                              <TableCell className="font-medium text-sm">
                                {h.unit_name}
                              </TableCell>
                              <TableCell className="text-sm">
                                {h.property_name}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {h.location_room || "—"}
                              </TableCell>
                              <TableCell className="text-xs">
                                {h.hvac_type}
                                {h.cooling_capacity ? ` · ${h.cooling_capacity}` : ""}
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap">
                                {h.next_service_due
                                  ? format(
                                      new Date(h.next_service_due),
                                      "MMM d, yyyy"
                                    )
                                  : "—"}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">{h.status}</Badge>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* TAB 5: UTILITIES */}
              <TabsContent value="utilities" className="m-0">
                <Card>
                  <CardHeader>
                    <CardTitle>Utilities Monitoring</CardTitle>
                    <CardDescription>
                      Log daily or weekly electricity and water meter readings
                      for your properties.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Property</TableHead>
                          <TableHead>Outlet / Room</TableHead>
                          <TableHead>Utility</TableHead>
                          <TableHead>Latest Reading</TableHead>
                          <TableHead>Multiplier</TableHead>
                          <TableHead>Actual Consumption</TableHead>
                          <TableHead>Occupancy (%)</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredOutlets.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={8}
                              className="text-center text-muted-foreground py-8"
                            >
                              No utility outlets found for the selected property.
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredOutlets.map((outlet) => {
                            const isElectricity =
                              outlet.utility_type === "electricity";
                            return (
                              <TableRow key={outlet.id}>
                                <TableCell className="text-sm">
                                  {outlet.property_name}
                                </TableCell>
                                <TableCell className="font-medium text-sm">
                                  {outlet.outlet_name}
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    className={
                                      isElectricity
                                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                        : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                                    }
                                  >
                                    {isElectricity ? "Electricity" : "Water"}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-sm whitespace-nowrap">
                                  {outlet.latest_reading !== null ? (
                                    `${outlet.latest_reading.toLocaleString(
                                      undefined,
                                      { maximumFractionDigits: 2 }
                                    )} ${outlet.unit}`
                                  ) : (
                                    <span className="text-xs italic text-muted-foreground">
                                      Not read yet
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell className="text-sm whitespace-nowrap">
                                  {isElectricity
                                    ? outlet.is_three_phase
                                      ? `×${outlet.multiplier} (3Φ)`
                                      : "1×"
                                    : "—"}
                                </TableCell>
                                <TableCell className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                  {outlet.total_actual_consumption.toLocaleString(
                                    undefined,
                                    { maximumFractionDigits: 2 }
                                  )}{" "}
                                  {outlet.unit}
                                </TableCell>
                                <TableCell className="text-sm whitespace-nowrap">
                                  {outlet.latest_occupancy_rate !== null
                                    ? `${outlet.latest_occupancy_rate}%`
                                    : "—"}
                                </TableCell>
                                <TableCell className="text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <LogUtilityReadingModal outlet={outlet} />
                                    <UtilityOutletHistoryModal
                                      outlet={outlet}
                                      readings={readingsByOutlet.get(outlet.id) || []}
                                      onPreviewPhoto={(url, title) =>
                                        setLightbox({ url, title })
                                      }
                                    />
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
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>

      {/* Photo Lightbox */}
      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{lightbox?.title}</DialogTitle>
          </DialogHeader>
          {lightbox && (
            <div className="space-y-3">
              <div className="rounded-lg overflow-hidden bg-slate-950 flex items-center justify-center">
                <img
                  src={lightbox.url}
                  alt={lightbox.title}
                  className="max-h-[70vh] w-auto object-contain"
                />
              </div>
              <div className="flex justify-end">
                <a
                  href={lightbox.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-emerald-600 hover:underline"
                >
                  Open full image in new tab
                </a>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
