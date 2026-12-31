"use client";

import { useRef, useState } from "react";
import {
  Camera,
  FileText,
  Film,
  ImagePlus,
  Paperclip,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";

export const MAX_ATTACHMENT_SIZE_MB = 50;
export const MAX_ATTACHMENT_SIZE_BYTES = MAX_ATTACHMENT_SIZE_MB * 1024 * 1024;

export interface AttachmentItem {
  id: string;
  file: File;
  previewUrl: string | null;
}

export interface UploadedAttachment {
  name: string;
  url: string;
  content_type: string;
  size: number;
}

function createAttachmentId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 1 : 1)} MB`;
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 100) || "attachment";
}

export function isImageAttachment(
  contentType?: string | null,
  urlOrName?: string | null
): boolean {
  if (contentType && contentType.startsWith("image/")) return true;
  if (!urlOrName) return false;
  return /\.(jpe?g|png|gif|webp|bmp|svg|heic|heif)(\?|#|$)/i.test(urlOrName);
}

export function revokeAttachmentUrls(items: AttachmentItem[]) {
  for (const item of items) {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }
  }
}

export function normalizeAttachments(raw: unknown): UploadedAttachment[] {
  if (!Array.isArray(raw)) return [];
  const result: UploadedAttachment[] = [];
  for (const entry of raw) {
    if (typeof entry === "string" && entry.trim() !== "") {
      const cleanUrl = entry.trim();
      const guessedName =
        decodeURIComponent(cleanUrl.split("?")[0].split("/").pop() || "") ||
        "Attachment";
      result.push({
        name: guessedName,
        url: cleanUrl,
        content_type: isImageAttachment(null, cleanUrl)
          ? "image/jpeg"
          : "application/octet-stream",
        size: 0,
      });
    } else if (entry && typeof entry === "object") {
      const obj = entry as Record<string, unknown>;
      const url = typeof obj.url === "string" ? obj.url.trim() : "";
      if (!url) continue;
      const name =
        typeof obj.name === "string" && obj.name.trim() !== ""
          ? obj.name.trim()
          : decodeURIComponent(url.split("?")[0].split("/").pop() || "") ||
            "Attachment";
      const content_type =
        typeof obj.content_type === "string" && obj.content_type.trim() !== ""
          ? obj.content_type.trim()
          : isImageAttachment(null, url)
          ? "image/jpeg"
          : "application/octet-stream";
      const size =
        typeof obj.size === "number" && Number.isFinite(obj.size)
          ? obj.size
          : 0;
      result.push({ name, url, content_type, size });
    }
  }
  return result;
}

export async function uploadAttachmentsToStorage({
  bucket,
  folder,
  items,
}: {
  bucket: string;
  folder: string;
  items: AttachmentItem[];
}): Promise<{ attachments: UploadedAttachment[]; error?: string }> {
  if (items.length === 0) return { attachments: [] };

  const supabase = createClient();
  const uploaded: UploadedAttachment[] = [];
  const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]+/g, "_").replace(/^\/+|\/+$/g, "") || "uploads";

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const file = item.file;
    if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      return {
        attachments: uploaded,
        error: `"${file.name}" (${formatFileSize(file.size)}) exceeds the ${MAX_ATTACHMENT_SIZE_MB} MB limit.`,
      };
    }

    const safeName = sanitizeFileName(file.name);
    const filePath = `${safeFolder}/${Date.now()}-${i}-${Math.random()
      .toString(36)
      .slice(2, 8)}-${safeName}`;

    const contentType = file.type || "application/octet-stream";

    const { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(filePath, file, {
        contentType,
        upsert: false,
      });

    if (uploadError) {
      return {
        attachments: uploaded,
        error: `Failed to upload "${file.name}": ${uploadError.message}`,
      };
    }

    const { data: publicData } = supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

    uploaded.push({
      name: file.name,
      url: publicData.publicUrl,
      content_type: contentType,
      size: file.size,
    });
  }

  return { attachments: uploaded };
}

export function AttachmentGallery({
  attachments,
}: {
  attachments: UploadedAttachment[];
}) {
  if (!attachments || attachments.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {attachments.map((att, idx) => {
        const isImg = isImageAttachment(att.content_type, att.url || att.name);
        if (isImg) {
          return (
            <a
              key={`${att.url}-${idx}`}
              href={att.url}
              target="_blank"
              rel="noreferrer"
              className="group relative inline-block overflow-hidden rounded-md border bg-slate-100 dark:bg-slate-900"
              title={`Open ${att.name}`}
            >
              <img
                src={att.url}
                alt={att.name}
                className="h-16 w-16 object-cover transition-opacity group-hover:opacity-85"
              />
            </a>
          );
        }

        const isVideo = att.content_type?.startsWith("video/");
        return (
          <a
            key={`${att.url}-${idx}`}
            href={att.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex max-w-[220px] items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors"
            title={`Download ${att.name}`}
          >
            {isVideo ? (
              <Film className="h-4 w-4 shrink-0 text-purple-600" />
            ) : (
              <FileText className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" />
            )}
            <span className="truncate font-medium text-slate-700 dark:text-slate-200">
              {att.name}
            </span>
            {att.size > 0 && (
              <span className="shrink-0 text-[10px] text-muted-foreground">
                {formatFileSize(att.size)}
              </span>
            )}
          </a>
        );
      })}
    </div>
  );
}

export function AttachmentUploader({
  items,
  onChange,
  disabled,
  required,
  label = "Attachments / Photos",
  helperText,
  error,
}: {
  items: AttachmentItem[];
  onChange: (next: AttachmentItem[]) => void;
  disabled?: boolean;
  required?: boolean;
  label?: string;
  helperText?: string;
  error?: string | null;
}) {
  const [localError, setLocalError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = "";
    if (fileList.length === 0) return;

    const rejected: string[] = [];
    const accepted: AttachmentItem[] = [];

    for (const file of fileList) {
      if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
        rejected.push(`${file.name} (${formatFileSize(file.size)})`);
        continue;
      }
      if (file.size === 0) {
        rejected.push(`${file.name} (empty file)`);
        continue;
      }
      const isImg = file.type.startsWith("image/");
      accepted.push({
        id: createAttachmentId(),
        file,
        previewUrl: isImg ? URL.createObjectURL(file) : null,
      });
    }

    if (rejected.length > 0) {
      setLocalError(
        `Skipped file(s) exceeding ${MAX_ATTACHMENT_SIZE_MB} MB or empty: ${rejected.join(
          ", "
        )}`
      );
    } else {
      setLocalError(null);
    }

    if (accepted.length > 0) {
      onChange([...items, ...accepted]);
    }
  };

  const handleRemove = (id: string) => {
    setLocalError(null);
    const target = items.find((item) => item.id === id);
    if (target?.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onChange(items.filter((item) => item.id !== id));
  };

  const displayedError = error || localError;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium leading-none flex items-center gap-1.5">
          <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
          <span>
            {label}
            {required && <span className="ml-0.5 text-red-500">*</span>}
          </span>
        </span>
        <Badge
          variant="outline"
          className={
            required && items.length === 0
              ? "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 text-[11px]"
              : "text-[11px] text-muted-foreground"
          }
        >
          {items.length} file{items.length === 1 ? "" : "s"} · max{" "}
          {MAX_ATTACHMENT_SIZE_MB}MB each
        </Badge>
      </div>

      {helperText && (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      )}

      {displayedError && (
        <p className="text-xs text-red-600 dark:text-red-400">
          {displayedError}
        </p>
      )}

      {items.length > 0 && (
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
          {items.map((item) => {
            const isVideo = item.file.type.startsWith("video/");
            return (
              <div
                key={item.id}
                className="flex items-center gap-2.5 rounded-lg border bg-muted/30 p-2"
              >
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-10 w-10 shrink-0 rounded object-cover border bg-background"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border bg-background">
                    {isVideo ? (
                      <Film className="h-4 w-4 text-purple-600" />
                    ) : (
                      <FileText className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                    {item.file.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatFileSize(item.file.size)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemove(item.id)}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950/50 transition-colors disabled:opacity-50"
                  title="Remove attachment"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <label
          className={`inline-flex h-9 items-center gap-2 rounded-md border border-dashed border-slate-300 bg-background px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200 ${
            disabled
              ? "opacity-50 cursor-not-allowed"
              : "cursor-pointer hover:bg-muted"
          }`}
        >
          <ImagePlus className="h-4 w-4" />
          Upload Files / Photos
          <input
            ref={fileRef}
            type="file"
            multiple
            disabled={disabled}
            onChange={handleFiles}
            className="sr-only"
          />
        </label>

        <label
          className={`inline-flex h-9 items-center gap-2 rounded-md border border-dashed border-slate-300 bg-background px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200 ${
            disabled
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
            disabled={disabled}
            onChange={handleFiles}
            className="sr-only"
          />
        </label>
      </div>
    </div>
  );
}
