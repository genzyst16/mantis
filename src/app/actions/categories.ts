"use server";

import { createAdminClient, createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function addCategory(name: string, description: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("equipment_categories").insert({
    name,
    description,
  });

  if (error) return { error: error.message };

  revalidatePath("/admin/categories");
  revalidatePath("/admin/equipment");
  return { success: true };
}

export async function updateCategory(
  id: string,
  data: { name: string; description?: string }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const trimmedName = (data.name ?? "").trim();
  if (!trimmedName) return { error: "Category name is required." };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("equipment_categories")
    .update({
      name: trimmedName,
      description: data.description?.trim() || null,
    })
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return { error: `Category "${trimmedName}" already exists.` };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/categories");
  revalidatePath("/admin/equipment");
  return { success: true };
}

export async function deleteCategory(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("equipment_categories")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/categories");
  revalidatePath("/admin/equipment");
  return { success: true };
}

export async function addJobOrderCategory(name: string, description: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const trimmedName = (name ?? "").trim();
  if (!trimmedName) return { error: "Category name is required." };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("job_order_categories").insert({
    name: trimmedName,
    description: description?.trim() || null,
    is_active: true,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: `Category "${trimmedName}" already exists.` };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/categories");
  revalidatePath("/admin/job-orders");
  revalidatePath("/job-orders");
  return { success: true };
}

export async function updateJobOrderCategory(
  id: string,
  data: { name: string; description?: string; is_active?: boolean }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const trimmedName = (data.name ?? "").trim();
  if (!trimmedName) return { error: "Category name is required." };

  const supabaseAdmin = createAdminClient();
  const payload: Record<string, unknown> = {
    name: trimmedName,
    description: data.description?.trim() || null,
    updated_at: new Date().toISOString(),
  };
  if (typeof data.is_active === "boolean") {
    payload.is_active = data.is_active;
  }

  const { error } = await supabaseAdmin
    .from("job_order_categories")
    .update(payload)
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return { error: `Category "${trimmedName}" already exists.` };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/categories");
  revalidatePath("/admin/job-orders");
  revalidatePath("/job-orders");
  return { success: true };
}

export async function deleteJobOrderCategory(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("job_order_categories")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/categories");
  revalidatePath("/admin/job-orders");
  revalidatePath("/job-orders");
  return { success: true };
}

function slugifyItemKey(label: string): string {
  const slug = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug || `item_${Date.now()}`;
}

export async function addRoomInspectionItem(data: {
  label: string;
  description?: string;
  sort_order?: number;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const label = (data.label ?? "").trim();
  if (!label) return { error: "Inspection item name is required." };

  const sortOrder = Number.isFinite(Number(data.sort_order))
    ? Math.max(0, Math.round(Number(data.sort_order)))
    : 0;

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("room_inspection_items").insert({
    item_key: slugifyItemKey(label),
    label,
    description: data.description?.trim() || null,
    sort_order: sortOrder,
    is_active: true,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: `Inspection item "${label}" already exists.` };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/categories");
  revalidatePath("/admin/room-checklist");
  revalidatePath("/dashboard/room-checklist");
  return { success: true };
}

export async function updateRoomInspectionItem(
  id: string,
  data: {
    label: string;
    description?: string;
    sort_order?: number;
    is_active?: boolean;
  }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const label = (data.label ?? "").trim();
  if (!label) return { error: "Inspection item name is required." };

  const payload: Record<string, unknown> = {
    label,
    description: data.description?.trim() || null,
    updated_at: new Date().toISOString(),
  };
  if (data.sort_order !== undefined && Number.isFinite(Number(data.sort_order))) {
    payload.sort_order = Math.max(0, Math.round(Number(data.sort_order)));
  }
  if (typeof data.is_active === "boolean") {
    payload.is_active = data.is_active;
  }

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("room_inspection_items")
    .update(payload)
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return { error: `Inspection item "${label}" already exists.` };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/categories");
  revalidatePath("/admin/room-checklist");
  revalidatePath("/dashboard/room-checklist");
  return { success: true };
}

export async function deleteRoomInspectionItem(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("room_inspection_items")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/categories");
  revalidatePath("/admin/room-checklist");
  revalidatePath("/dashboard/room-checklist");
  return { success: true };
}

export async function addProjectCategory(name: string, description: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const trimmedName = (name ?? "").trim();
  if (!trimmedName) return { error: "Category name is required." };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("project_categories").insert({
    name: trimmedName,
    description: description?.trim() || null,
    is_active: true,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: `Category "${trimmedName}" already exists.` };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/categories");
  revalidatePath("/admin/projects");
  return { success: true };
}

export async function updateProjectCategory(
  id: string,
  data: { name: string; description?: string; is_active?: boolean }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const trimmedName = (data.name ?? "").trim();
  if (!trimmedName) return { error: "Category name is required." };

  const supabaseAdmin = createAdminClient();
  const payload: Record<string, unknown> = {
    name: trimmedName,
    description: data.description?.trim() || null,
    updated_at: new Date().toISOString(),
  };
  if (typeof data.is_active === "boolean") {
    payload.is_active = data.is_active;
  }

  const { error } = await supabaseAdmin
    .from("project_categories")
    .update(payload)
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return { error: `Category "${trimmedName}" already exists.` };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/categories");
  revalidatePath("/admin/projects");
  return { success: true };
}

export async function deleteProjectCategory(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("project_categories")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/categories");
  revalidatePath("/admin/projects");
  return { success: true };
}
