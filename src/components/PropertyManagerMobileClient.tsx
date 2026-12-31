"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import {
  BedDouble,
  Building2,
  ClipboardList,
  Droplets,
  ListChecks,
  Loader2,
  LogOut,
  Monitor,
  Plus,
  Settings,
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
import type {
  ManagedProperty,
  ManagerEquipmentItem,
  ManagerHvacItem,
  ManagerOption,
  ManagerRoomChecklistItem,
  ManagerTaskItem,
} from "@/components/PropertyManagerPortalClient";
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
import { Textarea } from "@/components/ui/textarea";

type MobileTab = "orders" | "tasks" | "rooms" | "assets" | "utilities";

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
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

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

function renderChangePct(pct: number | null) {
  if (pct === null) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  if (pct > 0) {
    return (
      <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 text-[11px]">
        +{pct.toFixed(1)}%
      </Badge>
    );
  }
  if (pct < 0) {
    return (
      <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[11px]">
        {pct.toFixed(1)}%
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-muted-foreground text-[11px]">
      0%
    </Badge>
  );
}

function MobileNewJobOrderModal({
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
          <Button className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-white" />
        }
      >
        <Plus className="mr-2 h-4 w-4" /> New Job Order
      </DialogTrigger>

      <DialogContent className="w-[94vw] max-w-md max-h-[90vh] overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>Create Job Order</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5 pt-2">
          <div className="space-y-1">
            <Label>Title *</Label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Repair leaking faucet"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label>Category</Label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={selectClassName}
              >
                <option value="">Select...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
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

          <div className="space-y-1">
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

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label>Location / Room</Label>
              <Input
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="2F Rm 201"
              />
            </div>
            <div className="space-y-1">
              <Label>Due Date</Label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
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

          <div className="space-y-1">
            <Label>Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Details for maintenance team..."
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
            helperText="Attach photos or files (optional)."
          />

          <Button
            type="submit"
            className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-white"
            disabled={isSubmitting}
          >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit Job Order
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MobileStatusSelect({ jobOrder }: { jobOrder: JobOrderSummary }) {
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
      className={`h-8 rounded-md border px-2 text-xs font-semibold outline-none disabled:opacity-50 ${getStatusSelectClass(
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

export function PropertyManagerMobileClient({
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
}) {
  const [activeTab, setActiveTab] = useState<MobileTab>("orders");
  const [assetView, setAssetView] = useState<"equipment" | "hvac">("equipment");
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    properties.length === 1 ? properties[0].id : "all"
  );
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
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

  const propertyOrders = useMemo(
    () =>
      jobOrders.filter(
        (jo) => selectedPropertyId === "all" || jo.property_id === selectedPropertyId
      ),
    [jobOrders, selectedPropertyId]
  );

  const filteredOrders = useMemo(
    () =>
      propertyOrders.filter(
        (jo) => orderStatusFilter === "all" || jo.status === orderStatusFilter
      ),
    [propertyOrders, orderStatusFilter]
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
    const openOrders = propertyOrders.filter((j) =>
      ["Submitted", "Approved", "Assigned", "In Progress", "On Hold"].includes(
        j.status
      )
    ).length;

    const openTasks = filteredTasks.filter(
      (t) => t.status !== "Completed" && t.status !== "Closed"
    ).length;

    const roomsTotal = filteredRooms.length;
    const roomsUsed = filteredRooms.filter((r) => r.was_used === true).length;
    const roomsChecked = filteredRooms.filter((r) => r.was_used !== null).length;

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
      openOrders,
      openTasks,
      roomsTotal,
      roomsUsed,
      roomsChecked,
      assetAlerts: equipAlerts + hvacAlerts,
      electricityTotal,
      waterTotal,
    };
  }, [
    propertyOrders,
    filteredTasks,
    filteredRooms,
    filteredEquipment,
    filteredHvac,
    filteredOutlets,
  ]);

  const navItems: {
    id: MobileTab;
    label: string;
    Icon: typeof ClipboardList;
    badge?: number;
  }[] = [
    { id: "orders", label: "Orders", Icon: ClipboardList, badge: kpis.openOrders },
    { id: "tasks", label: "Tasks", Icon: ListChecks, badge: kpis.openTasks },
    { id: "rooms", label: "Rooms", Icon: BedDouble },
    { id: "assets", label: "Assets", Icon: Wrench },
    { id: "utilities", label: "Utilities", Icon: Zap },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Compact Sticky Header */}
      <header className="bg-white dark:bg-slate-900 border-b sticky top-0 z-20 shadow-xs">
        <div className="max-w-lg mx-auto px-3.5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Image
              src="/logo.png"
              alt="Mantis Logo"
              width={78}
              height={24}
              className="h-6 w-auto object-contain shrink-0"
            />
            <div className="border-l pl-2.5 min-w-0">
              <p className="text-xs font-semibold truncate flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                Property Manager
              </p>
              <p className="text-[10px] text-muted-foreground truncate">
                {managerName} · {todayLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Link href="/property-manager?view=desktop">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                title="Switch to Desktop View"
              >
                <Monitor className="h-4 w-4" />
              </Button>
            </Link>
            <form action="/auth/signout" method="post">
              <Button
                variant="ghost"
                size="icon"
                type="submit"
                className="h-8 w-8"
                title="Sign Out"
              >
                <LogOut className="h-4 w-4 text-slate-500" />
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-3.5 pt-3.5 pb-24 space-y-3.5">
        {properties.length === 0 ? (
          <Card className="mt-8">
            <CardHeader className="text-center">
              <Building2 className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
              <CardTitle className="text-lg">No Assigned Properties</CardTitle>
              <CardDescription>
                Ask an administrator to assign properties to your account under{" "}
                <strong>/admin/personnel</strong>.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <>
            {/* Scrollable Property Pills */}
            {properties.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-3.5 px-3.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedPropertyId("all")}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                    selectedPropertyId === "all"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  All ({properties.length})
                </button>
                {properties.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPropertyId(p.id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                      selectedPropertyId === p.id
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {p.property_name}
                  </button>
                ))}
              </div>
            )}

            {/* Compact 2x2 KPI Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border bg-white dark:bg-slate-900 p-3">
                <p className="text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Open Orders</span>
                  <ClipboardList className="h-3.5 w-3.5 text-blue-500" />
                </p>
                <p className="text-xl font-bold mt-1">{kpis.openOrders}</p>
              </div>
              <div className="rounded-xl border bg-white dark:bg-slate-900 p-3">
                <p className="text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Open Tasks</span>
                  <ListChecks className="h-3.5 w-3.5 text-amber-500" />
                </p>
                <p className="text-xl font-bold mt-1">{kpis.openTasks}</p>
              </div>
              <div className="rounded-xl border bg-white dark:bg-slate-900 p-3">
                <p className="text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Rooms Used</span>
                  <BedDouble className="h-3.5 w-3.5 text-emerald-600" />
                </p>
                <p className="text-xl font-bold mt-1">
                  {kpis.roomsUsed}
                  <span className="text-xs font-normal text-muted-foreground">
                    {" "}
                    / {kpis.roomsTotal}
                  </span>
                </p>
              </div>
              <div className="rounded-xl border bg-white dark:bg-slate-900 p-3">
                <p className="text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Asset Alerts</span>
                  <Wrench className="h-3.5 w-3.5 text-slate-500" />
                </p>
                <p className="text-xl font-bold mt-1">{kpis.assetAlerts}</p>
              </div>
            </div>

            {/* Compact Utilities Usage Bar */}
            <div className="rounded-xl border bg-white dark:bg-slate-900 px-3 py-2 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                <Zap className="h-3.5 w-3.5 text-amber-500" />
                {kpis.electricityTotal.toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })}{" "}
                <span className="font-normal text-muted-foreground">kWh</span>
              </div>
              <div className="flex items-center gap-1.5 font-semibold">
                <Droplets className="h-3.5 w-3.5 text-sky-500" />
                {kpis.waterTotal.toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })}{" "}
                <span className="font-normal text-muted-foreground">m³</span>
              </div>
            </div>

            {/* TAB: JOB ORDERS */}
            {activeTab === "orders" && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <MobileNewJobOrderModal
                    properties={properties}
                    defaultPropertyId={selectedPropertyId}
                    categories={jobOrderCategories}
                    personnel={personnelOptions}
                  />
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="all">All Statuses ({propertyOrders.length})</option>
                    {JOB_ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredOrders.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      No job orders found.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-2.5">
                    {filteredOrders.map((jo) => (
                      <Card key={jo.id} className="overflow-hidden">
                        <CardContent className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {jo.reference_number}
                              </p>
                              <p className="font-semibold text-sm leading-snug">
                                {jo.title}
                              </p>
                            </div>
                            <Badge className={getPriorityBadgeClass(jo.priority)}>
                              {jo.priority}
                            </Badge>
                          </div>

                          <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
                            {jo.property_name && <span>{jo.property_name}</span>}
                            {jo.category_name && <span>· {jo.category_name}</span>}
                            {jo.location_area && <span>· {jo.location_area}</span>}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            Req: <span className="text-foreground">{jo.requestor_name}</span>
                            {" · "}
                            Assigned:{" "}
                            <span className="text-foreground">
                              {jo.assignee_name || "Unassigned"}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t">
                            <MobileStatusSelect jobOrder={jo} />
                            <JobOrderHistoryModal
                              jobOrder={jo}
                              history={jobOrderHistory[jo.id] || []}
                            />
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: TASKS */}
            {activeTab === "tasks" && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <CreateTaskModal properties={properties} personnel={personnel} />
                </div>

                {filteredTasks.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      No tasks found for your properties.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-2.5">
                    {filteredTasks.map((task) => (
                      <Card key={task.id}>
                        <CardContent className="p-3.5 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-sm leading-snug">
                              {task.finding_description}
                            </p>
                            {getSeverityBadge(task.severity)}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            {task.property_name || "—"} ·{" "}
                            {task.assigned_to_name || "Unassigned"}
                            {task.due_date
                              ? ` · Due ${format(new Date(task.due_date), "MMM d")}`
                              : ""}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t">
                            <Badge variant="outline">
                              {task.status || "Unassigned"}
                            </Badge>
                            <TaskHistoryModal
                              task={task}
                              history={taskHistory[task.id] || []}
                            />
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: ROOM CHECKLIST */}
            {activeTab === "rooms" && (
              <div className="space-y-2.5">
                {filteredRooms.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      No rooms configured for the selected property.
                    </CardContent>
                  </Card>
                ) : (
                  filteredRooms.map((r) => (
                    <Card key={r.id}>
                      <CardContent className="p-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-sm">
                              Room {r.room_number}
                              {r.room_name ? ` — ${r.room_name}` : ""}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {r.property_name}
                              {r.floor ? ` · ${r.floor}` : ""} · {r.room_type}
                            </p>
                          </div>
                          {r.was_used === true ? (
                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              Used
                            </Badge>
                          ) : r.was_used === false ? (
                            <Badge variant="secondary">Not Used</Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground">
                              Unchecked
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                          <span>Room: {r.room_status}</span>
                          {r.overall_status && <span>· Check: {r.overall_status}</span>}
                          {r.checked_by_name && <span>· By: {r.checked_by_name}</span>}
                        </div>
                        {r.remarks && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 bg-muted/50 rounded px-2 py-1">
                            {r.remarks}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}

            {/* TAB: ASSETS (EQUIPMENT & HVAC) */}
            {activeTab === "assets" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-muted p-1">
                  <button
                    type="button"
                    onClick={() => setAssetView("equipment")}
                    className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      assetView === "equipment"
                        ? "bg-white dark:bg-slate-900 shadow-xs text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Equipment ({filteredEquipment.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetView("hvac")}
                    className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      assetView === "hvac"
                        ? "bg-white dark:bg-slate-900 shadow-xs text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    <Wind className="h-3.5 w-3.5" />
                    HVAC ({filteredHvac.length})
                  </button>
                </div>

                {assetView === "equipment" ? (
                  filteredEquipment.length === 0 ? (
                    <Card>
                      <CardContent className="py-8 text-center text-sm text-muted-foreground">
                        No equipment found.
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredEquipment.map((eq) => (
                        <Card key={eq.id}>
                          <CardContent className="p-3.5 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-mono text-[11px] text-muted-foreground">
                                  {eq.equipment_code}
                                </p>
                                <p className="font-semibold text-sm">
                                  {eq.equipment_name}
                                </p>
                              </div>
                              <Badge variant="outline">{eq.status}</Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {eq.equipment_category} · {eq.property_name}
                              {eq.room_label ? ` · Rm ${eq.room_label}` : ""}
                            </p>
                            {eq.load_capacity && (
                              <p className="text-xs text-muted-foreground">
                                Load Capacity: {eq.load_capacity}
                              </p>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )
                ) : filteredHvac.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      No HVAC units found.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-2.5">
                    {filteredHvac.map((h) => (
                      <Card key={h.id}>
                        <CardContent className="p-3.5 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {h.unit_code}
                              </p>
                              <p className="font-semibold text-sm">
                                {h.unit_name}
                              </p>
                            </div>
                            <Badge variant="outline">{h.status}</Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {h.hvac_type}
                            {h.cooling_capacity ? ` · ${h.cooling_capacity}` : ""} ·{" "}
                            {h.property_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {h.location_room || "No room specified"}
                            {h.next_service_due
                              ? ` · Due ${format(
                                  new Date(h.next_service_due),
                                  "MMM d, yyyy"
                                )}`
                              : ""}
                          </p>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: UTILITIES */}
            {activeTab === "utilities" && (
              <div className="space-y-2.5">
                {filteredOutlets.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      No utility outlets found.
                    </CardContent>
                  </Card>
                ) : (
                  filteredOutlets.map((outlet) => {
                    const isElectricity = outlet.utility_type === "electricity";
                    return (
                      <Card key={outlet.id}>
                        <CardContent className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-sm">
                                {outlet.outlet_name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {outlet.property_name}
                                {isElectricity && outlet.is_three_phase
                                  ? ` · 3Φ ×${outlet.multiplier}`
                                  : ""}
                              </p>
                            </div>
                            <Badge
                              className={
                                isElectricity
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                  : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                              }
                            >
                              {isElectricity ? "Electricity" : "Water"}
                            </Badge>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-xs rounded-lg bg-muted/40 p-2">
                            <div>
                              <p className="text-muted-foreground">Latest</p>
                              <p className="font-semibold">
                                {outlet.latest_reading !== null
                                  ? `${outlet.latest_reading.toLocaleString(
                                      undefined,
                                      { maximumFractionDigits: 1 }
                                    )}`
                                  : "—"}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Actual Used</p>
                              <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {outlet.total_actual_consumption.toLocaleString(
                                  undefined,
                                  { maximumFractionDigits: 1 }
                                )}{" "}
                                {outlet.unit}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">% Change</p>
                              <div className="mt-0.5">
                                {renderChangePct(outlet.consumption_change_pct)}
                              </div>
                            </div>
                          </div>

                          {outlet.latest_occupancy_rate !== null && (
                            <p className="text-xs text-muted-foreground">
                              Occupancy Rate: {outlet.latest_occupancy_rate}%
                            </p>
                          )}

                          <div className="flex items-center justify-end gap-2 pt-1 border-t">
                            <UtilityOutletHistoryModal
                              outlet={outlet}
                              readings={readingsByOutlet.get(outlet.id) || []}
                              onPreviewPhoto={(url, title) =>
                                setLightbox({ url, title })
                              }
                            />
                            <LogUtilityReadingModal outlet={outlet} />
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Fixed Bottom Navigation Bar */}
      <nav className="bg-white dark:bg-slate-900 border-t fixed bottom-0 left-0 right-0 z-20 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
        <div className="max-w-lg mx-auto grid grid-cols-5 h-16">
          {navItems.map(({ id, label, Icon, badge }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  isActive
                    ? "text-emerald-600"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {typeof badge === "number" && badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  )}
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Photo Lightbox */}
      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="w-[94vw] max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-sm">{lightbox?.title}</DialogTitle>
          </DialogHeader>
          {lightbox && (
            <div className="space-y-3">
              <div className="rounded-lg overflow-hidden bg-slate-950 flex items-center justify-center">
                <img
                  src={lightbox.url}
                  alt={lightbox.title}
                  className="max-h-[65vh] w-auto object-contain"
                />
              </div>
              <div className="flex justify-end">
                <a
                  href={lightbox.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-emerald-600 hover:underline"
                >
                  Open full image
                </a>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
