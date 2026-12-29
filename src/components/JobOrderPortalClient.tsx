"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  LogOut,
  Plus,
} from "lucide-react";
import { createJobOrder } from "@/app/admin/job-orders/actions";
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
  JobOrderHistoryModal,
  type JobOrderHistoryEntry,
  type JobOrderSummary,
} from "./JobOrderHistoryModal";

interface PortalOption {
  id: string;
  label: string;
}

const JOB_ORDER_PRIORITIES = ["Low", "Medium", "High", "Urgent"] as const;
const STATUS_FILTERS = [
  "All",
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
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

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

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case "Completed":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
    case "Closed":
      return "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200";
    case "In Progress":
      return "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300";
    case "Assigned":
      return "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300";
    case "Approved":
      return "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300";
    case "On Hold":
      return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
    case "Rejected":
      return "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  }
}

function NewJobOrderRequestModal({
  categories,
  properties,
}: {
  categories: PortalOption[];
  properties: PortalOption[];
}) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [priority, setPriority] =
    useState<(typeof JOB_ORDER_PRIORITIES)[number]>("Medium");
  const [description, setDescription] = useState("");

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setTitle("");
      setCategoryId("");
      setPropertyId("");
      setLocationArea("");
      setPriority("Medium");
      setDescription("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await createJobOrder({
      title,
      description,
      category_id: categoryId || null,
      property_id: propertyId || null,
      location_area: locationArea,
      priority,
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
          <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" />
        }
      >
        <Plus className="mr-2 h-4 w-4" /> New Job Order Request
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>File a Job Order Request</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>Request Title *</Label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Aircon not cooling in Room 102"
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
                placeholder="e.g. 1F Room 102"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Description / Details</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue or work needed..."
              rows={3}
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
              Submit Request
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function JobOrderPortalClient({
  jobOrders,
  historyByJobOrder,
  categories,
  properties,
  homeHref,
  requestorName,
  isEmbedded = false,
}: {
  jobOrders: JobOrderSummary[];
  historyByJobOrder: Record<string, JobOrderHistoryEntry[]>;
  categories: PortalOption[];
  properties: PortalOption[];
  homeHref: string;
  requestorName: string;
  isEmbedded?: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [embeddedMode, setEmbeddedMode] = useState<boolean>(isEmbedded);

  useEffect(() => {
    try {
      if (window.self !== window.top) {
        setEmbeddedMode(true);
      }
    } catch {
      setEmbeddedMode(true);
    }
  }, []);

  const filtered = useMemo(() => {
    if (statusFilter === "All") return jobOrders;
    return jobOrders.filter((j) => j.status === statusFilter);
  }, [jobOrders, statusFilter]);

  const kpis = useMemo(() => {
    const total = jobOrders.length;
    const active = jobOrders.filter((j) =>
      ["Submitted", "Approved", "Assigned", "In Progress", "On Hold"].includes(
        j.status
      )
    ).length;
    const completed = jobOrders.filter((j) =>
      ["Completed", "Closed"].includes(j.status)
    ).length;
    return { total, active, completed };
  }, [jobOrders]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Sticky Portal Header (hidden when embedded in Acumatica ERP) */}
      {!embeddedMode && (
        <header className="bg-white dark:bg-slate-900 border-b sticky top-0 z-10 shadow-xs">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Image
                src="/logo.png"
                alt="Mantis Logo"
                width={96}
                height={30}
                className="h-7 w-auto object-contain shrink-0"
              />
              <div className="border-l pl-3 min-w-0 hidden sm:block">
                <p className="text-sm font-semibold truncate">
                  Job Order Request Portal
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  Signed in as {requestorName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link href={homeHref}>
                <Button variant="outline" size="sm">
                  <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                  {homeHref === "/admin" ? "Admin" : "Dashboard"}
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
      )}

      <main
        className={`flex-1 max-w-6xl w-full mx-auto ${
          embeddedMode ? "px-3 sm:px-4 py-4 space-y-4" : "px-4 sm:px-6 py-6 space-y-6"
        }`}
      >
        {/* Title & CTA */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              My Job Order Requests
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Submit new requests and track the status and history of the Job Orders you filed.
            </p>
          </div>

          <NewJobOrderRequestModal
            categories={categories}
            properties={properties}
          />
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                <span>My Requests</span>
                <ClipboardList className="h-4 w-4 text-slate-500" />
              </CardDescription>
              <CardTitle className="text-2xl">{kpis.total}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                <span>Active / In Progress</span>
                <Clock className="h-4 w-4 text-amber-500" />
              </CardDescription>
              <CardTitle className="text-2xl">{kpis.active}</CardTitle>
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

        {/* Status Filter Pills */}
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((s) => (
            <Button
              key={s}
              type="button"
              size="sm"
              variant={statusFilter === s ? "default" : "outline"}
              onClick={() => setStatusFilter(s)}
              className={
                statusFilter === s
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : undefined
              }
            >
              {s}
            </Button>
          ))}
        </div>

        {/* Request Table */}
        <Card>
          <CardHeader>
            <CardTitle>Filed Requests</CardTitle>
            <CardDescription>
              Only Job Order Requests filed under your account are shown here.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ref #</TableHead>
                  <TableHead className="min-w-[200px]">Request</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Assigned To</TableHead>
                  <TableHead>Filed</TableHead>
                  <TableHead className="text-right">History</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="text-center text-slate-500 py-10"
                    >
                      No job order requests found. Click &ldquo;New Job Order Request&rdquo; to file one.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((jo) => (
                    <TableRow key={jo.id}>
                      <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                        {jo.reference_number}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-sm">{jo.title}</p>
                        {jo.description && (
                          <p className="text-xs text-muted-foreground line-clamp-1">
                            {jo.description}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {jo.category_name || "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div>{jo.property_name || "—"}</div>
                        {jo.location_area && (
                          <div className="text-[11px] text-muted-foreground">
                            {jo.location_area}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge className={getPriorityBadgeClass(jo.priority)}>
                          {jo.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className={getStatusBadgeClass(jo.status)}>
                          {jo.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {jo.assignee_name || (
                          <span className="text-muted-foreground italic">
                            Pending
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {format(new Date(jo.created_at), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell className="text-right">
                        <JobOrderHistoryModal
                          jobOrder={jo}
                          history={historyByJobOrder[jo.id] || []}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
