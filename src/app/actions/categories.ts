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
