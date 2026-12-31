"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Edit,
  ExternalLink,
  Loader2,
  PlayCircle,
  Plus,
  Search,
  Settings2,
  Trash2,
} from "lucide-react";
import {
  createJobOrder,
  deleteJobOrder,
  updateJobOrder,
  updateJobOrderStatus,
} from "@/app/admin/job-orders/actions";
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
import { Textarea } from "@/components/ui/textarea";
import {
  AttachmentUploader,
  revokeAttachmentUrls,
  uploadAttachmentsToStorage,
  type AttachmentItem,
} from "./AttachmentUploader";
import {
  JobOrderHistoryModal,
  type JobOrderHistoryEntry,
  type JobOrderSummary,
} from "./JobOrderHistoryModal";

export interface JobOrderOption {
  id: string;
  label: string;
  is_active?: boolean;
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

function CreateJobOrderModal({
  categories,
  properties,
  personnel,
}: {
  categories: JobOrderOption[];
  properties: JobOrderOption[];
  personnel: JobOrderOption[];
}) {
  const activeCategories = categories.filter((c) => c.is_active !== false);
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
      setPropertyId("");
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
              placeholder="e.g. Repair leaking faucet in Room 204"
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
                {activeCategories.map((c) => (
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
              <Label>Property</Label>
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className={selectClassName}
              >
                <option value="">Select property...</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Location / Room</Label>
              <Input
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="e.g. 2F Room 204"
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
            <Label>Description / Details</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide details about the job order request..."
              rows={3}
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

function EditJobOrderModal({
  jobOrder,
  categories,
  properties,
  personnel,
}: {
  jobOrder: JobOrderSummary;
  categories: JobOrderOption[];
  properties: JobOrderOption[];
  personnel: JobOrderOption[];
}) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState(jobOrder.title);
  const [description, setDescription] = useState(jobOrder.description || "");
  const [categoryId, setCategoryId] = useState(jobOrder.category_id || "");
  const [propertyId, setPropertyId] = useState(jobOrder.property_id || "");
  const [locationArea, setLocationArea] = useState(jobOrder.location_area || "");
  const [priority, setPriority] = useState(jobOrder.priority);
  const [assignedTo, setAssignedTo] = useState(jobOrder.assigned_to || "");
  const [dueDate, setDueDate] = useState(
    jobOrder.due_date ? jobOrder.due_date.split("T")[0] : ""
  );
  const [resolutionNotes, setResolutionNotes] = useState(
    jobOrder.resolution_notes || ""
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setTitle(jobOrder.title);
      setDescription(jobOrder.description || "");
      setCategoryId(jobOrder.category_id || "");
      setPropertyId(jobOrder.property_id || "");
      setLocationArea(jobOrder.location_area || "");
      setPriority(jobOrder.priority);
      setAssignedTo(jobOrder.assigned_to || "");
      setDueDate(jobOrder.due_date ? jobOrder.due_date.split("T")[0] : "");
      setResolutionNotes(jobOrder.resolution_notes || "");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await updateJobOrder(jobOrder.id, {
      title,
      description,
      category_id: categoryId || null,
      property_id: propertyId || null,
      location_area: locationArea,
      priority,
      assigned_to: assignedTo || null,
      due_date: dueDate || null,
      resolution_notes: resolutionNotes,
    });
    setIsSubmitting(false);

    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            title="Edit Job Order"
          />
        }
      >
        <Edit className="h-4 w-4" />
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Job Order — {jobOrder.reference_number}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>Title / Request Summary *</Label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
                <option value="">None</option>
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
              <Label>Property</Label>
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className={selectClassName}
              >
                <option value="">None</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Location / Room</Label>
              <Input
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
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
              rows={2}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Resolution Notes</Label>
            <Textarea
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Notes on completion or action taken..."
              rows={2}
            />
          </div>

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
              Save Changes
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

function AcumaticaEmbedInfoModal() {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState("https://your-mantis-domain.vercel.app");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const items = [
    {
      key: "instance",
      label: "Acumatica Instance URL",
      value: "https://hhg.p4pclouderp.com/PRD",
    },
    {
      key: "redirect",
      label: "Redirect URI (SM303010 Connected Applications)",
      value: `${origin}/api/auth/acumatica/callback`,
    },
    {
      key: "embed",
      label: "Embed URL (SM200520 Site Map Workspace)",
      value: `${origin}/job-orders?embed=1&sso=acumatica`,
    },
    {
      key: "scopes",
      label: "Required Flow & Scopes",
      value: "Authorization Code · openid profile email",
    },
  ];

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore clipboard failures
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Settings2 className="mr-2 h-4 w-4" /> Acumatica SSO &amp; Embed
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Acumatica ERP SSO &amp; Embed Setup</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 pt-2 text-sm">
          <p className="text-xs text-muted-foreground">
            Configure a Connected Application in Acumatica (<strong>SM303010</strong>),
            then set <code>ACUMATICA_CLIENT_ID</code> and{" "}
            <code>ACUMATICA_CLIENT_SECRET</code> in your deployment environment.
          </p>

          {items.map((item) => (
            <div key={item.key} className="space-y-1">
              <Label className="text-xs text-muted-foreground">
                {item.label}
              </Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={item.value} className="font-mono text-xs" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => handleCopy(item.key, item.value)}
                >
                  {copiedKey === item.key ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeleteJobOrderButton({ jobOrder }: { jobOrder: JobOrderSummary }) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (
      !confirm(
        `Delete job order "${jobOrder.reference_number}" (${jobOrder.title}) and its history?`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    const res = await deleteJobOrder(jobOrder.id);
    setIsDeleting(false);
    if (res && "error" in res && res.error) {
      alert(res.error);
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
      onClick={handleDelete}
      disabled={isDeleting}
      title="Delete Job Order"
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}

export function JobOrdersAdminClient({
  jobOrders,
  historyByJobOrder,
  categories,
  properties,
  personnel,
}: {
  jobOrders: JobOrderSummary[];
  historyByJobOrder: Record<string, JobOrderHistoryEntry[]>;
  categories: JobOrderOption[];
  properties: JobOrderOption[];
  personnel: JobOrderOption[];
}) {
  const [search, setSearch] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");

  const filteredJobOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobOrders.filter((jo) => {
      if (propertyFilter !== "all" && jo.property_id !== propertyFilter) {
        return false;
      }
      if (categoryFilter !== "all" && jo.category_id !== categoryFilter) {
        return false;
      }
      if (statusFilter !== "all" && jo.status !== statusFilter) {
        return false;
      }
      if (priorityFilter !== "all" && jo.priority !== priorityFilter) {
        return false;
      }
      if (q) {
        const hay = [
          jo.reference_number,
          jo.title,
          jo.description || "",
          jo.requestor_name,
          jo.assignee_name || "",
          jo.location_area || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    jobOrders,
    search,
    propertyFilter,
    categoryFilter,
    statusFilter,
    priorityFilter,
  ]);

  const kpis = useMemo(() => {
    const total = filteredJobOrders.length;
    const open = filteredJobOrders.filter((j) =>
      ["Submitted", "Approved", "Assigned", "On Hold"].includes(j.status)
    ).length;
    const inProgress = filteredJobOrders.filter(
      (j) => j.status === "In Progress"
    ).length;
    const completed = filteredJobOrders.filter((j) =>
      ["Completed", "Closed"].includes(j.status)
    ).length;
    return { total, open, inProgress, completed };
  }, [filteredJobOrders]);

  const excelData = filteredJobOrders.map((jo) => ({
    "Ref #": jo.reference_number,
    Title: jo.title,
    Category: jo.category_name || "",
    Property: jo.property_name || "",
    Location: jo.location_area || "",
    Requestor: jo.requestor_name,
    Assignee: jo.assignee_name || "Unassigned",
    Priority: jo.priority,
    Status: jo.status,
    "Due Date": jo.due_date ? format(new Date(jo.due_date), "yyyy-MM-dd") : "",
    Filed: format(new Date(jo.created_at), "yyyy-MM-dd HH:mm"),
    "Resolution Notes": jo.resolution_notes || "",
  }));

  const pdfColumns = [
    "Ref #",
    "Title",
    "Category",
    "Property",
    "Requestor",
    "Assignee",
    "Priority",
    "Status",
  ];
  const pdfRows = filteredJobOrders.map((jo) => [
    jo.reference_number,
    jo.title,
    jo.category_name || "—",
    jo.property_name || "—",
    jo.requestor_name,
    jo.assignee_name || "Unassigned",
    jo.priority,
    jo.status,
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Job Orders
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Review, assign, track status, and inspect full history for all Job Order Requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AcumaticaEmbedInfoModal />
          <Link href="/job-orders">
            <Button variant="outline">
              <ExternalLink className="mr-2 h-4 w-4" /> Request Portal
            </Button>
          </Link>
          <CreateJobOrderModal
            categories={categories}
            properties={properties}
            personnel={personnel}
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Job Orders</span>
              <ClipboardList className="h-4 w-4 text-slate-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Open / Pending</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.open}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>In Progress</span>
              <PlayCircle className="h-4 w-4 text-purple-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.inProgress}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Completed / Closed</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.completed}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ref, title, requestor..."
            className="pl-8"
          />
        </div>
        <select
          value={propertyFilter}
          onChange={(e) => setPropertyFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Properties</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Statuses</option>
          {JOB_ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Priorities</option>
          {JOB_ORDER_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {/* Table Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle>All Job Orders</CardTitle>
            <CardDescription>
              Showing {filteredJobOrders.length} of {jobOrders.length} job order(s).
            </CardDescription>
          </div>
          <ExportButtons
            filename="MANTIS_Job_Orders"
            pdfTitle="MANTIS Job Orders Report"
            pdfColumns={pdfColumns}
            pdfRows={pdfRows}
            excelData={excelData}
          />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ref #</TableHead>
                <TableHead className="min-w-[200px]">Job Order</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Requestor</TableHead>
                <TableHead>Assignee</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredJobOrders.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="text-center text-slate-500 py-10"
                  >
                    No job orders found matching your filters.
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
                      {jo.category_name || (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {jo.property_name || (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">{jo.requestor_name}</TableCell>
                    <TableCell className="text-sm">
                      {jo.assignee_name || (
                        <span className="text-muted-foreground italic">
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
                    <TableCell className="text-xs whitespace-nowrap">
                      {jo.due_date
                        ? format(new Date(jo.due_date), "MMM d, yyyy")
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <JobOrderHistoryModal
                          jobOrder={jo}
                          history={historyByJobOrder[jo.id] || []}
                        />
                        <EditJobOrderModal
                          jobOrder={jo}
                          categories={categories}
                          properties={properties}
                          personnel={personnel}
                        />
                        <DeleteJobOrderButton jobOrder={jo} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
