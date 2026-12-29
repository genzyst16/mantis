"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import {
  resetSidebarLayout,
  saveSidebarLayout,
} from "@/app/admin/settings/sidebar/actions";
import { AdminNavIcon } from "@/components/AdminSidebarNav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  ADMIN_NAV_ITEMS,
  type SidebarGroupConfig,
} from "@/lib/admin-nav";

const NAV_ITEM_BY_HREF = new Map(
  ADMIN_NAV_ITEMS.map((item) => [item.href, item])
);

const selectClassName =
  "h-8 rounded-md border border-input bg-background px-2 text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

function cloneGroups(groups: SidebarGroupConfig[]): SidebarGroupConfig[] {
  return groups.map((g) => ({ id: g.id, title: g.title, items: [...g.items] }));
}

function makeGroupId(title: string, existingIds: Set<string>): string {
  const base =
    title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "group";
  let candidate = base;
  let counter = 2;
  while (existingIds.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export function SidebarSettingsClient({
  initialGroups,
}: {
  initialGroups: SidebarGroupConfig[];
}) {
  const router = useRouter();
  const [groups, setGroups] = useState<SidebarGroupConfig[]>(() =>
    cloneGroups(initialGroups)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(initialGroups)
  );
  const [newGroupTitle, setNewGroupTitle] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [draggingHref, setDraggingHref] = useState<string | null>(null);
  const [dragFromGroupId, setDragFromGroupId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [dragOverHref, setDragOverHref] = useState<string | null>(null);

  const isDirty = useMemo(
    () => JSON.stringify(groups) !== savedSnapshot,
    [groups, savedSnapshot]
  );

  const clearDragState = () => {
    setDraggingHref(null);
    setDragFromGroupId(null);
    setDragOverGroupId(null);
    setDragOverHref(null);
  };

  const handleAddGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newGroupTitle.trim();
    if (!title) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setGroups((prev) => {
      const existingIds = new Set(prev.map((g) => g.id));
      const id = makeGroupId(title, existingIds);
      return [...prev, { id, title, items: [] }];
    });
    setNewGroupTitle("");
  };

  const handleRenameGroup = (groupId: string, nextTitle: string) => {
    setStatusMessage(null);
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, title: nextTitle } : g))
    );
  };

  const handleMoveGroup = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= groups.length) return;
    setStatusMessage(null);
    setGroups((prev) => {
      const next = cloneGroups(prev);
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleDeleteGroup = (groupId: string) => {
    if (groups.length <= 1) return;
    const target = groups.find((g) => g.id === groupId);
    if (!target) return;

    const fallback = groups.find((g) => g.id !== groupId);
    if (!fallback) return;

    if (target.items.length > 0) {
      const confirmed = confirm(
        `Delete group "${target.title || "Untitled"}"? Its ${
          target.items.length
        } page(s) will be moved to "${fallback.title}".`
      );
      if (!confirmed) return;
    }

    setStatusMessage(null);
    setGroups((prev) => {
      const remaining = prev
        .filter((g) => g.id !== groupId)
        .map((g) => ({ ...g, items: [...g.items] }));
      if (target.items.length > 0 && remaining.length > 0) {
        remaining[0].items.push(...target.items);
      }
      return remaining;
    });
  };

  const handleMoveItem = (
    fromGroupId: string,
    href: string,
    toGroupId: string,
    beforeHref?: string | null
  ) => {
    if (fromGroupId === toGroupId && beforeHref === href) return;
    setStatusMessage(null);
    setGroups((prev) => {
      const next = cloneGroups(prev);
      const sourceGroup = next.find((g) => g.id === fromGroupId);
      const destGroup = next.find((g) => g.id === toGroupId);
      if (!sourceGroup || !destGroup) return prev;

      const sourceIndex = sourceGroup.items.indexOf(href);
      if (sourceIndex === -1) return prev;

      sourceGroup.items.splice(sourceIndex, 1);

      if (beforeHref) {
        const destIndex = destGroup.items.indexOf(beforeHref);
        if (destIndex >= 0) {
          destGroup.items.splice(destIndex, 0, href);
          return next;
        }
      }

      destGroup.items.push(href);
      return next;
    });
  };

  const handleReorderItem = (
    groupId: string,
    itemIndex: number,
    direction: -1 | 1
  ) => {
    setStatusMessage(null);
    setGroups((prev) => {
      const next = cloneGroups(prev);
      const group = next.find((g) => g.id === groupId);
      if (!group) return prev;
      const targetIndex = itemIndex + direction;
      if (targetIndex < 0 || targetIndex >= group.items.length) return prev;
      const [moved] = group.items.splice(itemIndex, 1);
      group.items.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleSave = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    const hasEmptyTitle = groups.some((g) => !g.title.trim());
    if (hasEmptyTitle) {
      setErrorMessage("All groups must have a non-empty name before saving.");
      return;
    }

    setIsSaving(true);
    const res = await saveSidebarLayout(groups);
    setIsSaving(false);

    if (res && "error" in res && res.error) {
      setErrorMessage(res.error);
      return;
    }

    if (res && "groups" in res && res.groups) {
      setGroups(cloneGroups(res.groups));
      setSavedSnapshot(JSON.stringify(res.groups));
    } else {
      setSavedSnapshot(JSON.stringify(groups));
    }
    setStatusMessage("Sidebar layout saved.");
    router.refresh();
  };

  const handleReset = async () => {
    if (
      !confirm(
        "Reset the sidebar navigation back to the default groups and page order?"
      )
    ) {
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setIsResetting(true);
    const res = await resetSidebarLayout();
    setIsResetting(false);

    if (res && "error" in res && res.error) {
      setErrorMessage(res.error);
      return;
    }

    if (res && "groups" in res && res.groups) {
      setGroups(cloneGroups(res.groups));
      setSavedSnapshot(JSON.stringify(res.groups));
    }
    setStatusMessage("Sidebar layout reset to default.");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Sidebar Settings
            </h2>
            {isDirty ? (
              <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                Unsaved changes
              </Badge>
            ) : (
              <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Saved
              </Badge>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Create, rename, reorder, and delete sidebar groups, and drag or move
            pages between groups.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={handleReset}
            disabled={isResetting || isSaving}
          >
            {isResetting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="mr-2 h-4 w-4" />
            )}
            Reset to Default
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isResetting || !isDirty}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {isSaving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save Layout
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editor Column */}
        <div className="lg:col-span-8 space-y-4">
          {/* Add Group Bar */}
          <Card>
            <CardContent className="pt-5">
              <form
                onSubmit={handleAddGroup}
                className="flex flex-col sm:flex-row gap-2"
              >
                <Input
                  value={newGroupTitle}
                  onChange={(e) => setNewGroupTitle(e.target.value)}
                  placeholder="New group name (e.g. Maintenance Ops)"
                  className="flex-1"
                />
                <Button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  disabled={!newGroupTitle.trim()}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add Group
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Group Cards */}
          {groups.map((group, groupIndex) => {
            const isGroupDropTarget =
              dragOverGroupId === group.id && !dragOverHref;

            return (
              <Card
                key={group.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggingHref) {
                    setDragOverGroupId(group.id);
                    if (!dragOverHref || !group.items.includes(dragOverHref)) {
                      setDragOverHref(null);
                    }
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    if (dragOverGroupId === group.id) {
                      setDragOverGroupId(null);
                    }
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggingHref && dragFromGroupId) {
                    handleMoveItem(dragFromGroupId, draggingHref, group.id);
                  }
                  clearDragState();
                }}
                className={
                  isGroupDropTarget
                    ? "ring-2 ring-emerald-500 border-emerald-500 transition-shadow"
                    : "transition-shadow"
                }
              >
                <CardHeader className="pb-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <Input
                        value={group.title}
                        onChange={(e) =>
                          handleRenameGroup(group.id, e.target.value)
                        }
                        aria-label={`Group name for ${group.id}`}
                        className="font-semibold max-w-xs h-9"
                        placeholder="Group name"
                      />
                      <Badge variant="outline" className="shrink-0">
                        {group.items.length}{" "}
                        {group.items.length === 1 ? "page" : "pages"}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        title="Move Group Up"
                        disabled={groupIndex === 0}
                        onClick={() => handleMoveGroup(groupIndex, -1)}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        title="Move Group Down"
                        disabled={groupIndex === groups.length - 1}
                        onClick={() => handleMoveGroup(groupIndex, 1)}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                        title={
                          groups.length <= 1
                            ? "At least one group is required"
                            : "Delete Group"
                        }
                        disabled={groups.length <= 1}
                        onClick={() => handleDeleteGroup(group.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-1.5">
                  {group.items.length === 0 ? (
                    <div className="rounded-md border border-dashed py-6 text-center text-xs text-muted-foreground">
                      Empty group — drag pages here or use a page&rsquo;s group
                      dropdown. Empty groups are hidden in the sidebar.
                    </div>
                  ) : (
                    group.items.map((href, itemIndex) => {
                      const def = NAV_ITEM_BY_HREF.get(href);
                      if (!def) return null;
                      const isDragging = draggingHref === href;
                      const isItemDropTarget =
                        dragOverGroupId === group.id &&
                        dragOverHref === href &&
                        draggingHref !== href;

                      return (
                        <div
                          key={href}
                          draggable
                          onDragStart={(e) => {
                            setDraggingHref(href);
                            setDragFromGroupId(group.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", href);
                          }}
                          onDragEnd={clearDragState}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (draggingHref && draggingHref !== href) {
                              setDragOverGroupId(group.id);
                              setDragOverHref(href);
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (draggingHref && dragFromGroupId) {
                              handleMoveItem(
                                dragFromGroupId,
                                draggingHref,
                                group.id,
                                href
                              );
                            }
                            clearDragState();
                          }}
                          className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-sm transition-colors ${
                            isDragging
                              ? "opacity-40"
                              : "hover:border-slate-300 dark:hover:border-slate-700"
                          } ${
                            isItemDropTarget
                              ? "border-t-2 border-t-emerald-500"
                              : ""
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <GripVertical className="h-4 w-4 text-slate-400 cursor-grab shrink-0" />
                            <AdminNavIcon
                              iconKey={def.iconKey}
                              size={16}
                              className="text-slate-500 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-medium truncate">
                                {def.label}
                              </div>
                              <div className="text-[11px] text-muted-foreground font-mono truncate">
                                {def.href}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                            <select
                              value={group.id}
                              aria-label={`Move ${def.label} to group`}
                              onChange={(e) =>
                                handleMoveItem(group.id, href, e.target.value)
                              }
                              className={`${selectClassName} max-w-[160px]`}
                            >
                              {groups.map((optionGroup) => (
                                <option
                                  key={optionGroup.id}
                                  value={optionGroup.id}
                                >
                                  {optionGroup.title || "Untitled Group"}
                                </option>
                              ))}
                            </select>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0"
                              title="Move Up"
                              disabled={itemIndex === 0}
                              onClick={() =>
                                handleReorderItem(group.id, itemIndex, -1)
                              }
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0"
                              title="Move Down"
                              disabled={itemIndex === group.items.length - 1}
                              onClick={() =>
                                handleReorderItem(group.id, itemIndex, 1)
                              }
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Live Preview Column */}
        <div className="lg:col-span-4 lg:sticky lg:top-4">
          <Card className="overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Live Preview</CardTitle>
              <CardDescription>
                How the admin sidebar will appear after saving.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="bg-slate-900 text-slate-300 px-4 py-5 space-y-5 max-h-[70vh] overflow-y-auto">
                {groups
                  .filter((g) => g.items.length > 0)
                  .map((group) => (
                    <div key={group.id} className="space-y-1">
                      <h3 className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                        {group.title || "Untitled"}
                      </h3>
                      <div className="space-y-0.5">
                        {group.items.map((href) => {
                          const def = NAV_ITEM_BY_HREF.get(href);
                          if (!def) return null;
                          const isCurrent =
                            def.href === "/admin/settings/sidebar";
                          return (
                            <div
                              key={href}
                              className={`flex items-center gap-3 px-3 py-1.5 rounded-md text-sm ${
                                isCurrent
                                  ? "bg-slate-800 text-emerald-400 font-medium"
                                  : "text-slate-300"
                              }`}
                            >
                              <AdminNavIcon
                                iconKey={def.iconKey}
                                size={16}
                                className={
                                  isCurrent
                                    ? "text-emerald-400"
                                    : "text-slate-400"
                                }
                              />
                              <span className="truncate">{def.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
