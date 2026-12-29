"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export const MIN_TASK_PHOTOS = 3;
export const MAX_TASK_PHOTOS = 6;

export interface TaskPhotoItem {
  id: string;
  file: File;
  previewUrl: string;
}

const MAX_IMAGE_DIMENSION = 1280;
const IMAGE_QUALITY = 0.8;

function createPhotoId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 350 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
        if (width >= height) {
          height = Math.round((height * MAX_IMAGE_DIMENSION) / width);
          width = MAX_IMAGE_DIMENSION;
        } else {
          width = Math.round((width * MAX_IMAGE_DIMENSION) / height);
          height = MAX_IMAGE_DIMENSION;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, "") || "task-photo";
          resolve(
            new File([blob], `${baseName}.jpg`, {
              type: "image/jpeg",
              lastModified: Date.now(),
            })
          );
        },
        "image/jpeg",
        IMAGE_QUALITY
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function revokeTaskPhotoUrls(items: TaskPhotoItem[]) {
  for (const item of items) {
    URL.revokeObjectURL(item.previewUrl);
  }
}

export function TaskPhotoUploader({
  photos,
  onChange,
  disabled,
}: {
  photos: TaskPhotoItem[];
  onChange: (next: TaskPhotoItem[]) => void;
  disabled?: boolean;
}) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);

  const remainingSlots = MAX_TASK_PHOTOS - photos.length;
  const meetsMin = photos.length >= MIN_TASK_PHOTOS;

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = "";
    if (fileList.length === 0) return;

    setLocalError(null);

    if (remainingSlots <= 0) {
      setLocalError(`Maximum of ${MAX_TASK_PHOTOS} photos reached.`);
      return;
    }

    const imageFiles = fileList.filter((f) => f.type.startsWith("image/"));
    if (imageFiles.length === 0) {
      setLocalError("Please select valid image files.");
      return;
    }

    let warning: string | null = null;
    const toProcess = imageFiles.slice(0, remainingSlots);
    if (imageFiles.length > remainingSlots) {
      warning = `Only ${remainingSlots} more photo(s) allowed (maximum ${MAX_TASK_PHOTOS}). Extra files were skipped.`;
    }

    setIsProcessing(true);
    try {
      const processed: TaskPhotoItem[] = [];
      for (const file of toProcess) {
        const compressed = await compressImage(file);
        processed.push({
          id: createPhotoId(),
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
        });
      }
      onChange([...photos, ...processed]);
      if (warning) setLocalError(warning);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemove = (id: string) => {
    setLocalError(null);
    const target = photos.find((p) => p.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onChange(photos.filter((p) => p.id !== id));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge
          variant="outline"
          className={
            meetsMin
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
          }
        >
          {photos.length} / {MAX_TASK_PHOTOS} photos · min {MIN_TASK_PHOTOS}{" "}
          required
        </Badge>
        {isProcessing && (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Processing...
          </span>
        )}
      </div>

      {localError && (
        <p className="text-xs text-amber-700 dark:text-amber-400">{localError}</p>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((photo, index) => (
            <div
              key={photo.id}
              className="relative aspect-square rounded-lg border overflow-hidden bg-slate-100 dark:bg-slate-900"
            >
              <img
                src={photo.previewUrl}
                alt={`Proof ${index + 1}`}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                #{index + 1}
              </span>
              <button
                type="button"
                disabled={disabled || isProcessing}
                onClick={() => handleRemove(photo.id)}
                className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                title="Remove photo"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <label
          className={`inline-flex h-9 items-center gap-2 rounded-md border border-dashed border-slate-300 bg-background px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200 ${
            disabled || isProcessing || remainingSlots <= 0
              ? "opacity-50 cursor-not-allowed"
              : "cursor-pointer hover:bg-muted"
          }`}
        >
          <ImagePlus className="h-4 w-4" />
          Upload Photos
          <input
            ref={uploadRef}
            type="file"
            accept="image/*"
            multiple
            disabled={disabled || isProcessing || remainingSlots <= 0}
            onChange={handleFiles}
            className="sr-only"
          />
        </label>

        <label
          className={`inline-flex h-9 items-center gap-2 rounded-md border border-dashed border-slate-300 bg-background px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200 ${
            disabled || isProcessing || remainingSlots <= 0
              ? "opacity-50 cursor-not-allowed"
              : "cursor-pointer hover:bg-muted"
          }`}
        >
          <Camera className="h-4 w-4" />
          Take Photo
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            disabled={disabled || isProcessing || remainingSlots <= 0}
            onChange={handleFiles}
            className="sr-only"
          />
        </label>
      </div>
    </div>
  );
}
