"use server";

import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { getUserPermissions, hasPermission } from "@/lib/permissions";

export async function updatePersonnel(userId: string, data: { 
  employee_number?: string | null; 
  role_id?: string | null; 
  is_active?: boolean;
  user_type?: string;
  access_level?: string;
  propertyIds?: string[];
}) {
  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  
  const { propertyIds, ...profileData } = data;
  const { error } = await supabaseAdmin.from("profiles").update(profileData).eq("id", userId);
  
  if (error) return { error: error.message };

  if (data.propertyIds !== undefined) {
    // Delete existing properties
    await supabaseAdmin.from("personnel_properties").delete().eq("user_id", userId);
    
    // Insert new properties
    if (data.propertyIds.length > 0) {
      const inserts = data.propertyIds.map(pid => ({ user_id: userId, property_id: pid }));
      await supabaseAdmin.from("personnel_properties").insert(inserts);
    }
  }

  revalidatePath("/admin/personnel");
  return { success: true };
}

export async function enrollPersonnel(data: {
  email: string;
  name: string;
  roleId: string;
  password?: string;
  forcePasswordChange: boolean;
  preventPasswordChange: boolean;
  passwordExpiresInDays: number | null;
  userType: string;
  accessLevel: string;
  propertyIds?: string[];
}) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: "Missing SUPABASE_SERVICE_ROLE_KEY in .env.local to enroll users." };
  }
  
  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );
  
  // 1. Create the user in Auth
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: data.email,
    password: data.password || "TempPass123!",
    email_confirm: true,
    user_metadata: { full_name: data.name }
  });
  
  if (authError) return { error: authError.message };
  
  // 2. Update the profile with role, password constraints, type, and access level
  if (authData.user) {
    let expiresAt = null;
    if (data.passwordExpiresInDays) {
      const d = new Date();
      d.setDate(d.getDate() + data.passwordExpiresInDays);
      expiresAt = d.toISOString();
    }

    const { error: insertError } = await supabaseAdmin.from("profiles").insert({ 
      id: authData.user.id,
      email: data.email,
      role_id: data.roleId || null,
      full_name: data.name,
      force_password_change: data.forcePasswordChange,
      prevent_password_change: data.preventPasswordChange,
      password_expires_at: expiresAt,
      user_type: data.userType,
      access_level: data.accessLevel,
      // Optional: you can still set default_property_id to the first one, or leave it as null
      default_property_id: data.propertyIds && data.propertyIds.length > 0 ? data.propertyIds[0] : null,
    });
    
    if (insertError) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      return { error: `Failed to create profile: ${insertError.message}` };
    }

    if (data.propertyIds && data.propertyIds.length > 0) {
      const inserts = data.propertyIds.map(pid => ({ user_id: authData.user.id, property_id: pid }));
      await supabaseAdmin.from("personnel_properties").insert(inserts);
    }
  }
  
  revalidatePath("/admin/personnel");
  return { success: true, message: "User enrolled successfully!" };
}

export interface BulkPersonnelInput {
  name: string;
  email: string;
  employeeNumber?: string;
  roleId?: string;
  password?: string;
  userType: "personnel" | "system";
  accessLevel: "dashboard" | "admin" | "both";
  propertyIds?: string[];
}

export interface BulkEnrollOptions {
  defaultPassword?: string;
  forcePasswordChange: boolean;
  preventPasswordChange: boolean;
  passwordExpiresInDays: number | null;
  skipExisting?: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function bulkEnrollPersonnel(
  items: BulkPersonnelInput[],
  options: BulkEnrollOptions
) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return {
      error: "Missing SUPABASE_SERVICE_ROLE_KEY in .env.local to enroll users.",
    };
  }

  const supabaseSession = await createServerClient();
  const {
    data: { user },
  } = await supabaseSession.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const userPerms = await getUserPermissions(supabaseSession, user.id);
  if (!hasPermission(userPerms, "users.manage")) {
    return { error: "You do not have permission to enroll users." };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { error: "Please provide at least one user to enroll." };
  }

  if (items.length > 100) {
    return { error: "Maximum 100 users can be enrolled per batch." };
  }

  const fallbackPassword = (options.defaultPassword || "TempPass123!").trim();

  const normalized = items.map((item) => {
    const propertyIds = Array.isArray(item.propertyIds)
      ? Array.from(new Set(item.propertyIds.map((id) => id.trim()).filter(Boolean)))
      : [];
    return {
      name: (item.name ?? "").trim(),
      email: (item.email ?? "").trim().toLowerCase(),
      employeeNumber: (item.employeeNumber ?? "").trim(),
      roleId: (item.roleId ?? "").trim(),
      password: (item.password ?? "").trim() || fallbackPassword,
      userType: item.userType,
      accessLevel: item.accessLevel,
      propertyIds,
    };
  });

  const invalidRows: number[] = [];
  normalized.forEach((row, index) => {
    const validType = row.userType === "personnel" || row.userType === "system";
    const validAccess =
      row.accessLevel === "dashboard" ||
      row.accessLevel === "admin" ||
      row.accessLevel === "both";
    if (
      !row.name ||
      !EMAIL_REGEX.test(row.email) ||
      row.password.length < 6 ||
      !validType ||
      !validAccess
    ) {
      invalidRows.push(index + 1);
    }
  });

  if (invalidRows.length > 0) {
    const sample = invalidRows.slice(0, 5).join(", ");
    const suffix = invalidRows.length > 5 ? ` (and ${invalidRows.length - 5} more)` : "";
    return {
      error: `Row(s) ${sample}${suffix} have invalid or missing required fields (name, valid email, password >= 6 chars, user type, or access level).`,
    };
  }

  const seenEmails = new Set<string>();
  const seenEmpIds = new Set<string>();
  const duplicateEmails: string[] = [];
  const duplicateEmpIds: string[] = [];

  for (const row of normalized) {
    if (seenEmails.has(row.email)) {
      if (!duplicateEmails.includes(row.email)) duplicateEmails.push(row.email);
    } else {
      seenEmails.add(row.email);
    }

    if (row.employeeNumber) {
      if (seenEmpIds.has(row.employeeNumber)) {
        if (!duplicateEmpIds.includes(row.employeeNumber)) {
          duplicateEmpIds.push(row.employeeNumber);
        }
      } else {
        seenEmpIds.add(row.employeeNumber);
      }
    }
  }

  if (duplicateEmails.length > 0 || duplicateEmpIds.length > 0) {
    const parts: string[] = [];
    if (duplicateEmails.length > 0) {
      parts.push(`emails: ${duplicateEmails.slice(0, 5).join(", ")}`);
    }
    if (duplicateEmpIds.length > 0) {
      parts.push(`employee IDs: ${duplicateEmpIds.slice(0, 5).join(", ")}`);
    }
    return {
      error: `Duplicate values found in submission (${parts.join("; ")}).`,
    };
  }

  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  // Pre-flight check existing profiles for email & employee_number collisions
  const { data: existingProfiles, error: existingErr } = await supabaseAdmin
    .from("profiles")
    .select("email, employee_number");

  if (existingErr) {
    return { error: `Failed to check existing users: ${existingErr.message}` };
  }

  const existingEmailSet = new Set(
    (existingProfiles || [])
      .map((p) => (p.email ?? "").trim().toLowerCase())
      .filter(Boolean)
  );
  const existingEmpSet = new Set(
    (existingProfiles || [])
      .map((p) => (p.employee_number ?? "").trim())
      .filter(Boolean)
  );

  const conflictingRows = normalized.filter(
    (r) =>
      existingEmailSet.has(r.email) ||
      (r.employeeNumber !== "" && existingEmpSet.has(r.employeeNumber))
  );

  if (conflictingRows.length > 0 && !options.skipExisting) {
    const sample = conflictingRows
      .slice(0, 8)
      .map((r) => (r.employeeNumber ? `${r.email} (${r.employeeNumber})` : r.email))
      .join(", ");
    const suffix =
      conflictingRows.length > 8 ? ` (and ${conflictingRows.length - 8} more)` : "";
    return {
      error: `The following email(s) or employee ID(s) already exist: ${sample}${suffix}`,
    };
  }

  const skippedEmails = conflictingRows.map((r) => r.email);
  const conflictEmailSet = new Set(skippedEmails);
  const rowsToCreate = normalized.filter((r) => !conflictEmailSet.has(r.email));

  if (rowsToCreate.length === 0) {
    return { error: "All provided users already exist in the system." };
  }

  let expiresAt: string | null = null;
  if (options.passwordExpiresInDays) {
    const d = new Date();
    d.setDate(d.getDate() + options.passwordExpiresInDays);
    expiresAt = d.toISOString();
  }

  let createdCount = 0;
  const failures: { email: string; reason: string }[] = [];

  const CHUNK_SIZE = 5;
  for (let i = 0; i < rowsToCreate.length; i += CHUNK_SIZE) {
    const chunk = rowsToCreate.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (row) => {
        const { data: authData, error: authError } =
          await supabaseAdmin.auth.admin.createUser({
            email: row.email,
            password: row.password,
            email_confirm: true,
            user_metadata: { full_name: row.name },
          });

        if (authError || !authData.user) {
          failures.push({
            email: row.email,
            reason: authError?.message || "Failed to create auth account",
          });
          return;
        }

        const { error: insertError } = await supabaseAdmin.from("profiles").insert({
          id: authData.user.id,
          email: row.email,
          full_name: row.name,
          employee_number: row.employeeNumber || null,
          role_id: row.roleId || null,
          force_password_change: options.forcePasswordChange,
          prevent_password_change: options.preventPasswordChange,
          password_expires_at: expiresAt,
          user_type: row.userType,
          access_level: row.accessLevel,
          default_property_id: row.propertyIds.length > 0 ? row.propertyIds[0] : null,
        });

        if (insertError) {
          await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
          failures.push({
            email: row.email,
            reason: insertError.message,
          });
          return;
        }

        if (row.propertyIds.length > 0) {
          const inserts = row.propertyIds.map((pid) => ({
            user_id: authData.user.id,
            property_id: pid,
          }));
          const { error: propError } = await supabaseAdmin
            .from("personnel_properties")
            .insert(inserts);
          if (propError) {
            failures.push({
              email: row.email,
              reason: `Enrolled user, but property assignment failed: ${propError.message}`,
            });
          }
        }

        createdCount += 1;
      })
    );
  }

  revalidatePath("/admin/personnel");

  if (createdCount === 0 && failures.length > 0) {
    return {
      error: `Failed to enroll users. First error (${failures[0].email}): ${failures[0].reason}`,
    };
  }

  return {
    success: true,
    createdCount,
    skippedCount: skippedEmails.length,
    skippedEmails,
    failures,
  };
}

export async function deletePersonnel(userId: string) {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return { error: "Missing SUPABASE_SERVICE_ROLE_KEY to delete users." };
    }

    const supabaseAdmin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Prevent deleting super admins
    const { data: profile, error: profileError } = await supabaseAdmin.from("profiles").select("is_super_admin").eq("id", userId).single();
    
    if (profileError) {
      return { error: `Failed to fetch profile: ${profileError.message}` };
    }
    if (profile?.is_super_admin) {
      return { error: "Cannot delete a Super Admin account." };
    }

    // Workaround 1: Clear created_by on inspection_templates to prevent Foreign Key constraint violation
    const { error: updateError } = await supabaseAdmin
      .from("inspection_templates")
      .update({ created_by: null })
      .eq("created_by", userId);

    if (updateError) {
      return { error: `Failed to clear inspection templates: ${updateError.message}` };
    }

    // Workaround 2: GoTrue sometimes throws a 500 AuthRetryableFetchError when cascade-deleting 
    // a user that has complex triggers (like our audit logs). Deleting the profile explicitly 
    // first bypasses this issue.
    const { error: profileDeleteError } = await supabaseAdmin
      .from("profiles")
      .delete()
      .eq("id", userId);
      
    if (profileDeleteError) {
      return { error: `Failed to delete user profile: ${profileDeleteError.message || JSON.stringify(profileDeleteError)}` };
    }

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    
    if (deleteError) {
      console.error("Error deleting user:", deleteError);
      
      const safeMessage = typeof deleteError === 'object' && deleteError !== null
        ? JSON.stringify(deleteError, Object.getOwnPropertyNames(deleteError))
        : String(deleteError);
      
      return { error: `Failed to delete user: ${safeMessage}` };
    }

    revalidatePath("/admin/personnel");
    return { success: true };
  } catch (e: any) {
    console.error("Unhandled exception in deletePersonnel:", e);
    
    let safeMessage = "Unknown exception";
    if (e && e.message) {
      safeMessage = typeof e.message === 'string' ? e.message : JSON.stringify(e.message);
    } else if (e) {
      safeMessage = JSON.stringify(e);
    }
    
    return { error: `Exception: ${safeMessage}` };
  }
}

export async function resetUserPassword(userId: string) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: "Missing SUPABASE_SERVICE_ROLE_KEY" };
  }
  
  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  
  const tempPassword = "TempPass123!";
  
  const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    password: tempPassword
  });
  
  if (authError) return { error: authError.message };
  
  const { error: profileError } = await supabaseAdmin.from("profiles").update({
    force_password_change: true
  }).eq("id", userId);
  
  if (profileError) return { error: profileError.message };
  
  return { success: true, tempPassword };
}
