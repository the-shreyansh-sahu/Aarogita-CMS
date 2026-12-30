import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { renderTreatmentSuggestedHtml } from "@/lib/pdf-template";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createServerSupabase();
  if (!supabase) {
    return new NextResponse("Supabase not configured", { status: 500 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { data: doc, error } = await supabase
    .from("treatment_documents")
    .select(
      "*, consultations(chief_complaint, diagnosis), branches(name, address, city, state, phone, email), patients(full_name, patient_code, phone, dob, gender), staff_profiles(full_name, title, signature_url)"
    )
    .eq("id", id)
    .single();

  if (error || !doc) {
    return new NextResponse("Document not found", { status: 404 });
  }

  // Generate short-lived signed URL for static signature JPG/PNG if present
  const sigPath = (doc.signature_url ??
    (doc.staff_profiles as { signature_url?: string | null } | null)?.signature_url) as
    | string
    | null;
  let signatureSignedUrl: string | null = null;
  if (sigPath) {
    const { data: signed } = await supabase.storage
      .from("signatures")
      .createSignedUrl(sigPath, 300);
    signatureSignedUrl = signed?.signedUrl ?? null;
  }

  const branch = doc.branches as {
    name: string;
    address: string;
    city: string;
    state: string;
    phone: string;
    email: string | null;
  };
  const patient = doc.patients as {
    full_name: string;
    patient_code: string;
    phone: string;
    dob: string;
    gender: string;
  };
  const staff = (doc.staff_profiles ?? { full_name: "Practitioner", title: null }) as {
    full_name: string;
    title: string | null;
  };
  const consult = (doc.consultations ?? { chief_complaint: null, diagnosis: null }) as {
    chief_complaint: string | null;
    diagnosis: string | null;
  };

  const html = renderTreatmentSuggestedHtml({
    documentTitle: doc.title,
    documentId: doc.id,
    version: doc.version,
    finalizedAt: doc.finalized_at,
    branch,
    patient: {
      fullName: patient.full_name,
      patientCode: patient.patient_code,
      phone: patient.phone,
      dob: patient.dob,
      gender: patient.gender,
    },
    practitioner: {
      fullName: staff.full_name,
      title: staff.title,
      signatureDataUrl: signatureSignedUrl,
    },
    chiefComplaint: consult.chief_complaint,
    diagnosis: consult.diagnosis,
    contentHtml: doc.content_html,
  });

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
