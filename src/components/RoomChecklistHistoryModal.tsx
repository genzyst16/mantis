"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  DoorClosed,
  History,
  MessageSquare,
  Pencil,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface RoomChecklistHistoryEntry {
  id: string;
  room_id: string;
  property_id: string;
  check_date: string;
  event_type: string;
  summary: string;
  details: Record<string, unknown> | null;
  actor_id: string | null;
  actor_name: string;
  created_at: string;
}

function getEventStyle(eventType: string): {
  label: string;
  badgeClass: string;
  Icon: typeof History;
} {
  switch (eventType) {
    case "checked":
      return {
        label: "Checked",
        badgeClass:
          "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
        Icon: ClipboardCheck,
      };
    case "updated":
      return {
        label: "Updated",
        badgeClass:
          "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
        Icon: Pencil,
      };
    case "marked_not_used":
      return {
        label: "Not Used",
        badgeClass:
          "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
        Icon: DoorClosed,
      };
    case "finding_cleared":
      return {
        label: "Finding Cleared",
        badgeClass:
          "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
        Icon: CheckCircle2,
      };
    case "comment":
      return {
        label: "Note",
        badgeClass:
          "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
        Icon: MessageSquare,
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

function extractIssueList(
  details: Record<string, unknown> | null,
  key: "issues" | "original_issues"
): { label: string; note?: string }[] {
  if (!details || !Array.isArray(details[key])) return [];
  return (details[key] as unknown[])
    .filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
    .map((i) => ({
      label: typeof i.label === "string" ? i.label : "Item",
      note: typeof i.note === "string" && i.note.trim() ? i.note.trim() : undefined,
    }));
}

export function RoomChecklistHistoryModal({
  roomLabel,
  propertyName,
  selectedDate,
  history,
}: {
  roomLabel: string;
  propertyName: string;
  selectedDate: string;
  history: RoomChecklistHistoryEntry[];
}) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"day" | "all">("day");

  const dayHistory = useMemo(
    () => history.filter((h) => h.check_date === selectedDate),
    [history, selectedDate]
  );

  const visibleHistory = scope === "day" ? dayHistory : history;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setScope(dayHistory.length > 0 ? "day" : "all");
        }
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="text-slate-500 hover:text-emerald-600 gap-1 px-2"
            title="Room Checklist History"
          />
        }
      >
        <History className="h-4 w-4" />
        {(dayHistory.length > 0 || history.length > 0) && (
          <span className="text-xs font-medium tabular-nums">
            {dayHistory.length > 0 ? dayHistory.length : history.length}
          </span>
        )}
      </DialogTrigger>

      <DialogContent className="w-[94vw] sm:max-w-2xl max-h-[85vh] flex flex-col overflow-hidden rounded-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-600" />
            {roomLabel} — History
          </DialogTitle>
          <p className="text-xs text-muted-foreground">{propertyName}</p>
        </DialogHeader>

        {/* Scope Toggle */}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={scope === "day" ? "default" : "outline"}
            onClick={() => setScope("day")}
            className={
              scope === "day"
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : undefined
            }
          >
            This Day ({selectedDate}) · {dayHistory.length}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={scope === "all" ? "default" : "outline"}
            onClick={() => setScope("all")}
            className={
              scope === "all"
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : undefined
            }
          >
            All Days · {history.length}
          </Button>
        </div>

        {/* Timeline */}
        <div className="flex-1 overflow-y-auto pr-1 py-2">
          {visibleHistory.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-sm text-muted-foreground">
              <History className="h-8 w-8 mb-2 opacity-40" />
              <p>
                {scope === "day"
                  ? `No checklist activity recorded on ${selectedDate}.`
                  : "No checklist history recorded for this room yet."}
              </p>
            </div>
          ) : (
            <ol className="relative border-l border-slate-200 dark:border-slate-800 ml-3 space-y-3">
              {visibleHistory.map((entry) => {
                const { label, badgeClass, Icon } = getEventStyle(
                  entry.event_type
                );
                const issues =
                  entry.event_type === "finding_cleared"
                    ? extractIssueList(entry.details, "original_issues")
                    : extractIssueList(entry.details, "issues");
                const resolutionNotes =
                  entry.details &&
                  typeof entry.details.resolution_notes === "string" &&
                  entry.details.resolution_notes.trim() !== ""
                    ? entry.details.resolution_notes.trim()
                    : null;
                const remarks =
                  entry.details &&
                  typeof entry.details.remarks === "string" &&
                  entry.details.remarks.trim() !== ""
                    ? entry.details.remarks.trim()
                    : null;
                const photoUrl =
                  entry.details &&
                  typeof entry.details.photo_url === "string" &&
                  entry.details.photo_url.trim() !== ""
                    ? entry.details.photo_url.trim()
                    : null;

                return (
                  <li key={entry.id} className="ml-5">
                    <span className="absolute -left-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-background border border-slate-300 dark:border-slate-700">
                      <Icon className="h-3 w-3 text-slate-600 dark:text-slate-300" />
                    </span>

                    <div className="rounded-lg border bg-card p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge className={badgeClass}>{label}</Badge>
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {entry.check_date}
                          </span>
                        </div>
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

                      {issues.length > 0 && (
                        <div className="rounded-md border border-amber-200 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/30 p-2 space-y-1">
                          <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            Flagged Issues
                          </p>
                          <ul className="space-y-0.5 text-xs text-amber-900 dark:text-amber-200">
                            {issues.map((issue, i) => (
                              <li key={`${entry.id}-issue-${i}`}>
                                <span className="font-medium">{issue.label}</span>
                                {issue.note ? ` — ${issue.note}` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {resolutionNotes && (
                        <div className="rounded-md border border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/50 dark:bg-emerald-950/30 p-2 text-xs text-emerald-900 dark:text-emerald-200">
                          <span className="font-semibold">Resolution: </span>
                          {resolutionNotes}
                        </div>
                      )}

                      {remarks && (
                        <div className="rounded-md bg-muted/50 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {remarks}
                        </div>
                      )}

                      {photoUrl && (
                        <a
                          href={photoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block pt-1"
                        >
                          <img
                            src={photoUrl}
                            alt="Checklist attachment"
                            className="h-14 w-14 rounded border object-cover hover:opacity-80 transition-opacity"
                          />
                        </a>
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
      </DialogContent>
    </Dialog>
  );
}
