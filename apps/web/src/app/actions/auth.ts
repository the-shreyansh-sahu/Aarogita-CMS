"use server";

import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export async function getCurrentStaffContextAction() {
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [profileRes, branchesRes] = await Promise.all([
    supabase
      .from("staff_profiles")
      .select("*, roles(id, name, slug)")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("branches")
      .select("id, name, code, gstin, address")
      .eq("is_active", true)
      .order("name"),
  ]);

  let permissions: string[] = [];
  const roleId = profileRes.data?.role_id as string | undefined;
  if (roleId) {
    const { data: rpRows } = await supabase
      .from("role_permissions")
      .select("permission_key")
      .eq("role_id", roleId);
    permissions = (rpRows ?? []).map((r) => r.permission_key as string);
  }

  return {
    user: { id: user.id, email: user.email ?? "" },
    profile: profileRes.data,
    branches: branchesRes.data ?? [],
    permissions,
  };
}

export async function signOutAction() {
  const supabase = await createServerSupabase();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/login");
}
