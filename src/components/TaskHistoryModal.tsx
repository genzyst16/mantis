"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import {
  ArrowRightLeft,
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
} from "lucide-react";
import { addTaskHistoryNote } from "@/app/admin/tasks/actions";
import {
  AttachmentGallery,
  normalizeAttachments,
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

export interface TaskHistoryEntry {
  id: string;
  task_id: string;
  event_type: string;
  summary: string;
  details: Record<string, unknown> | null;
  actor_id: string | null;
  actor_name: string;
  created_at: string;
}

interface TaskSummary {
  id: string;
  finding_description: string;
  status: string;
  severity: string;
  property_name: string | null;
  created_by_name: string | null;
  assigned_to_name: string | null;
}

function getEventStyle(eventType: string): {
  label: string;
  badgeClass: string;
  Icon: typeof History;
} {
  switch (eventType) {
    case "created":
      return {
        label: "Created",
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
    case "endorsed":
      return {
        label: "Endorsed",
        badgeClass:
          "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
        Icon: ArrowRightLeft,
      };
    case "taken":
      return {
        label: "Claimed",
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

export function TaskHistoryModal({
  task,
  history,
}: {
  task: TaskSummary;
  history: TaskHistoryEntry[];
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
      const res = await addTaskHistoryNote(task.id, trimmed);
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
        if (!nextOpen) {
          setError(null);
        }
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="text-slate-500 hover:text-emerald-600 gap-1 px-2"
            title="Task History"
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
            Task History
          </DialogTitle>
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100 line-clamp-2 pt-1">
            {task.finding_description}
          </p>
        </DialogHeader>

        {/* Summary strip */}
        <div className="rounded-lg border bg-muted/30 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div>
            <p className="text-muted-foreground">Status</p>
            <Badge variant="outline" className="mt-0.5">
              {task.status || "Unassigned"}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Severity</p>
            <Badge variant="secondary" className="mt-0.5">
              {task.severity}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Property</p>
            <p className="font-medium truncate mt-0.5">
              {task.property_name || "—"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Assignee</p>
            <p className="font-medium truncate mt-0.5">
              {task.assigned_to_name || "Unassigned"}
            </p>
          </div>
        </div>

        {/* Scrollable timeline */}
        <div className="flex-1 overflow-y-auto pr-1 py-2">
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-sm text-muted-foreground">
              <History className="h-8 w-8 mb-2 opacity-40" />
              <p>No history events recorded for this task yet.</p>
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
                const photoUrls: string[] = (() => {
                  if (
                    entry.details &&
                    Array.isArray(entry.details.photo_urls)
                  ) {
                    const list = entry.details.photo_urls.filter(
                      (u): u is string =>
                        typeof u === "string" && u.trim() !== ""
                    );
                    if (list.length > 0) return list;
                  }
                  if (
                    entry.details &&
                    typeof entry.details.photo_url === "string" &&
                    entry.details.photo_url.trim() !== ""
                  ) {
                    return [entry.details.photo_url];
                  }
                  return [];
                })();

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

                      {(() => {
                        const attachments = entry.details
                          ? normalizeAttachments(entry.details.attachments)
                          : [];
                        if (attachments.length > 0) {
                          return <AttachmentGallery attachments={attachments} />;
                        }
                        if (photoUrls.length > 0) {
                          return (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {photoUrls.map((url, idx) => (
                                <a
                                  key={`${entry.id}-photo-${idx}`}
                                  href={url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-block"
                                  title={`Open photo ${idx + 1}`}
                                >
                                  <img
                                    src={url}
                                    alt={`Task attachment ${idx + 1}`}
                                    className="h-16 w-16 rounded border object-cover hover:opacity-80 transition-opacity"
                                  />
                                </a>
                              ))}
                            </div>
                          );
                        }
                        return null;
                      })()}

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
        <form
          onSubmit={handleAddNote}
          className="border-t pt-3 space-y-1.5"
        >
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Input
              value={note}
              onChange={(e) => {
                setError(null);
                setNote(e.target.value);
              }}
              placeholder="Add an activity note or update..."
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
