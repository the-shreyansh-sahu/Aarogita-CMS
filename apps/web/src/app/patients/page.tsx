"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, FileText, Plus, Search, ShieldCheck, Upload, X } from "lucide-react";
import { formatDateIN, formatDateTimeIN, remainingSessions } from "@aarogita/shared";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOver } from "@/components/ui/MotionPrimitives";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { TableSkeleton } from "@/components/ui/Skeleton";
import {
  getPatientDetailsAction,
  getPatientFileSignedUrlAction,
  getPatientsBootstrapAction,
  recordPatientConsentAction,
  registerPatientAction,
  uploadPatientFileAction,
} from "@/app/actions/patients";
import { assignPlanTemplateToPatientAction } from "@/app/actions/clinical";

interface PatientDbRow {
  id: string;
  patient_code: string;
  full_name: string;
  phone: string;
  email: string | null;
  dob: string;
  gender: "male" | "female" | "other" | "prefer_not_to_say";
  blood_group: string | null;
  home_branch_id: string | null;
  allergies: string | null;
  intake_notes: string | null;
}

interface BranchOption {
  id: string;
  name: string;
  code: string;
}

interface ConsentRow {
  id: string;
  clinical_care: boolean;
  whatsapp_comms: boolean;
  captured_via: string;
  notes: string | null;
  recorded_at: string;
}

interface PackageRow {
  id: string;
  total_sessions: number;
  used_sessions: number;
  expires_at: string | null;
  status: string;
  catalog_items?: { name?: string } | null;
  branches?: { name?: string } | null;
}

interface ApptRow {
  id: string;
  starts_at: string;
  status: string;
  source: string;
  branches?: { name?: string } | null;
  staff_profiles?: { full_name?: string } | null;
}

interface FileRow {
  id: string;
  file_name: string;
  storage_path: string;
  category: string;
  created_at: string;
}

function calcAge(dob: string): number {
  const birth = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

export default function PatientsPage() {
  const [patients, setPatients] = useState<PatientDbRow[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [tab, setTab] = useState<"overview" | "visits" | "packages" | "reports" | "consent">("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [consents, setConsents] = useState<ConsentRow[]>([]);
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [appointments, setAppointments] = useState<ApptRow[]>([]);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<
    Array<{
      id: string;
      title: string;
      total_sessions: number;
      status: string;
      treatment_plan_sessions?: Array<{ id: string; completed_at: string | null }>;
    }>
  >([]);
  const [planTemplates, setPlanTemplates] = useState<
    Array<{ id: string; title: string; total_sessions: number }>
  >([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");

  const [showRegister, setShowRegister] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    dob: "1994-06-15",
    gender: "male" as PatientDbRow["gender"],
    home_branch_id: "",
    allergies: "",
    intake_notes: "",
    clinical_care_consent: true,
    whatsapp_comms_consent: false,
  });
  const [formError, setFormError] = useState<string | null>(null);

  const loadPatients = useCallback(async (q?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getPatientsBootstrapAction(q);
      const list = res.patients as PatientDbRow[];
      setPatients(list);
      setBranches(res.branches as BranchOption[]);
      if (res.branches.length > 0) {
        setForm((f) => ({ ...f, home_branch_id: f.home_branch_id || (res.branches[0] as BranchOption).id }));
      }
      setSelectedId((prev) => prev || list[0]?.id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load patients.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void loadPatients(searchQuery), 200);
    return () => clearTimeout(timer);
  }, [searchQuery, loadPatients]);

  const loadDetails = useCallback(async (patientId: string) => {
    if (!patientId) return;
    try {
      const details = await getPatientDetailsAction(patientId);
      setConsents(details.consents as ConsentRow[]);
      setPackages(details.packages as PackageRow[]);
      setAppointments(details.appointments as ApptRow[]);
      setFiles(details.files as FileRow[]);
      setTreatmentPlans((details.treatmentPlans ?? []) as typeof treatmentPlans);
      setPlanTemplates((details.planTemplates ?? []) as typeof planTemplates);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (selectedId) void loadDetails(selectedId);
  }, [selectedId, loadDetails]);

  const activePatient = patients.find((p) => p.id === selectedId) ?? patients[0];
  const latestConsent = consents[0];

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = await registerPatientAction(form);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setShowRegister(false);
    setForm({
      ...form,
      full_name: "",
      phone: "",
      email: "",
      allergies: "",
      intake_notes: "",
    });
    await loadPatients(searchQuery);
    setSelectedId((res.patient as PatientDbRow).id);
  };

  const handleConsentToggle = async (field: "clinical_care" | "whatsapp_comms", value: boolean) => {
    if (!activePatient) return;
    const nextClinical = field === "clinical_care" ? value : Boolean(latestConsent?.clinical_care);
    const nextWa = field === "whatsapp_comms" ? value : Boolean(latestConsent?.whatsapp_comms);
    const res = await recordPatientConsentAction(
      activePatient.id,
      nextClinical,
      nextWa,
      `${field === "clinical_care" ? "Clinical Care" : "WhatsApp Comms"} set to ${value ? "Granted" : "Revoked"}.`
    );
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await loadDetails(activePatient.id);
  };

  const openPrivateFile = async (storagePath: string) => {
    const res = await getPatientFileSignedUrlAction(storagePath);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    window.open(res.url, "_blank", "noopener,noreferrer");
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activePatient) return;
    const fd = new FormData();
    fd.append("patientId", activePatient.id);
    fd.append("category", "Report");
    fd.append("file", file);
    const res = await uploadPatientFileAction(fd);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await loadDetails(activePatient.id);
  };

  return (
    <AppShell activeBranchLabel="All Branches (Global CRM)">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[32px] font-normal leading-none tracking-tight text-charcoal-ink">
              Patients
            </h1>
            <p className="mt-1.5 text-[13px] text-slate-gray">
              View and manage patient profiles across all Aarogita branches.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowRegister(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-botanical-teal px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover"
          >
            <Plus className="h-4 w-4" />
            Register Patient
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-error/20 bg-error-container px-4 py-2.5 text-[13px] font-medium text-error-ink">
            {error}
          </div>
        )}

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-gray" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by phone, name, or patient ID..."
            className="w-full rounded-lg border border-hairline-border bg-white py-2 pl-9 pr-3 text-[13px] focus:border-botanical-teal focus:outline-none"
          />
        </div>

        {loading && patients.length === 0 ? (
          <TableSkeleton rows={4} cols={4} />
        ) : !activePatient ? (
          <EmptyState
            title="No patients yet"
            description="Register your first patient to start booking visits and tracking care records."
            action={
              <button
                type="button"
                onClick={() => setShowRegister(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-botanical-teal px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover"
              >
                <Plus className="h-4 w-4" />
                Register First Patient
              </button>
            }
          />
        ) : (
          <div className="space-y-5">
            {patients.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {patients.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`rounded-full border px-3 py-1 text-[12px] font-medium ${
                      p.id === activePatient.id
                        ? "border-botanical-teal bg-soft-sage text-botanical-teal"
                        : "border-hairline-border bg-white text-slate-gray"
                    }`}
                  >
                    {p.full_name}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-hairline-border bg-white p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-xl font-semibold text-charcoal-ink">
                    {activePatient.full_name}
                  </h2>
                  <span className="font-mono text-[12px] text-muted-gray">
                    {activePatient.patient_code}
                  </span>
                  {activePatient.allergies && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-error-container px-2.5 py-0.5 text-[11px] font-semibold text-error-ink">
                      <AlertTriangle className="h-3 w-3" />
                      Allergy: {activePatient.allergies}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[13px] text-slate-gray">
                  {calcAge(activePatient.dob)} yrs · {activePatient.gender} ·{" "}
                  <span className="font-mono">{activePatient.phone}</span>
                  {activePatient.email ? ` · ${activePatient.email}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Link
                  href="/appointments"
                  className="rounded-lg bg-botanical-teal px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover"
                >
                  Book Visit
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 border-b border-hairline-border">
              {[
                { id: "overview" as const, label: "Overview" },
                { id: "visits" as const, label: `Visit History (${appointments.length})` },
                { id: "packages" as const, label: `Active Packages (${packages.length})` },
                { id: "reports" as const, label: `Uploaded Files (${files.length})` },
                { id: "consent" as const, label: "DPDP Consent Ledger" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`-mb-px border-b-2 pb-3 text-[13px] font-semibold ${
                    tab === t.id
                      ? "border-botanical-teal text-botanical-teal"
                      : "border-transparent text-slate-gray"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === "overview" && (
              <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-hairline-border bg-white p-5">
                  <h3 className="font-display text-[15px] font-semibold text-charcoal-ink">
                    Patient Summary
                  </h3>
                  <dl className="mt-3 space-y-2 text-[13px]">
                    <div className="flex justify-between">
                      <dt className="text-muted-gray">Date of Birth</dt>
                      <dd className="font-mono">{formatDateIN(activePatient.dob)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-gray">Home Branch</dt>
                      <dd>
                        {branches.find((b) => b.id === activePatient.home_branch_id)?.name ?? "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-gray">Allergies</dt>
                      <dd>{activePatient.allergies || "None reported"}</dd>
                    </div>
                  </dl>
                  {activePatient.intake_notes && (
                    <p className="mt-4 rounded-lg bg-warm-alabaster p-3 text-[12px] text-slate-gray">
                      {activePatient.intake_notes}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-hairline-border bg-white p-5">
                  <h3 className="font-display text-[15px] font-semibold text-charcoal-ink">
                    Active Package Credits
                  </h3>
                  <div className="mt-3 space-y-2.5">
                    {packages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-warm-alabaster p-3 text-[13px]"
                      >
                        <div>
                          <div className="font-semibold text-charcoal-ink">
                            {pkg.catalog_items?.name ?? "Package"}
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted-gray">
                            {remainingSessions(pkg.total_sessions, pkg.used_sessions)} of{" "}
                            {pkg.total_sessions} remaining · {pkg.status}
                          </div>
                        </div>
                        <ProgressRing
                          total={pkg.total_sessions}
                          used={pkg.used_sessions}
                          size={48}
                          strokeWidth={4.5}
                        />
                      </div>
                    ))}
                    {packages.length === 0 && (
                      <p className="text-[13px] text-muted-gray">No packages purchased yet.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Assign Standardized Treatment Plan */}
              <div className="surface-card rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-[15px] font-semibold text-charcoal-ink">
                      Assigned Treatment Plans
                    </h3>
                    <p className="text-[12px] text-muted-gray">
                      Sessions auto-complete as consultations are finalized.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedTemplateId}
                      onChange={(e) => setSelectedTemplateId(e.target.value)}
                      className="rounded-xl border border-hairline-border bg-white px-3 py-1.5 text-[12.5px]"
                    >
                      <option value="">Select standardized plan...</option>
                      {planTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.title} ({tpl.total_sessions} sessions)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedTemplateId}
                      onClick={async () => {
                        if (!selectedTemplateId) return;
                        const res = await assignPlanTemplateToPatientAction(
                          activePatient.id,
                          selectedTemplateId
                        );
                        if (!res.ok) {
                          setError(res.error);
                          return;
                        }
                        setSelectedTemplateId("");
                        await loadDetails(activePatient.id);
                      }}
                      className="btn-primary-luxury rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold disabled:opacity-50"
                    >
                      Assign Plan
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {treatmentPlans.map((tp) => {
                    const completed = (tp.treatment_plan_sessions ?? []).filter((s) => s.completed_at).length;
                    return (
                      <div key={tp.id} className="flex items-center justify-between rounded-xl bg-warm-alabaster p-3.5 text-[13px]">
                        <div>
                          <div className="font-semibold text-charcoal-ink">{tp.title}</div>
                          <div className="text-[11.5px] capitalize text-muted-gray">
                            {completed} of {tp.total_sessions} sessions done · {tp.status}
                          </div>
                        </div>
                        <ProgressRing
                          total={tp.total_sessions}
                          used={completed}
                          size={44}
                          strokeWidth={4}
                        />
                      </div>
                    );
                  })}
                  {treatmentPlans.length === 0 && (
                    <p className="text-[13px] text-muted-gray">
                      No treatment plan assigned yet.
                    </p>
                  )}
                </div>
              </div>
              </div>
            )}

            {tab === "visits" && (
              <div className="overflow-x-auto rounded-xl border border-hairline-border bg-white">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-hairline-border bg-warm-alabaster/70 text-[12px] font-semibold text-slate-gray">
                      <th className="px-4 py-3">Date / Time</th>
                      <th className="px-4 py-3">Branch</th>
                      <th className="px-4 py-3">Practitioner</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-border">
                    {appointments.map((apt) => (
                      <tr key={apt.id}>
                        <td className="px-4 py-3 font-mono text-[12px]">
                          {formatDateTimeIN(apt.starts_at)}
                        </td>
                        <td className="px-4 py-3">{apt.branches?.name ?? "—"}</td>
                        <td className="px-4 py-3">{apt.staff_profiles?.full_name ?? "—"}</td>
                        <td className="px-4 py-3 capitalize">{apt.status.replace("_", " ")}</td>
                      </tr>
                    ))}
                    {appointments.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-muted-gray">
                          No visits recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "packages" && (
              <div className="grid gap-4 md:grid-cols-2">
                {packages.map((pkg) => (
                  <div key={pkg.id} className="rounded-xl border border-hairline-border bg-white p-5">
                    <div className="font-semibold text-charcoal-ink">
                      {pkg.catalog_items?.name ?? "Package"}
                    </div>
                    <div className="mt-1 text-[12px] text-muted-gray">
                      {remainingSessions(pkg.total_sessions, pkg.used_sessions)} of{" "}
                      {pkg.total_sessions} remaining · Status: {pkg.status}
                    </div>
                  </div>
                ))}
                {packages.length === 0 && (
                  <p className="text-[13px] text-muted-gray">No packages assigned yet.</p>
                )}
              </div>
            )}

            {tab === "reports" && (
              <div className="surface-card rounded-2xl p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-[15px] font-semibold text-charcoal-ink">
                    Uploaded Files
                  </h3>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-botanical-teal px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-botanical-teal-hover">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Report
                    <input type="file" onChange={handleUploadFile} className="hidden" />
                  </label>
                </div>
                {files.map((f) => (
                  <div key={f.id} className="flex items-center justify-between border-b border-hairline-border py-2.5 last:border-0">
                    <div className="flex items-center gap-2 text-[13px]">
                      <FileText className="h-4 w-4 text-botanical-teal" />
                      <span>{f.file_name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openPrivateFile(f.storage_path)}
                      className="rounded border border-hairline-border px-2.5 py-1 text-[12px] font-medium"
                    >
                      Open Signed URL
                    </button>
                  </div>
                ))}
                {files.length === 0 && (
                  <p className="text-[13px] text-muted-gray">No uploaded files yet.</p>
                )}
              </div>
            )}

            {tab === "consent" && (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="space-y-3 rounded-xl border border-hairline-border bg-white p-5 lg:col-span-5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-botanical-teal" />
                    <h3 className="font-display text-base font-semibold text-charcoal-ink">
                      Live DPDP Consents
                    </h3>
                  </div>
                  <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-hairline-border p-4 text-[13px]">
                    <span>
                      <strong>Clinical Care & Records</strong>
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(latestConsent?.clinical_care)}
                      onChange={(e) => void handleConsentToggle("clinical_care", e.target.checked)}
                    />
                  </label>
                  <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-hairline-border p-4 text-[13px]">
                    <span>
                      <strong>WhatsApp & Marketing Comms</strong>
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(latestConsent?.whatsapp_comms)}
                      onChange={(e) => void handleConsentToggle("whatsapp_comms", e.target.checked)}
                    />
                  </label>
                </div>

                <div className="rounded-xl border border-hairline-border bg-white p-5 lg:col-span-7">
                  <h3 className="font-display text-base font-semibold text-charcoal-ink">
                    Append-Only Consent History
                  </h3>
                  <div className="mt-3 space-y-2">
                    {consents.map((c) => (
                      <div key={c.id} className="rounded-lg bg-warm-alabaster p-3 text-[12px]">
                        <div className="flex justify-between font-mono text-[11px] text-muted-gray">
                          <span>{c.captured_via}</span>
                          <span>{formatDateTimeIN(c.recorded_at)}</span>
                        </div>
                        <p className="mt-1 text-slate-gray">{c.notes}</p>
                        <div className="mt-1 flex gap-2 font-semibold">
                          <span>Clinical Care: {c.clinical_care ? "Granted" : "Not Granted"}</span>
                          <span>WhatsApp: {c.whatsapp_comms ? "Granted" : "Not Granted"}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <SlideOver
        open={showRegister}
        title="Register Patient (18+)"
        subtitle="Creates a global patient profile with unbundled DPDP consents."
        onClose={() => setShowRegister(false)}
      >
            {formError && (
              <div className="mb-3 rounded-xl bg-error-container px-3 py-2 text-[12px] text-error-ink">
                {formError}
              </div>
            )}
            <form onSubmit={handleRegister} className="space-y-3 text-[13px]">
              <div className="grid gap-3 sm:grid-cols-2">
                <input required placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                <input required placeholder="+9198XXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2 font-mono" />
                <input required type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as PatientDbRow["gender"] })} className="rounded-lg border border-hairline-border bg-white px-3 py-2">
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
                <input type="email" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                <select value={form.home_branch_id} onChange={(e) => setForm({ ...form, home_branch_id: e.target.value })} className="rounded-lg border border-hairline-border bg-white px-3 py-2">
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <input placeholder="Known Allergies (optional)" value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} className="w-full rounded-lg border border-hairline-border px-3 py-2" />
              <div className="space-y-1.5 rounded-lg bg-warm-alabaster p-3 text-[12px]">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.clinical_care_consent} onChange={(e) => setForm({ ...form, clinical_care_consent: e.target.checked })} />
                  Clinical Care Consent
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.whatsapp_comms_consent} onChange={(e) => setForm({ ...form, whatsapp_comms_consent: e.target.checked })} />
                  WhatsApp & Marketing Consent (Optional)
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRegister(false)} className="rounded-lg border border-hairline-border px-4 py-2">
                  Cancel
                </button>
                <button type="submit" className="btn-primary-luxury rounded-xl px-4 py-2 font-semibold">
                  Save Patient
                </button>
              </div>
            </form>
      </SlideOver>
    </AppShell>
  );
}
