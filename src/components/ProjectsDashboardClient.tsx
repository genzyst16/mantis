"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import {
  AlertTriangle,
  CheckCircle2,
  Edit,
  FolderKanban,
  History,
  ListChecks,
  Loader2,
  Plus,
  Search,
  Send,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  addProjectMilestone,
  addProjectNote,
  createProject,
  deleteProject,
  deleteProjectMilestone,
  updateProject,
  updateProjectMilestoneStatus,
  updateProjectStatus,
} from "@/app/admin/projects/actions";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export interface ProjectOption {
  id: string;
  label: string;
}

export interface ProjectSummary {
  id: string;
  project_code: string;
  project_name: string;
  description: string | null;
  property_id: string | null;
  property_name: string | null;
  category: string;
  priority: "Low" | "Medium" | "High" | "Critical";
  status: "Planning" | "In Progress" | "On Hold" | "Completed" | "Cancelled";
  manager_id: string | null;
  manager_name: string | null;
  start_date: string | null;
  target_end_date: string | null;
  actual_end_date: string | null;
  budget: number;
  actual_cost: number;
  progress: number;
  created_at: string;
}

export interface ProjectMilestoneItem {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: "Pending" | "In Progress" | "Completed" | "Blocked";
  assigned_to: string | null;
  assignee_name: string | null;
  due_date: string | null;
  completed_at: string | null;
  sort_order: number;
}

export interface ProjectUpdateEntry {
  id: string;
  project_id: string;
  event_type: string;
  summary: string;
  actor_name: string;
  created_at: string;
}

const PROJECT_CATEGORIES = [
  "Renovation",
  "Repair / Rehab",
  "Electrical Upgrade",
  "Plumbing Upgrade",
  "HVAC Retrofit",
  "IT / Network",
  "Safety & Compliance",
  "Expansion",
  "Other",
] as const;

const PROJECT_PRIORITIES = ["Low", "Medium", "High", "Critical"] as const;
const PROJECT_STATUSES = [
  "Planning",
  "In Progress",
  "On Hold",
  "Completed",
  "Cancelled",
] as const;
const MILESTONE_STATUSES = [
  "Pending",
  "In Progress",
  "Completed",
  "Blocked",
] as const;

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

function formatCurrency(value: number): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getPriorityBadgeClass(priority: string): string {
  switch (priority) {
    case "Critical":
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
    case "In Progress":
      return "border-blue-300 bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-300";
    case "On Hold":
      return "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
    case "Cancelled":
      return "border-slate-300 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    default:
      return "border-purple-200 bg-purple-50 text-purple-800 dark:bg-purple-950 dark:text-purple-300";
  }
}

function isProjectOverdue(p: ProjectSummary, todayStr: string): boolean {
  if (!p.target_end_date) return false;
  if (p.status === "Completed" || p.status === "Cancelled") return false;
  return p.target_end_date < todayStr;
}

function CreateProjectModal({
  properties,
  personnel,
  categories,
  defaultPropertyId,
}: {
  properties: ProjectOption[];
  personnel: ProjectOption[];
  categories: string[];
  defaultPropertyId: string;
}) {
  const defaultCategory = categories[0] || "Renovation";
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [category, setCategory] = useState<string>(defaultCategory);
  const [priority, setPriority] =
    useState<(typeof PROJECT_PRIORITIES)[number]>("Medium");
  const [status, setStatus] =
    useState<(typeof PROJECT_STATUSES)[number]>("Planning");
  const [managerId, setManagerId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [targetEndDate, setTargetEndDate] = useState("");
  const [budget, setBudget] = useState("0");
  const [actualCost, setActualCost] = useState("0");

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setProjectName("");
      setDescription("");
      setPropertyId(defaultPropertyId !== "all" ? defaultPropertyId : "");
      setCategory(defaultCategory);
      setPriority("Medium");
      setStatus("Planning");
      setManagerId("");
      setStartDate("");
      setTargetEndDate("");
      setBudget("0");
      setActualCost("0");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await createProject({
      project_name: projectName,
      description,
      property_id: propertyId || null,
      category,
      priority,
      status,
      manager_id: managerId || null,
      start_date: startDate || null,
      target_end_date: targetEndDate || null,
      budget: Number(budget || 0),
      actual_cost: Number(actualCost || 0),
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
        <Plus className="mr-2 h-4 w-4" /> New Project
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Project</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>Project Name *</Label>
            <Input
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. 2nd Floor Room Renovation"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Property</Label>
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className={selectClassName}
              >
                <option value="">All / Company-Wide</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={selectClassName}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(
                    e.target.value as (typeof PROJECT_PRIORITIES)[number]
                  )
                }
                className={selectClassName}
              >
                {PROJECT_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as (typeof PROJECT_STATUSES)[number])
                }
                className={selectClassName}
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Project Manager</Label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Target End Date</Label>
              <Input
                type="date"
                value={targetEndDate}
                onChange={(e) => setTargetEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Budget</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Actual Cost</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={actualCost}
                onChange={(e) => setActualCost(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Description / Scope</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Outline project objectives, deliverables, and notes..."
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
              Create Project
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditProjectModal({
  project,
  properties,
  personnel,
  categories,
  hasMilestones,
}: {
  project: ProjectSummary;
  properties: ProjectOption[];
  personnel: ProjectOption[];
  categories: string[];
  hasMilestones: boolean;
}) {
  const categoryOptions = useMemo(
    () =>
      categories.includes(project.category)
        ? categories
        : [project.category, ...categories],
    [categories, project.category]
  );
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [projectName, setProjectName] = useState(project.project_name);
  const [description, setDescription] = useState(project.description || "");
  const [propertyId, setPropertyId] = useState(project.property_id || "");
  const [category, setCategory] = useState(project.category);
  const [priority, setPriority] = useState(project.priority);
  const [status, setStatus] = useState(project.status);
  const [managerId, setManagerId] = useState(project.manager_id || "");
  const [startDate, setStartDate] = useState(project.start_date || "");
  const [targetEndDate, setTargetEndDate] = useState(
    project.target_end_date || ""
  );
  const [budget, setBudget] = useState(String(project.budget));
  const [actualCost, setActualCost] = useState(String(project.actual_cost));
  const [progress, setProgress] = useState(String(project.progress));

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setProjectName(project.project_name);
      setDescription(project.description || "");
      setPropertyId(project.property_id || "");
      setCategory(project.category);
      setPriority(project.priority);
      setStatus(project.status);
      setManagerId(project.manager_id || "");
      setStartDate(project.start_date || "");
      setTargetEndDate(project.target_end_date || "");
      setBudget(String(project.budget));
      setActualCost(String(project.actual_cost));
      setProgress(String(project.progress));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await updateProject(project.id, {
      project_name: projectName,
      description,
      property_id: propertyId || null,
      category,
      priority,
      status,
      manager_id: managerId || null,
      start_date: startDate || null,
      target_end_date: targetEndDate || null,
      budget: Number(budget || 0),
      actual_cost: Number(actualCost || 0),
      progress: Number(progress || 0),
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
            title="Edit Project"
          />
        }
      >
        <Edit className="h-4 w-4" />
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Project — {project.project_code}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>Project Name *</Label>
            <Input
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Property</Label>
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className={selectClassName}
              >
                <option value="">All / Company-Wide</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={selectClassName}
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(
                    e.target.value as (typeof PROJECT_PRIORITIES)[number]
                  )
                }
                className={selectClassName}
              >
                {PROJECT_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as (typeof PROJECT_STATUSES)[number])
                }
                className={selectClassName}
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Manager</Label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Target End Date</Label>
              <Input
                type="date"
                value={targetEndDate}
                onChange={(e) => setTargetEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Budget</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Actual Cost</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={actualCost}
                onChange={(e) => setActualCost(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Progress (%)</Label>
              <Input
                type="number"
                min="0"
                max="100"
                disabled={hasMilestones}
                value={progress}
                onChange={(e) => setProgress(e.target.value)}
                title={
                  hasMilestones
                    ? "Auto-calculated from milestones"
                    : "Manual progress percentage"
                }
              />
            </div>
          </div>
          {hasMilestones && (
            <p className="text-[11px] text-muted-foreground -mt-2">
              Progress % is automatically calculated from completed milestones.
            </p>
          )}

          <div className="space-y-1.5">
            <Label>Description / Scope</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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
              Save Changes
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProjectDetailsModal({
  project,
  milestones,
  updates,
  personnel,
}: {
  project: ProjectSummary;
  milestones: ProjectMilestoneItem[];
  updates: ProjectUpdateEntry[];
  personnel: ProjectOption[];
}) {
  const [open, setOpen] = useState(false);
  const [msTitle, setMsTitle] = useState("");
  const [msAssignee, setMsAssignee] = useState("");
  const [msDue, setMsDue] = useState("");
  const [addingMs, setAddingMs] = useState(false);
  const [note, setNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    setAddingMs(true);
    const res = await addProjectMilestone(project.id, {
      title: msTitle,
      assigned_to: msAssignee || null,
      due_date: msDue || null,
    });
    setAddingMs(false);
    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      setMsTitle("");
      setMsAssignee("");
      setMsDue("");
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    setAddingNote(true);
    const res = await addProjectNote(project.id, note);
    setAddingNote(false);
    if (res && "error" in res && res.error) {
      alert(res.error);
    } else {
      setNote("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            title="Milestones & Activity Log"
          />
        }
      >
        <ListChecks className="h-3.5 w-3.5" />
        <span>Details</span>
      </DialogTrigger>

      <DialogContent className="sm:max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-emerald-600" />
            {project.project_code} — {project.project_name}
          </DialogTitle>
          {project.description && (
            <p className="text-xs text-muted-foreground pt-1">
              {project.description}
            </p>
          )}
        </DialogHeader>

        <Tabs defaultValue="milestones" className="flex-1 flex flex-col min-h-0">
          <TabsList className="w-fit">
            <TabsTrigger value="milestones">
              Milestones ({milestones.length})
            </TabsTrigger>
            <TabsTrigger value="activity">
              Activity Log ({updates.length})
            </TabsTrigger>
          </TabsList>

          {/* Milestones Tab */}
          <TabsContent
            value="milestones"
            className="flex-1 flex flex-col min-h-0 space-y-3 pt-2"
          >
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {milestones.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground border rounded-lg border-dashed">
                  No milestones yet. Add deliverables below to auto-track
                  project progress.
                </div>
              ) : (
                milestones.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p
                        className={`font-medium text-sm ${
                          m.status === "Completed"
                            ? "line-through text-muted-foreground"
                            : ""
                        }`}
                      >
                        {m.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {m.assignee_name || "Unassigned"}
                        {m.due_date
                          ? ` · Due ${format(new Date(m.due_date), "MMM d, yyyy")}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={m.status}
                        onChange={async (e) => {
                          const res = await updateProjectMilestoneStatus(
                            m.id,
                            e.target.value
                          );
                          if (res && "error" in res && res.error) {
                            alert(res.error);
                          }
                        }}
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs font-medium"
                      >
                        {MILESTONE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-red-500 hover:bg-red-50"
                        onClick={async () => {
                          if (!confirm(`Remove milestone "${m.title}"?`)) return;
                          const res = await deleteProjectMilestone(m.id);
                          if (res && "error" in res && res.error) {
                            alert(res.error);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleAddMilestone}
              className="border-t pt-3 grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <Input
                required
                value={msTitle}
                onChange={(e) => setMsTitle(e.target.value)}
                placeholder="New milestone / deliverable..."
                className="sm:col-span-5 h-9"
              />
              <select
                value={msAssignee}
                onChange={(e) => setMsAssignee(e.target.value)}
                className={`${selectClassName} sm:col-span-3`}
              >
                <option value="">Assignee...</option>
                {personnel.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <Input
                type="date"
                value={msDue}
                onChange={(e) => setMsDue(e.target.value)}
                className="sm:col-span-2 h-9"
              />
              <Button
                type="submit"
                className="sm:col-span-2 h-9 bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={addingMs}
              >
                {addingMs ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Plus className="mr-1 h-3.5 w-3.5" /> Add
                  </>
                )}
              </Button>
            </form>
          </TabsContent>

          {/* Activity Log Tab */}
          <TabsContent
            value="activity"
            className="flex-1 flex flex-col min-h-0 space-y-3 pt-2"
          >
            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5">
              {updates.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground border rounded-lg border-dashed">
                  <History className="h-7 w-7 mx-auto mb-1 opacity-40" />
                  No updates logged yet.
                </div>
              ) : (
                updates.map((u) => (
                  <div key={u.id} className="rounded-lg border p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="capitalize text-[10px]">
                        {u.event_type.replace("_", " ")}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {format(new Date(u.created_at), "MMM d, yyyy h:mm a")}
                      </span>
                    </div>
                    <p className="text-sm">{u.summary}</p>
                    <p className="text-[11px] text-muted-foreground">
                      by {u.actor_name}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddNote} className="border-t pt-3 flex gap-2">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Post a project update or note..."
                disabled={addingNote}
              />
              <Button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                disabled={addingNote || !note.trim()}
              >
                {addingNote ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Send className="mr-1.5 h-4 w-4" />
                )}
                Add Note
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function StatusSelectCell({ project }: { project: ProjectSummary }) {
  const [updating, setUpdating] = useState(false);

  return (
    <select
      value={project.status}
      disabled={updating}
      onChange={async (e) => {
        setUpdating(true);
        const res = await updateProjectStatus(project.id, e.target.value);
        setUpdating(false);
        if (res && "error" in res && res.error) {
          alert(res.error);
        }
      }}
      className={`h-8 rounded-md border px-2 text-xs font-semibold outline-none disabled:opacity-50 ${getStatusSelectClass(
        project.status
      )}`}
    >
      {PROJECT_STATUSES.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  );
}

function DeleteProjectButton({ project }: { project: ProjectSummary }) {
  const [deleting, setDeleting] = useState(false);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
      disabled={deleting}
      title="Delete Project"
      onClick={async () => {
        if (
          !confirm(
            `Delete project "${project.project_name}" (${project.project_code}) and all its milestones and updates?`
          )
        ) {
          return;
        }
        setDeleting(true);
        const res = await deleteProject(project.id);
        setDeleting(false);
        if (res && "error" in res && res.error) {
          alert(res.error);
        }
      }}
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}

export function ProjectsDashboardClient({
  projects,
  milestonesByProject,
  updatesByProject,
  properties,
  personnel,
  categories,
}: {
  projects: ProjectSummary[];
  milestonesByProject: Record<string, ProjectMilestoneItem[]>;
  updatesByProject: Record<string, ProjectUpdateEntry[]>;
  properties: ProjectOption[];
  personnel: ProjectOption[];
  categories?: string[];
}) {
  const categoryOptions = useMemo(
    () =>
      categories && categories.length > 0
        ? categories
        : [...PROJECT_CATEGORIES],
    [categories]
  );
  const filterCategoryOptions = useMemo(
    () =>
      Array.from(
        new Set([...categoryOptions, ...projects.map((p) => p.category)])
      ).sort((a, b) => a.localeCompare(b)),
    [categoryOptions, projects]
  );
  const [selectedPropertyId, setSelectedPropertyId] = useState("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const todayStr = new Date().toISOString().split("T")[0];

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (selectedPropertyId !== "all" && p.property_id !== selectedPropertyId) {
        return false;
      }
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (priorityFilter !== "all" && p.priority !== priorityFilter) {
        return false;
      }
      if (categoryFilter !== "all" && p.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = [
          p.project_code,
          p.project_name,
          p.description || "",
          p.category,
          p.property_name || "",
          p.manager_name || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    projects,
    selectedPropertyId,
    statusFilter,
    priorityFilter,
    categoryFilter,
    search,
  ]);

  const kpis = useMemo(() => {
    const active = filteredProjects.filter((p) =>
      ["Planning", "In Progress", "On Hold"].includes(p.status)
    ).length;
    const completed = filteredProjects.filter(
      (p) => p.status === "Completed"
    ).length;
    const overdue = filteredProjects.filter((p) =>
      isProjectOverdue(p, todayStr)
    ).length;
    const totalBudget = filteredProjects.reduce((s, p) => s + p.budget, 0);
    const totalSpent = filteredProjects.reduce((s, p) => s + p.actual_cost, 0);
    return { active, completed, overdue, totalBudget, totalSpent };
  }, [filteredProjects, todayStr]);

  const excelData = filteredProjects.map((p) => ({
    Code: p.project_code,
    Project: p.project_name,
    Category: p.category,
    Property: p.property_name || "Company-Wide",
    Manager: p.manager_name || "Unassigned",
    "Start Date": p.start_date || "",
    "Target End": p.target_end_date || "",
    "Progress (%)": p.progress,
    Budget: p.budget,
    "Actual Cost": p.actual_cost,
    Priority: p.priority,
    Status: p.status,
  }));

  const pdfColumns = [
    "Code",
    "Project",
    "Property",
    "Manager",
    "Target",
    "Progress",
    "Budget / Spent",
    "Status",
  ];
  const pdfRows = filteredProjects.map((p) => [
    p.project_code,
    p.project_name,
    p.property_name || "Company-Wide",
    p.manager_name || "Unassigned",
    p.target_end_date || "—",
    `${p.progress}%`,
    `${formatCurrency(p.budget)} / ${formatCurrency(p.actual_cost)}`,
    p.status,
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Project Management
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Plan, track milestones, monitor budgets, and manage facility
            projects across properties.
          </p>
        </div>

        <CreateProjectModal
          properties={properties}
          personnel={personnel}
          categories={categoryOptions}
          defaultPropertyId={selectedPropertyId}
        />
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
            {p.label}
          </button>
        ))}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Active Projects</span>
              <FolderKanban className="h-4 w-4 text-blue-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.active}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Completed</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.completed}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Overdue</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl">{kpis.overdue}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Budget / Spent</span>
              <Wallet className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-lg">
              {formatCurrency(kpis.totalBudget)}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Spent: {formatCurrency(kpis.totalSpent)}
            </p>
          </CardHeader>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, name, manager..."
            className="pl-8"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Statuses</option>
          {PROJECT_STATUSES.map((s) => (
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
          {PROJECT_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Categories</option>
          {filterCategoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Projects Table */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle>Projects</CardTitle>
            <CardDescription>
              Showing {filteredProjects.length} of {projects.length} project(s).
            </CardDescription>
          </div>
          <ExportButtons
            filename="MANTIS_Projects"
            pdfTitle="MANTIS Project Management Report"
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
                <TableHead className="min-w-[190px]">Project</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Timeline</TableHead>
                <TableHead className="min-w-[130px]">Progress</TableHead>
                <TableHead>Budget / Spent</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="text-center text-slate-500 py-10"
                  >
                    No projects found. Click &ldquo;New Project&rdquo; to get
                    started.
                  </TableCell>
                </TableRow>
              ) : (
                filteredProjects.map((project) => {
                  const milestones = milestonesByProject[project.id] || [];
                  const updates = updatesByProject[project.id] || [];
                  const completedMs = milestones.filter(
                    (m) => m.status === "Completed"
                  ).length;
                  const overdue = isProjectOverdue(project, todayStr);
                  const overBudget =
                    project.budget > 0 && project.actual_cost > project.budget;

                  return (
                    <TableRow key={project.id}>
                      <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                        {project.project_code}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-sm">
                          {project.project_name}
                        </p>
                        <Badge
                          variant="outline"
                          className="mt-0.5 text-[10px] font-normal"
                        >
                          {project.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {project.property_name || "Company-Wide"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {project.manager_name || (
                          <span className="italic text-muted-foreground">
                            Unassigned
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        <div>
                          {project.start_date
                            ? format(new Date(project.start_date), "MMM d, yyyy")
                            : "—"}
                        </div>
                        <div className="text-muted-foreground">
                          to{" "}
                          {project.target_end_date
                            ? format(
                                new Date(project.target_end_date),
                                "MMM d, yyyy"
                              )
                            : "—"}
                        </div>
                        {overdue && (
                          <Badge
                            variant="destructive"
                            className="mt-0.5 text-[10px] px-1.5 py-0"
                          >
                            Overdue
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold">{project.progress}%</span>
                          {milestones.length > 0 && (
                            <span className="text-muted-foreground">
                              {completedMs}/{milestones.length}
                            </span>
                          )}
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              project.progress >= 100
                                ? "bg-emerald-600"
                                : "bg-blue-600"
                            }`}
                            style={{ width: `${project.progress}%` }}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        <div className="font-medium">
                          {formatCurrency(project.budget)}
                        </div>
                        <div
                          className={
                            overBudget
                              ? "text-red-600 dark:text-red-400 font-semibold"
                              : "text-muted-foreground"
                          }
                        >
                          Spent: {formatCurrency(project.actual_cost)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={getPriorityBadgeClass(project.priority)}
                        >
                          {project.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <StatusSelectCell project={project} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <ProjectDetailsModal
                            project={project}
                            milestones={milestones}
                            updates={updates}
                            personnel={personnel}
                          />
                          <EditProjectModal
                            project={project}
                            properties={properties}
                            personnel={personnel}
                            categories={categoryOptions}
                            hasMilestones={milestones.length > 0}
                          />
                          <DeleteProjectButton project={project} />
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
