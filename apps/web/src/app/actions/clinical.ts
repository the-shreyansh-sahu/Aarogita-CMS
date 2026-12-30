"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";

export async function getConsultationBootstrapAction(appointmentId?: string) {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [patientsRes, branchesRes, templatesRes, appointmentsRes, staffProfileRes] =
    await Promise.all([
      supabase
        .from("patients")
        .select("id, patient_code, full_name, phone, dob, gender, allergies, baseline_vitals")
        .order("full_name")
        .limit(200),
      supabase
        .from("branches")
        .select("id, name, code, address, city, state, phone, email, gstin")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("doc_templates")
        .select("id, name, slash_command, description, content_html")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("appointments")
        .select("id, branch_id, patient_id, staff_id, starts_at, status, patients(full_name, patient_code)")
        .in("status", ["booked", "checked_in", "in_consultation", "completed"])
        .order("starts_at", { ascending: false })
        .limit(50),
      user
        ? supabase
            .from("staff_profiles")
            .select("user_id, full_name, title, signature_url")
            .eq("user_id", user.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

  if (patientsRes.error) throw new Error(patientsRes.error.message);

  let signedSignatureUrl: string | null = null;
  const sigPath = staffProfileRes.data?.signature_url;
  if (sigPath) {
    const { data: sig } = await supabase.storage
      .from("signatures")
      .createSignedUrl(sigPath, 3600);
    signedSignatureUrl = sig?.signedUrl ?? null;
  }

  return {
    patients: patientsRes.data ?? [],
    branches: branchesRes.data ?? [],
    templates: templatesRes.data ?? [],
    appointments: appointmentsRes.data ?? [],
    currentStaff: staffProfileRes.data
      ? { ...staffProfileRes.data, signedSignatureUrl }
      : null,
    selectedAppointmentId: appointmentId ?? null,
  };
}

export async function getPatientClinicalHistoryAction(patientId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  const [consultsRes, docsRes, plansRes, packagesRes] = await Promise.all([
    supabase
      .from("consultations")
      .select("*, branches(name), staff_profiles(full_name)")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("treatment_documents")
      .select("id, consultation_id, title, content_html, is_locked, finalized_at, version, created_at, branches(name)")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("treatment_plans")
      .select("id, title, diagnosis_summary, total_sessions, status, created_at, treatment_plan_sessions(id, session_number, milestone_title, completed_at)")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("patient_packages")
      .select("id, total_sessions, used_sessions, status, catalog_items(name)")
      .eq("patient_id", patientId)
      .eq("status", "active"),
  ]);

  return {
    consultations: consultsRes.data ?? [],
    documents: docsRes.data ?? [],
    plans: plansRes.data ?? [],
    packages: packagesRes.data ?? [],
  };
}

export async function saveConsultationDraftAction(input: {
  consultationId?: string;
  documentId?: string;
  branchId: string;
  patientId: string;
  appointmentId?: string;
  chiefComplaint: string;
  vitals: { bp?: string; pulse?: string; weight_kg?: string; spo2?: string };
  observations?: string;
  diagnosis: string;
  privateInternalNotes: string;
  docTitle: string;
  contentJson: Record<string, unknown>;
  contentHtml: string;
  finalize?: boolean;
  completePlanSessionId?: string;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Authentication required." };

  let consultationId = input.consultationId;
  if (consultationId) {
    const { error } = await supabase
      .from("consultations")
      .update({
        chief_complaint: input.chiefComplaint,
        vitals: input.vitals,
        observations: input.observations ?? null,
        diagnosis: input.diagnosis,
        private_internal_notes: input.privateInternalNotes,
      })
      .eq("id", consultationId);
    if (error) return { ok: false as const, error: error.message };
  } else {
    const { data, error } = await supabase
      .from("consultations")
      .insert({
        branch_id: input.branchId,
        patient_id: input.patientId,
        appointment_id: input.appointmentId || null,
        staff_id: user.id,
        chief_complaint: input.chiefComplaint,
        vitals: input.vitals,
        observations: input.observations ?? null,
        diagnosis: input.diagnosis,
        private_internal_notes: input.privateInternalNotes,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false as const, error: error?.message ?? "Failed to save consultation." };
    consultationId = data.id;
  }

  // Pull current practitioner's uploaded static signature path (if any)
  const { data: staffProfile } = await supabase
    .from("staff_profiles")
    .select("signature_url")
    .eq("user_id", user.id)
    .maybeSingle();

  let documentId = input.documentId;
  const finalizedAt = input.finalize ? new Date().toISOString() : null;

  if (documentId) {
    const { error } = await supabase
      .from("treatment_documents")
      .update({
        title: input.docTitle || "Treatment Suggested",
        content_json: input.contentJson,
        content_html: input.contentHtml,
        signature_url: staffProfile?.signature_url ?? null,
        is_locked: Boolean(input.finalize),
        finalized_at: finalizedAt,
      })
      .eq("id", documentId);
    if (error) return { ok: false as const, error: error.message };
  } else {
    const { data: docData, error } = await supabase
      .from("treatment_documents")
      .insert({
        consultation_id: consultationId,
        branch_id: input.branchId,
        patient_id: input.patientId,
        staff_id: user.id,
        title: input.docTitle || "Treatment Suggested",
        content_json: input.contentJson,
        content_html: input.contentHtml,
        signature_url: staffProfile?.signature_url ?? null,
        is_locked: Boolean(input.finalize),
        finalized_at: finalizedAt,
        version: 1,
      })
      .select("id")
      .single();
    if (error || !docData) return { ok: false as const, error: error?.message ?? "Failed to save document." };
    documentId = docData.id;
  }

  // Auto-complete linked treatment plan session when consultation is finalized
  let completedSessionNumber: number | null = null;
  if (input.finalize && input.completePlanSessionId) {
    const { data: sessionRow } = await supabase
      .from("treatment_plan_sessions")
      .update({
        completed_at: new Date().toISOString(),
        consultation_id: consultationId,
        progress_notes: input.diagnosis
          ? `Finalized consultation: ${input.diagnosis}`
          : "Completed during consultation.",
      })
      .eq("id", input.completePlanSessionId)
      .select("treatment_plan_id, session_number")
      .maybeSingle();

    if (sessionRow) {
      completedSessionNumber = sessionRow.session_number as number;
      const { data: remaining } = await supabase
        .from("treatment_plan_sessions")
        .select("id")
        .eq("treatment_plan_id", sessionRow.treatment_plan_id)
        .is("completed_at", null);
      if ((remaining ?? []).length === 0) {
        await supabase
          .from("treatment_plans")
          .update({ status: "completed" })
          .eq("id", sessionRow.treatment_plan_id);
      }
    }
  }

  revalidatePath("/consultations");
  revalidatePath("/treatment-plans");
  revalidatePath("/patients");
  revalidatePath("/audit");
  return {
    ok: true as const,
    consultationId,
    documentId,
    isLocked: Boolean(input.finalize),
    completedSessionNumber,
  };
}

export async function createDocTemplateAction(input: {
  name: string;
  slashCommand: string;
  description?: string;
  contentHtml: string;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const slash = input.slashCommand.startsWith("/")
    ? input.slashCommand.trim().toLowerCase()
    : `/${input.slashCommand.trim().toLowerCase()}`;

  const { data, error } = await supabase
    .from("doc_templates")
    .insert({
      name: input.name.trim(),
      slash_command: slash,
      description: input.description?.trim() || null,
      content_html: input.contentHtml,
      created_by: user?.id ?? null,
    })
    .select("id, name, slash_command, description, content_html")
    .single();

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/consultations");
  return { ok: true as const, template: data };
}

export async function uploadStaffSignatureAction(formData: FormData) {
  const file = formData.get("file") as File | null;
  if (!file) return { ok: false as const, error: "Choose a JPG or PNG image." };
  if (!["image/png", "image/jpeg", "image/jpg"].includes(file.type)) {
    return { ok: false as const, error: "Only JPG and PNG signature images are allowed." };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Authentication required." };

  const ext = file.type === "image/png" ? "png" : "jpg";
  const storagePath = `staff/${user.id}/signature-${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await supabase.storage
    .from("signatures")
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: true,
    });
  if (uploadError) return { ok: false as const, error: uploadError.message };

  const { error: profileError } = await supabase
    .from("staff_profiles")
    .update({ signature_url: storagePath })
    .eq("user_id", user.id);
  if (profileError) return { ok: false as const, error: profileError.message };

  const { data: signed } = await supabase.storage
    .from("signatures")
    .createSignedUrl(storagePath, 3600);

  revalidatePath("/consultations");
  return { ok: true as const, signatureUrl: signed?.signedUrl ?? null };
}

export async function removeStaffSignatureAction() {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Authentication required." };

  const { data: profile } = await supabase
    .from("staff_profiles")
    .select("signature_url")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profile?.signature_url) {
    await supabase.storage.from("signatures").remove([profile.signature_url]);
  }

  const { error } = await supabase
    .from("staff_profiles")
    .update({ signature_url: null })
    .eq("user_id", user.id);

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/consultations");
  return { ok: true as const };
}

// ----------------------------------------------------------------------------
// Multi-Session Treatment Plans (live CRUD)
// ----------------------------------------------------------------------------

export async function getTreatmentPlansBootstrapAction() {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  const [templatesRes, catalogRes, plansRes, sessionsRes, patientsRes, packagesRes] = await Promise.all([
    supabase
      .from("plan_templates")
      .select("*, catalog_items(id, name, total_price)")
      .order("created_at", { ascending: false }),
    supabase
      .from("catalog_items")
      .select("id, name, type, total_price")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("treatment_plans")
      .select("*, patients(full_name, patient_code, phone), patient_packages(total_sessions, used_sessions, catalog_items(name))")
      .order("created_at", { ascending: false }),
    supabase
      .from("treatment_plan_sessions")
      .select("*")
      .order("session_number", { ascending: true }),
    supabase
      .from("patients")
      .select("id, full_name, patient_code")
      .order("full_name")
      .limit(200),
    supabase
      .from("patient_packages")
      .select("id, patient_id, total_sessions, used_sessions, catalog_items(name)")
      .eq("status", "active"),
  ]);

  if (plansRes.error) throw new Error(plansRes.error.message);

  return {
    templates: templatesRes.data ?? [],
    catalogItems: catalogRes.data ?? [],
    plans: plansRes.data ?? [],
    sessions: sessionsRes.data ?? [],
    patients: patientsRes.data ?? [],
    packages: packagesRes.data ?? [],
  };
}

export async function createPlanTemplateAction(input: {
  title: string;
  diagnosisSummary: string;
  totalSessions: number;
  catalogItemId?: string;
  milestones?: string[];
  sacCode?: string;
  basePrice?: number;
  gstAmount?: number;
  totalPrice?: number;
  validityDays?: number;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const count = Math.max(1, Number(input.totalSessions));
  const defaultMilestones = Array.from({ length: count }, (_, idx) => {
    const label = input.milestones?.[idx]?.trim();
    return label || `Session ${idx + 1}`;
  });

  // Automatically create linked prepaid catalog_items row when pricing is supplied
  let linkedCatalogId = input.catalogItemId || null;
  if (!linkedCatalogId && typeof input.basePrice === "number") {
    const base = Number(input.basePrice);
    const gst = Number(input.gstAmount ?? 0);
    const total = Number(input.totalPrice ?? base + gst);
    if (Math.abs(base + gst - total) >= 0.01) {
      return {
        ok: false as const,
        error: "Total price must equal Base Price + GST Amount.",
      };
    }
    const { data: cat, error: catErr } = await supabase
      .from("catalog_items")
      .insert({
        name: input.title.trim(),
        description: input.diagnosisSummary.trim() || null,
        type: count > 1 ? "package" : "standalone",
        sac_code: (input.sacCode || "999319").trim(),
        base_price: base,
        gst_amount: gst,
        total_price: total,
        total_sessions: count,
        validity_days: input.validityDays ? Number(input.validityDays) : null,
        is_active: true,
      })
      .select("id")
      .single();
    if (catErr || !cat) {
      return {
        ok: false as const,
        error: catErr?.message ?? "Failed to create catalog pricing.",
      };
    }
    linkedCatalogId = cat.id;
  }

  const { data, error } = await supabase
    .from("plan_templates")
    .insert({
      title: input.title.trim(),
      diagnosis_summary: input.diagnosisSummary.trim() || null,
      total_sessions: count,
      catalog_item_id: linkedCatalogId,
      default_milestones: defaultMilestones,
      is_active: true,
      created_by: user?.id ?? null,
    })
    .select("*")
    .single();

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/treatment-plans");
  revalidatePath("/patients");
  revalidatePath("/billing");
  return { ok: true as const, template: data };
}

export async function linkPlanTemplatePricingAction(input: {
  templateId: string;
  sacCode: string;
  basePrice: number;
  gstAmount: number;
  totalPrice: number;
  validityDays?: number;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const base = Number(input.basePrice);
  const gst = Number(input.gstAmount);
  const total = Number(input.totalPrice);
  if (Math.abs(base + gst - total) >= 0.01) {
    return { ok: false as const, error: "Total price must equal Base Price + GST Amount." };
  }

  const { data: tpl, error: tplErr } = await supabase
    .from("plan_templates")
    .select("*")
    .eq("id", input.templateId)
    .single();
  if (tplErr || !tpl) {
    return { ok: false as const, error: tplErr?.message ?? "Plan not found." };
  }

  const { data: cat, error: catErr } = await supabase
    .from("catalog_items")
    .insert({
      name: tpl.title,
      description: tpl.diagnosis_summary,
      type: tpl.total_sessions > 1 ? "package" : "standalone",
      sac_code: input.sacCode.trim() || "999319",
      base_price: base,
      gst_amount: gst,
      total_price: total,
      total_sessions: tpl.total_sessions,
      validity_days: input.validityDays ? Number(input.validityDays) : null,
      is_active: true,
    })
    .select("id")
    .single();
  if (catErr || !cat) {
    return { ok: false as const, error: catErr?.message ?? "Failed to save pricing." };
  }

  const { error: updErr } = await supabase
    .from("plan_templates")
    .update({ catalog_item_id: cat.id })
    .eq("id", tpl.id);
  if (updErr) return { ok: false as const, error: updErr.message };

  revalidatePath("/treatment-plans");
  revalidatePath("/billing");
  return { ok: true as const };
}

export async function togglePlanTemplateActiveAction(id: string, isActive: boolean) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const { error } = await supabase
    .from("plan_templates")
    .update({ is_active: isActive })
    .eq("id", id);

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/treatment-plans");
  revalidatePath("/patients");
  return { ok: true as const };
}

export async function assignPlanTemplateToPatientAction(
  patientId: string,
  templateId: string
) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: tpl, error: tplErr } = await supabase
    .from("plan_templates")
    .select("*")
    .eq("id", templateId)
    .single();
  if (tplErr || !tpl) {
    return { ok: false as const, error: tplErr?.message ?? "Standardized plan not found." };
  }

  const { data: plan, error: planErr } = await supabase
    .from("treatment_plans")
    .insert({
      patient_id: patientId,
      plan_template_id: tpl.id,
      created_by: user?.id ?? null,
      title: tpl.title,
      diagnosis_summary: tpl.diagnosis_summary,
      total_sessions: tpl.total_sessions,
      status: "active",
    })
    .select("*")
    .single();
  if (planErr || !plan) {
    return { ok: false as const, error: planErr?.message ?? "Failed to assign plan." };
  }

  const milestones = Array.isArray(tpl.default_milestones) ? tpl.default_milestones : [];
  const sessionRows = Array.from({ length: tpl.total_sessions }, (_, idx) => ({
    treatment_plan_id: plan.id,
    session_number: idx + 1,
    milestone_title: String(milestones[idx] ?? `Session ${idx + 1}`),
  }));
  await supabase.from("treatment_plan_sessions").insert(sessionRows);

  revalidatePath("/patients");
  revalidatePath("/treatment-plans");
  revalidatePath("/consultations");
  revalidatePath("/billing");
  return { ok: true as const, plan };
}

export async function createTreatmentPlanAction(input: {
  patientId: string;
  patientPackageId?: string;
  title: string;
  diagnosisSummary: string;
  totalSessions: number;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: plan, error } = await supabase
    .from("treatment_plans")
    .insert({
      patient_id: input.patientId,
      patient_package_id: input.patientPackageId || null,
      created_by: user?.id ?? null,
      title: input.title.trim(),
      diagnosis_summary: input.diagnosisSummary.trim() || null,
      total_sessions: input.totalSessions,
      status: "active",
    })
    .select("*")
    .single();

  if (error || !plan) return { ok: false as const, error: error?.message ?? "Failed to create plan." };

  // Pre-seed numbered session milestone rows
  const sessionRows = Array.from({ length: input.totalSessions }, (_, idx) => ({
    treatment_plan_id: plan.id,
    session_number: idx + 1,
    milestone_title: `Session ${idx + 1}`,
  }));
  await supabase.from("treatment_plan_sessions").insert(sessionRows);

  revalidatePath("/treatment-plans");
  return { ok: true as const, plan };
}

export async function updateTreatmentPlanSessionAction(input: {
  sessionId: string;
  milestoneTitle: string;
  progressNotes: string;
  beforeAfterNotes: string;
  markCompleted: boolean;
}) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const { error } = await supabase
    .from("treatment_plan_sessions")
    .update({
      milestone_title: input.milestoneTitle.trim(),
      progress_notes: input.progressNotes.trim() || null,
      before_after_notes: input.beforeAfterNotes.trim() || null,
      completed_at: input.markCompleted ? new Date().toISOString() : null,
    })
    .eq("id", input.sessionId);

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/treatment-plans");
  return { ok: true as const };
}
