"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { branchSchema, roleSchema } from "@aarogita/shared";

export async function getAdminBootstrapData() {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase is not configured.");

  const [branchesRes, roomsRes, rolesRes, permsRes, rolePermsRes, staffRes, staffBranchesRes] =
    await Promise.all([
      supabase.from("branches").select("*").order("created_at", { ascending: true }),
      supabase.from("rooms").select("*").order("name", { ascending: true }),
      supabase.from("roles").select("*").order("created_at", { ascending: true }),
      supabase.from("permissions").select("*").order("module", { ascending: true }),
      supabase.from("role_permissions").select("*"),
      supabase.from("staff_profiles").select("*").order("created_at", { ascending: true }),
      supabase.from("staff_branches").select("*"),
    ]);

  if (branchesRes.error) throw new Error(branchesRes.error.message);
  if (rolesRes.error) throw new Error(rolesRes.error.message);
  if (permsRes.error) throw new Error(permsRes.error.message);

  return {
    branches: branchesRes.data ?? [],
    rooms: roomsRes.data ?? [],
    roles: rolesRes.data ?? [],
    permissions: permsRes.data ?? [],
    rolePermissions: rolePermsRes.data ?? [],
    staff: staffRes.data ?? [],
    staffBranches: staffBranchesRes.data ?? [],
  };
}

export async function toggleRolePermissionAction(
  roleId: string,
  permissionKey: string,
  grant: boolean
) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured" };

  if (grant) {
    const { error } = await supabase
      .from("role_permissions")
      .insert({ role_id: roleId, permission_key: permissionKey });
    if (error && error.code !== "23505") {
      return { ok: false as const, error: error.message };
    }
  } else {
    const { error } = await supabase
      .from("role_permissions")
      .delete()
      .eq("role_id", roleId)
      .eq("permission_key", permissionKey);
    if (error) return { ok: false as const, error: error.message };
  }

  revalidatePath("/admin");
  return { ok: true as const };
}

export async function createCustomRoleAction(name: string, description?: string) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

  const parsed = roleSchema.safeParse({ name, slug, description, is_system: false });
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid role" };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured" };

  const { data, error } = await supabase
    .from("roles")
    .insert({
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description ?? "Custom role created via Admin Console.",
      is_system: false,
    })
    .select("*")
    .single();

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin");
  return { ok: true as const, role: data };
}

export async function createBranchAction(rawInput: {
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email?: string;
  gstin: string;
  invoice_prefix: string;
  slot_duration_mins: number;
  buffer_mins: number;
}) {
  const parsed = branchSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid branch data" };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured" };

  const { data, error } = await supabase
    .from("branches")
    .insert({
      code: parsed.data.code,
      name: parsed.data.name,
      address: parsed.data.address,
      city: parsed.data.city,
      state: parsed.data.state,
      pincode: parsed.data.pincode,
      phone: parsed.data.phone,
      email: parsed.data.email || null,
      gstin: parsed.data.gstin,
      invoice_prefix: parsed.data.invoice_prefix,
      slot_duration_mins: parsed.data.slot_duration_mins,
      buffer_mins: parsed.data.buffer_mins,
    })
    .select("*")
    .single();

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin");
  return { ok: true as const, branch: data };
}

export async function createRoomAction(input: {
  branchId: string;
  name: string;
  floorOrSuite?: string;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured" };

  const { error } = await supabase.from("rooms").insert({
    branch_id: input.branchId,
    name: input.name.trim(),
    floor_or_suite: input.floorOrSuite?.trim() || null,
    is_active: true,
  });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin");
  revalidatePath("/appointments");
  return { ok: true as const };
}

export async function inviteStaffMemberAction(input: {
  fullName: string;
  email: string;
  password: string;
  title: string;
  roleId: string;
  allBranches: boolean;
  branchIds: string[];
  isPractitioner: boolean;
}) {
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return { ok: false as const, error: "Supabase not configured" };

    // Verify caller is authenticated staff with staff.create permission (enforced by RLS too)
    const { data: hasPerm } = await supabase.rpc("has_permission", { p_key: "staff.create" });
    if (!hasPerm) {
      return { ok: false as const, error: "Permission denied: staff.create required." };
    }

    const admin = createAdminSupabase();
    const { data: createdAuth, error: authError } = await admin.auth.admin.createUser({
      email: input.email.trim(),
      password: input.password,
      email_confirm: true,
    });
    if (authError || !createdAuth.user) {
      return { ok: false as const, error: authError?.message ?? "Failed to create auth user." };
    }

    const userId = createdAuth.user.id;
    const { error: profileError } = await admin.from("staff_profiles").insert({
      user_id: userId,
      full_name: input.fullName.trim(),
      email: input.email.trim(),
      title: input.title.trim() || null,
      role_id: input.roleId,
      all_branches: input.allBranches,
      is_practitioner: input.isPractitioner,
      is_active: true,
    });

    if (profileError) {
      return { ok: false as const, error: profileError.message };
    }

    if (!input.allBranches && input.branchIds.length > 0) {
      const { error: sbError } = await admin.from("staff_branches").insert(
        input.branchIds.map((branchId) => ({
          staff_user_id: userId,
          branch_id: branchId,
        }))
      );
      if (sbError) return { ok: false as const, error: sbError.message };
    }

    revalidatePath("/admin");
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Failed to invite staff" };
  }
}

export async function getAuditLogsAction(filters?: {
  branchId?: string;
  entityType?: string;
  action?: string;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  let query = supabase
    .from("audit_logs")
    .select("*")
    .order("recorded_at", { ascending: false })
    .limit(200);

  if (filters?.branchId && filters.branchId !== "all") {
    query = query.eq("branch_id", filters.branchId);
  }
  if (filters?.entityType && filters.entityType !== "all") {
    query = query.eq("entity_type", filters.entityType);
  }
  if (filters?.action && filters.action !== "all") {
    query = query.eq("action", filters.action);
  }

  const [logsRes, branchesRes, staffRes] = await Promise.all([
    query,
    supabase.from("branches").select("id, name"),
    supabase.from("staff_profiles").select("user_id, full_name"),
  ]);

  if (logsRes.error) throw new Error(logsRes.error.message);

  return {
    logs: logsRes.data ?? [],
    branches: branchesRes.data ?? [],
    staff: staffRes.data ?? [],
  };
}
