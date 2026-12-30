"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { patientSchema } from "@aarogita/shared";

export async function getPatientsBootstrapAction(search?: string) {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  let query = supabase
    .from("patients")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  const q = search?.trim();
  if (q) {
    query = query.or(
      `full_name.ilike.%${q}%,phone.ilike.%${q}%,patient_code.ilike.%${q}%`
    );
  }

  const [patientsRes, branchesRes] = await Promise.all([
    query,
    supabase.from("branches").select("id, name, code").eq("is_active", true).order("name"),
  ]);

  if (patientsRes.error) throw new Error(patientsRes.error.message);
  return {
    patients: patientsRes.data ?? [],
    branches: branchesRes.data ?? [],
  };
}

export async function getPatientDetailsAction(patientId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  const [consentsRes, packagesRes, appointmentsRes, filesRes, plansRes, templatesRes] = await Promise.all([
    supabase
      .from("patient_consents")
      .select("*")
      .eq("patient_id", patientId)
      .order("recorded_at", { ascending: false }),
    supabase
      .from("patient_packages")
      .select("*, catalog_items(name), branches!patient_packages_purchased_branch_id_fkey(name)")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("appointments")
      .select("*, branches(name), staff_profiles(full_name), rooms(name)")
      .eq("patient_id", patientId)
      .order("starts_at", { ascending: false }),
    supabase
      .from("patient_files")
      .select("*")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("treatment_plans")
      .select("id, title, total_sessions, status, created_at, treatment_plan_sessions(id, completed_at)")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("plan_templates")
      .select("id, title, total_sessions, diagnosis_summary")
      .eq("is_active", true)
      .order("title"),
  ]);

  return {
    consents: consentsRes.data ?? [],
    packages: packagesRes.data ?? [],
    appointments: appointmentsRes.data ?? [],
    files: filesRes.data ?? [],
    treatmentPlans: plansRes.data ?? [],
    planTemplates: templatesRes.data ?? [],
  };
}

export async function registerPatientAction(rawInput: {
  full_name: string;
  phone: string;
  email?: string;
  dob: string;
  gender: "male" | "female" | "other" | "prefer_not_to_say";
  home_branch_id?: string;
  allergies?: string;
  intake_notes?: string;
  clinical_care_consent: boolean;
  whatsapp_comms_consent: boolean;
}) {
  const parsed = patientSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid patient details.",
    };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: patient, error } = await supabase
    .from("patients")
    .insert({
      full_name: parsed.data.full_name,
      phone: parsed.data.phone,
      email: parsed.data.email || null,
      dob: parsed.data.dob,
      gender: parsed.data.gender,
      home_branch_id: rawInput.home_branch_id || null,
      allergies: parsed.data.allergies || null,
      intake_notes: parsed.data.intake_notes || null,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false as const,
        error: `A patient with phone ${parsed.data.phone} is already registered.`,
      };
    }
    return { ok: false as const, error: error.message };
  }

  await supabase.from("patient_consents").insert({
    patient_id: patient.id,
    clinical_care: parsed.data.clinical_care_consent,
    whatsapp_comms: parsed.data.whatsapp_comms_consent,
    captured_via: "staff_portal",
    captured_by: user?.id ?? null,
    notes: "Initial DPDP consent captured at registration.",
  });

  revalidatePath("/patients");
  return { ok: true as const, patient };
}

export async function recordPatientConsentAction(
  patientId: string,
  clinicalCare: boolean,
  whatsappComms: boolean,
  notes: string
) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.from("patient_consents").insert({
    patient_id: patientId,
    clinical_care: clinicalCare,
    whatsapp_comms: whatsappComms,
    captured_via: "staff_portal",
    captured_by: user?.id ?? null,
    notes,
  });

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/patients");
  return { ok: true as const };
}

export async function getPatientFileSignedUrlAction(storagePath: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const { data, error } = await supabase.storage
    .from("patient-files")
    .createSignedUrl(storagePath, 120);

  if (error || !data) {
    return { ok: false as const, error: error?.message ?? "Failed to create signed URL." };
  }
  return { ok: true as const, url: data.signedUrl };
}

export async function uploadPatientFileAction(formData: FormData) {
  const patientId = String(formData.get("patientId") ?? "");
  const category = String(formData.get("category") ?? "Report");
  const file = formData.get("file") as File | null;
  if (!patientId || !file) {
    return { ok: false as const, error: "Patient and file are required." };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Authentication required." };

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `patients/${patientId}/${Date.now()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await supabase.storage
    .from("patient-files")
    .upload(storagePath, buffer, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
  if (uploadErr) return { ok: false as const, error: uploadErr.message };

  const { error: dbErr } = await supabase.from("patient_files").insert({
    patient_id: patientId,
    uploaded_by: user.id,
    file_name: file.name,
    storage_path: storagePath,
    mime_type: file.type || "application/octet-stream",
    size_bytes: file.size,
    category,
  });
  if (dbErr) return { ok: false as const, error: dbErr.message };

  revalidatePath("/patients");
  return { ok: true as const };
}
