"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import {
  CheckCircle2,
  History,
  Loader2,
  Lock,
  MessageSquarePlus,
  Pencil,
  PlusCircle,
  RefreshCw,
  Send,
  UserCheck,
  XCircle,
} from "lucide-react";
import { addJobOrderHistoryNote } from "@/app/admin/job-orders/actions";
import {
  AttachmentGallery,
  normalizeAttachments,
  type UploadedAttachment,
} from "@/components/AttachmentUploader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export interface JobOrderHistoryEntry {
  id: string;
  job_order_id: string;
  event_type: string;
  summary: string;
  details: Record<string, unknown> | null;
  actor_id: string | null;
  actor_name: string;
  created_at: string;
}

export interface JobOrderSummary {
  id: string;
  reference_number: string;
  title: string;
  description: string | null;
  category_id: string | null;
  category_name: string | null;
  property_id: string | null;
  property_name: string | null;
  location_area: string | null;
  priority: "Low" | "Medium" | "High" | "Urgent";
  status: string;
  requested_by: string;
  requestor_name: string;
  assigned_to: string | null;
  assignee_name: string | null;
  due_date: string | null;
  completed_at: string | null;
  resolution_notes: string | null;
  attachment_urls?: UploadedAttachment[] | unknown;
  created_at: string;
}

function getEventStyle(eventType: string): {
  label: string;
  badgeClass: string;
  Icon: typeof History;
} {
  switch (eventType) {
    case "created":
      return {
        label: "Submitted",
        badgeClass:
          "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
        Icon: PlusCircle,
      };
    case "updated":
      return {
        label: "Updated",
        badgeClass:
          "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
        Icon: Pencil,
      };
    case "status_changed":
      return {
        label: "Status",
        badgeClass:
          "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
        Icon: RefreshCw,
      };
    case "assigned":
      return {
        label: "Assigned",
        badgeClass:
          "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300",
        Icon: UserCheck,
      };
    case "completed":
      return {
        label: "Completed",
        badgeClass:
          "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
        Icon: CheckCircle2,
      };
    case "closed":
      return {
        label: "Closed",
        badgeClass:
          "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
        Icon: Lock,
      };
    case "rejected":
      return {
        label: "Rejected",
        badgeClass:
          "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
        Icon: XCircle,
      };
    case "comment":
      return {
        label: "Note",
        badgeClass:
          "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
        Icon: MessageSquarePlus,
      };
    default:
      return {
        label: eventType,
        badgeClass:
          "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        Icon: History,
      };
  }
}

export function JobOrderHistoryModal({
  jobOrder,
  history,
}: {
  jobOrder: JobOrderSummary;
  history: JobOrderHistoryEntry[];
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = note.trim();
    if (!trimmed) {
      setError("Please enter a note.");
      return;
    }

    startTransition(async () => {
      const res = await addJobOrderHistoryNote(jobOrder.id, trimmed);
      if (res && "error" in res && res.error) {
        setError(res.error);
      } else {
        setNote("");
      }
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setError(null);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="text-slate-500 hover:text-emerald-600 gap-1 px-2"
            title="Job Order History"
          />
        }
      >
        <History className="h-4 w-4" />
        {history.length > 0 && (
          <span className="text-xs font-medium tabular-nums">
            {history.length}
          </span>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-600" />
            <span>History — {jobOrder.reference_number}</span>
          </DialogTitle>
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100 line-clamp-2 pt-1">
            {jobOrder.title}
          </p>
        </DialogHeader>

        {/* Summary strip */}
        <div className="rounded-lg border bg-muted/30 p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <div>
            <p className="text-muted-foreground">Status</p>
            <Badge variant="outline" className="mt-0.5">
              {jobOrder.status}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Priority</p>
            <Badge variant="secondary" className="mt-0.5">
              {jobOrder.priority}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Category</p>
            <p className="font-medium truncate mt-0.5">
              {jobOrder.category_name || "—"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Property</p>
            <p className="font-medium truncate mt-0.5">
              {jobOrder.property_name || "—"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Requestor</p>
            <p className="font-medium truncate mt-0.5">
              {jobOrder.requestor_name}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Assignee</p>
            <p className="font-medium truncate mt-0.5">
              {jobOrder.assignee_name || "Unassigned"}
            </p>
          </div>
          {normalizeAttachments(jobOrder.attachment_urls).length > 0 && (
            <div className="col-span-2 sm:col-span-3 pt-1 border-t">
              <p className="text-muted-foreground mb-1">Attachments</p>
              <AttachmentGallery
                attachments={normalizeAttachments(jobOrder.attachment_urls)}
              />
            </div>
          )}
        </div>

        {/* Timeline */}
        <div className="flex-1 overflow-y-auto pr-1 py-2">
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-sm text-muted-foreground">
              <History className="h-8 w-8 mb-2 opacity-40" />
              <p>No history events recorded for this job order yet.</p>
            </div>
          ) : (
            <ol className="relative border-l border-slate-200 dark:border-slate-800 ml-3 space-y-4">
              {history.map((entry) => {
                const { label, badgeClass, Icon } = getEventStyle(
                  entry.event_type
                );
                const remarks =
                  entry.event_type !== "comment" &&
                  entry.details &&
                  typeof entry.details.remarks === "string" &&
                  entry.details.remarks.trim() !== ""
                    ? entry.details.remarks
                    : null;

                return (
                  <li key={entry.id} className="ml-5">
                    <span className="absolute -left-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-background border border-slate-300 dark:border-slate-700">
                      <Icon className="h-3 w-3 text-slate-600 dark:text-slate-300" />
                    </span>

                    <div className="rounded-lg border bg-card p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge className={badgeClass}>{label}</Badge>
                        <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                          {format(
                            new Date(entry.created_at),
                            "MMM d, yyyy h:mm a"
                          )}
                        </span>
                      </div>

                      <p className="text-sm text-slate-800 dark:text-slate-100">
                        {entry.summary}
                      </p>

                      {remarks && (
                        <div className="rounded-md bg-muted/50 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {remarks}
                        </div>
                      )}

                      {entry.details &&
                        normalizeAttachments(entry.details.attachments).length >
                          0 && (
                          <AttachmentGallery
                            attachments={normalizeAttachments(
                              entry.details.attachments
                            )}
                          />
                        )}

                      <p className="text-[11px] text-muted-foreground">
                        by {entry.actor_name}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Add Note Form */}
        <form onSubmit={handleAddNote} className="border-t pt-3 space-y-1.5">
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Input
              value={note}
              onChange={(e) => {
                setError(null);
                setNote(e.target.value);
              }}
              placeholder="Add a comment or status note..."
              disabled={isPending}
            />
            <Button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
              disabled={isPending || !note.trim()}
            >
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-4 w-4" />
              )}
              Add Note
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
