"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { clearRoomPriorFinding } from "@/app/admin/room-checklist/actions";
import type { RoomChecklistRecord } from "@/components/RoomChecklistClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ClearRoomFindingModal({
  roomLabel,
  finding,
}: {
  roomLabel: string;
  finding: RoomChecklistRecord;
}) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const flaggedIssues = (finding.checklist_items_json || []).filter(
    (item) => item.status === "Issue"
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setNotes("");
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = notes.trim();
    if (!trimmed) {
      setError("Please describe how the previous finding was resolved.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await clearRoomPriorFinding(finding.id, trimmed);
      if (res && "error" in res && res.error) {
        setError(res.error);
        return;
      }
      setOpen(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to clear prior finding."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            size="sm"
            className="bg-amber-600 hover:bg-amber-700 text-white"
          />
        }
      >
        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
        Clear Finding ({finding.check_date})
      </DialogTrigger>

      <DialogContent className="w-[94vw] sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
            Clear Previous Finding — {roomLabel}
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            Before updating today&apos;s checklist, confirm how the{" "}
            <strong>Needs Attention</strong> finding from{" "}
            <strong>{finding.check_date}</strong> was resolved.
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {/* Prior finding details */}
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/30 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Badge className="bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-200">
                Needs Attention
              </Badge>
              <span className="text-xs text-amber-800 dark:text-amber-300">
                {finding.check_date} · by {finding.checked_by_name}
              </span>
            </div>

            {flaggedIssues.length > 0 && (
              <ul className="space-y-1 text-xs text-amber-900 dark:text-amber-200 pt-1">
                {flaggedIssues.map((issue) => (
                  <li key={issue.key}>
                    <span className="font-semibold">{issue.label}</span>
                    {issue.note ? ` — ${issue.note}` : ""}
                  </li>
                ))}
              </ul>
            )}

            {finding.remarks && (
              <p className="text-xs text-amber-900 dark:text-amber-200 border-t border-amber-200/70 pt-1.5">
                <span className="font-semibold">Remarks: </span>
                {finding.remarks}
              </p>
            )}
          </div>

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`clear-notes-${finding.id}`}>
              How was this issue resolved? *
            </Label>
            <Textarea
              id={`clear-notes-${finding.id}`}
              required
              rows={3}
              value={notes}
              onChange={(e) => {
                setError(null);
                setNotes(e.target.value);
              }}
              placeholder="e.g. Replaced leaking valve and tested water pressure — no further leaks."
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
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
              disabled={isSubmitting || !notes.trim()}
            >
              {isSubmitting && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Clear &amp; Unlock Today
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
