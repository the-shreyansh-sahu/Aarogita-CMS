"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";

export async function getCommunicationsBootstrapAction() {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  const [triggersRes, logsRes] = await Promise.all([
    supabase.from("comm_triggers").select("*").order("key", { ascending: true }),
    supabase
      .from("comm_logs")
      .select("*, patients(full_name, phone), branches(name)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (triggersRes.error) throw new Error(triggersRes.error.message);
  if (logsRes.error) throw new Error(logsRes.error.message);

  return {
    triggers: triggersRes.data ?? [],
    logs: logsRes.data ?? [],
  };
}

export async function toggleCommTriggerAction(key: string, isEnabled: boolean) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const { error } = await supabase
    .from("comm_triggers")
    .update({ is_enabled: isEnabled, updated_at: new Date().toISOString() })
    .eq("key", key);

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/communications");
  return { ok: true as const };
}

export async function retryCommLogAction(logId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const { error } = await supabase
    .from("comm_logs")
    .update({ status: "queued", error_message: null })
    .eq("id", logId);

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/communications");
  return { ok: true as const };
}
