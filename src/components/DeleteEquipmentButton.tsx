"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteEquipment } from "@/app/actions/phase4";
import { Button } from "@/components/ui/button";

export function DeleteEquipmentButton({ equipment }: { equipment: any }) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleDelete = async () => {
    if (
      !confirm(
        `Are you sure you want to permanently delete "${equipment.equipment_name}"? This cannot be undone.`
      )
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await deleteEquipment(equipment.id);
      if (result && "error" in result && result.error) {
        alert(String(result.error));
      }
    } catch (e: any) {
      alert(`Client-side Exception: ${e.message || JSON.stringify(e)}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
      onClick={handleDelete}
      disabled={isSubmitting}
      title="Delete Equipment"
    >
      <span className="sr-only">Delete</span>
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}
