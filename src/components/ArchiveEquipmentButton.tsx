"use client";

import { useState } from "react";
import { Archive, ArchiveRestore } from "lucide-react";
import { archiveEquipment } from "@/app/actions/phase4";
import { Button } from "@/components/ui/button";

export function ArchiveEquipmentButton({ equipment }: { equipment: any }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isArchived = equipment.status === "Archived";

  const handleToggleArchive = async () => {
    const promptMessage = isArchived
      ? `Restore "${equipment.equipment_name}" to Active status?`
      : `Are you sure you want to archive "${equipment.equipment_name}"?`;

    if (!confirm(promptMessage)) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await archiveEquipment(equipment.id, !isArchived);
      if (result && "error" in result && result.error) {
        alert(result.error);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to update equipment status.";
      alert(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      className={
        isArchived
          ? "h-8 w-8 p-0 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
          : "h-8 w-8 p-0 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
      }
      onClick={handleToggleArchive}
      disabled={isSubmitting}
      title={isArchived ? "Restore Equipment" : "Archive Equipment"}
    >
      <span className="sr-only">{isArchived ? "Restore" : "Archive"}</span>
      {isArchived ? (
        <ArchiveRestore className="h-4 w-4" />
      ) : (
        <Archive className="h-4 w-4" />
      )}
    </Button>
  );
}
