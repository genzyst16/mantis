"use client";

import { useState, useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  updateActionStatus,
  endorseAction,
  completeTaskWithPhotos,
} from "@/app/admin/tasks/actions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import {
  TaskPhotoUploader,
  MIN_TASK_PHOTOS,
  MAX_TASK_PHOTOS,
  revokeTaskPhotoUrls,
  type TaskPhotoItem,
} from "@/components/TaskPhotoUploader";

const STATUSES = ["Unassigned", "Assigned", "On-going", "Paused", "Endorsed", "Pending", "Completed", "Closed"];

export function TaskStatusSelect({ 
  taskId, 
  currentStatus,
  userRole,
  personnel 
}: { 
  taskId: string; 
  currentStatus: string;
  userRole: string;
  personnel: { id: string, full_name?: string, email?: string }[];
}) {
  const [isPending, startTransition] = useTransition();
  const [activeStatus, setActiveStatus] = useState(currentStatus);
  
  // Dialog States
  const [isEndorseOpen, setIsEndorseOpen] = useState(false);
  const [isCompleteOpen, setIsCompleteOpen] = useState(false);

  // Form States
  const [selectedAssignee, setSelectedAssignee] = useState("");
  const [remarks, setRemarks] = useState("");
  const [photos, setPhotos] = useState<TaskPhotoItem[]>([]);
  const [completeError, setCompleteError] = useState("");

  const handleStatusChange = (newStatus: string | null) => {
    if (!newStatus) return;

    if (newStatus === "Endorsed") {
      setIsEndorseOpen(true);
      return;
    }

    if (newStatus === "Completed") {
      setIsCompleteOpen(true);
      return;
    }

    // Immediate save for other statuses
    saveStatus(newStatus);
  };

  const saveStatus = (newStatus: string, extraRemarks?: string, extraPhotoUrl?: string) => {
    startTransition(async () => {
      await updateActionStatus(taskId, newStatus, extraRemarks, extraPhotoUrl);
      setActiveStatus(newStatus);
    });
  };

  const submitEndorse = () => {
    if (!selectedAssignee) return;
    startTransition(async () => {
      await endorseAction(taskId, selectedAssignee);
      setActiveStatus("Assigned");
      setIsEndorseOpen(false);
    });
  };

  const submitComplete = () => {
    setCompleteError("");
    if (photos.length < MIN_TASK_PHOTOS || photos.length > MAX_TASK_PHOTOS) {
      setCompleteError(
        `Please upload between ${MIN_TASK_PHOTOS} and ${MAX_TASK_PHOTOS} photos to complete this task.`
      );
      return;
    }

    startTransition(async () => {
      const formData = new FormData();
      formData.append("task_id", taskId);
      formData.append("remarks", remarks.trim());
      formData.append("require_remarks", "false");
      for (const item of photos) {
        formData.append("photos", item.file);
      }

      const res = await completeTaskWithPhotos(formData);
      if (res && "error" in res && res.error) {
        setCompleteError(res.error);
        return;
      }

      revokeTaskPhotoUrls(photos);
      setPhotos([]);
      setRemarks("");
      setActiveStatus("Completed");
      setIsCompleteOpen(false);
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Completed":
      case "Resolved":
        return "bg-emerald-500 text-white border-transparent";
      case "Closed":
        return "bg-slate-700 text-white border-transparent";
      case "On-going":
        return "bg-purple-500 text-white border-transparent";
      case "Assigned":
        return "bg-blue-500 text-white border-transparent";
      case "Endorsed":
        return "bg-orange-500 text-white border-transparent";
      case "Pending":
      case "Paused":
        return "bg-amber-500 text-white border-transparent";
      case "Unassigned":
      default:
        return "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-300";
    }
  };

  const canClose = userRole === "Supervisor" || userRole === "Team Leader" || userRole === "Admin";

  return (
    <>
      <Select value={activeStatus} onValueChange={handleStatusChange} disabled={isPending}>
        <SelectTrigger className={`h-8 w-32 text-xs font-semibold ${getStatusColor(activeStatus)}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUSES.map(status => {
            if (status === "Closed" && !canClose) return null;
            return (
              <SelectItem key={status} value={status} label={status}>
                {status}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>

      {/* ENDORSE DIALOG */}
      <Dialog
        open={isEndorseOpen}
        onOpenChange={(open) => {
          setIsEndorseOpen(open);
          if (!open) setSelectedAssignee("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Endorse Task</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Select New Assignee</Label>
              <Select value={selectedAssignee} onValueChange={(val) => val && setSelectedAssignee(val)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select personnel...">
                    {(val: string | null) => {
                      if (!val) return "Select personnel...";
                      const p = personnel.find((user) => user.id === val);
                      return p ? (p.full_name || p.email || "Unknown") : "Select personnel...";
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {personnel.map(p => {
                    const name = p.full_name || p.email || "Unknown";
                    return <SelectItem key={p.id} value={p.id} label={name}>{name}</SelectItem>
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEndorseOpen(false)}>Cancel</Button>
            <Button
              onClick={submitEndorse}
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={!selectedAssignee || isPending}
            >
              Confirm Endorsement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* COMPLETE DIALOG */}
      <Dialog
        open={isCompleteOpen}
        onOpenChange={(open) => {
          setIsCompleteOpen(open);
          setCompleteError("");
          if (!open) {
            revokeTaskPhotoUrls(photos);
            setPhotos([]);
            setRemarks("");
          }
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Complete Task</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <p className="text-sm text-slate-500">
              Upload between {MIN_TASK_PHOTOS} and {MAX_TASK_PHOTOS} completion photos. Remarks are optional.
            </p>
            {completeError && (
              <div className="p-2.5 bg-red-50 text-red-600 text-xs rounded-md border border-red-100">
                {completeError}
              </div>
            )}
            <div className="space-y-2">
              <Label>
                Completion Photos ({MIN_TASK_PHOTOS}–{MAX_TASK_PHOTOS}){" "}
                <span className="text-red-500">*</span>
              </Label>
              <TaskPhotoUploader
                photos={photos}
                onChange={(next) => {
                  setPhotos(next);
                  setCompleteError("");
                }}
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label>Completion Remarks (Optional)</Label>
              <Textarea 
                placeholder="Briefly explain what was done..." 
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCompleteOpen(false)}>Cancel</Button>
            <Button
              onClick={submitComplete}
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={
                isPending ||
                photos.length < MIN_TASK_PHOTOS ||
                photos.length > MAX_TASK_PHOTOS
              }
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Mark Completed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
