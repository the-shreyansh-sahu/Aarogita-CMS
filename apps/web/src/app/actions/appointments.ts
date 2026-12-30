"use server";

import { revalidatePath } from "next/cache";
import type { AppointmentStatus } from "@aarogita/shared";
import { createServerSupabase } from "@/lib/supabase/server";

export async function getAppointmentsBootstrapAction(filters?: {
  branchId?: string;
  date?: string;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  const [branchesRes, roomsRes, staffRes, patientsRes, packagesRes] = await Promise.all([
    supabase.from("branches").select("id, name, code, slot_duration_mins").eq("is_active", true).order("name"),
    supabase.from("rooms").select("id, branch_id, name, floor_or_suite").eq("is_active", true).order("name"),
    supabase.from("staff_profiles").select("user_id, full_name, title").eq("is_practitioner", true).eq("is_active", true).order("full_name"),
    supabase.from("patients").select("id, full_name, phone, patient_code").order("full_name").limit(200),
    supabase.from("patient_packages").select("id, patient_id, total_sessions, used_sessions, status, expires_at, catalog_items(name)").eq("status", "active"),
  ]);

  let apptQuery = supabase
    .from("appointments")
    .select("*, patients(full_name, phone, patient_code), branches(name), staff_profiles(full_name), rooms(name), patient_packages(id, total_sessions, used_sessions, status, catalog_items(name))")
    .order("starts_at", { ascending: true });

  if (filters?.branchId && filters.branchId !== "all") {
    apptQuery = apptQuery.eq("branch_id", filters.branchId);
  }
  if (filters?.date) {
    const start = `${filters.date}T00:00:00+05:30`;
    const end = `${filters.date}T23:59:59+05:30`;
    apptQuery = apptQuery.gte("starts_at", start).lte("starts_at", end);
  }

  const apptRes = await apptQuery;
  if (apptRes.error) throw new Error(apptRes.error.message);

  return {
    appointments: apptRes.data ?? [],
    branches: branchesRes.data ?? [],
    rooms: roomsRes.data ?? [],
    practitioners: staffRes.data ?? [],
    patients: patientsRes.data ?? [],
    packages: packagesRes.data ?? [],
  };
}

export async function createAppointmentAction(input: {
  branchId: string;
  patientId: string;
  staffId: string;
  roomId?: string;
  patientPackageId?: string;
  source: "scheduled" | "walk_in";
  date: string; // YYYY-MM-DD
  timeHHMM: string; // e.g., "09:30"
  durationMins: number;
  reason?: string;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const startsAt = new Date(`${input.date}T${input.timeHHMM}:00+05:30`);
  const endsAt = new Date(startsAt.getTime() + input.durationMins * 60_000);

  const { data, error } = await supabase
    .from("appointments")
    .insert({
      branch_id: input.branchId,
      patient_id: input.patientId,
      staff_id: input.staffId || null,
      room_id: input.roomId || null,
      patient_package_id: input.patientPackageId || null,
      source: input.source,
      status: input.source === "walk_in" ? "checked_in" : "booked",
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      reason: input.reason || null,
      created_by: user?.id ?? null,
    })
    .select("*")
    .single();

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/appointments");
  return { ok: true as const, appointment: data };
}

export async function updateAppointmentStatusAction(
  appointmentId: string,
  status: AppointmentStatus,
  cancellationReason?: string
) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  if (status === "completed") {
    // Atomic RPC: marks completed AND deducts 1 linked package session credit
    const { data, error } = await supabase.rpc("complete_appointment_with_redemption", {
      p_appointment_id: appointmentId,
    });
    if (error) return { ok: false as const, error: error.message };
    revalidatePath("/appointments");
    revalidatePath("/patients");
    return { ok: true as const, appointment: data };
  }

  const { data, error } = await supabase
    .from("appointments")
    .update({
      status,
      cancellation_reason: status === "cancelled" ? cancellationReason ?? "Cancelled by staff" : null,
    })
    .eq("id", appointmentId)
    .select("*")
    .single();

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/appointments");
  return { ok: true as const, appointment: data };
}
