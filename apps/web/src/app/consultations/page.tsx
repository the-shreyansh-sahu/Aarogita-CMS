"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  FileCheck2,
  Lock,
  Maximize2,
  Minimize2,
  Save,
  Upload,
} from "lucide-react";
import { BRAND_CONFIG, formatDateIN, formatDateTimeIN, remainingSessions } from "@aarogita/shared";
import { sanitizeRichHtml } from "@/lib/sanitize-html";
import { AppShell } from "@/components/AppShell";
import {
  TreatmentEditor,
  type DocTemplateOption,
} from "@/components/TreatmentEditor";
import {
  getConsultationBootstrapAction,
  getPatientClinicalHistoryAction,
  removeStaffSignatureAction,
  saveConsultationDraftAction,
  uploadStaffSignatureAction,
} from "@/app/actions/clinical";

interface PatientLite {
  id: string;
  patient_code: string;
  full_name: string;
  phone: string;
  dob: string;
  gender: string;
  allergies: string | null;
}

interface BranchLite {
  id: string;
  name: string;
  code: string;
}

interface HistoryConsult {
  id: string;
  chief_complaint: string | null;
  diagnosis: string | null;
  created_at: string;
  branches?: { name?: string } | null;
  staff_profiles?: { full_name?: string } | null;
}

interface HistoryDoc {
  id: string;
  title: string;
  is_locked: boolean;
  finalized_at: string | null;
  version: number;
  created_at: string;
}

interface HistoryPackage {
  id: string;
  total_sessions: number;
  used_sessions: number;
  catalog_items?: { name?: string } | null;
}

const DEFAULT_HTML = "<ul><li></li></ul>";

export default function ConsultationsPage() {
  const [patients, setPatients] = useState<PatientLite[]>([]);
  const [branches, setBranches] = useState<BranchLite[]>([]);
  const [templates, setTemplates] = useState<DocTemplateOption[]>([]);
  const [staffName, setStaffName] = useState("Practitioner");
  const [staffTitle, setStaffTitle] = useState<string | null>(null);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);

  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [historyConsults, setHistoryConsults] = useState<HistoryConsult[]>([]);
  const [historyDocs, setHistoryDocs] = useState<HistoryDoc[]>([]);
  const [historyPackages, setHistoryPackages] = useState<HistoryPackage[]>([]);
  const [pendingPlanSessions, setPendingPlanSessions] = useState<
    Array<{ sessionId: string; label: string }>
  >([]);
  const [selectedPlanSessionId, setSelectedPlanSessionId] = useState("");

  const [consultationId, setConsultationId] = useState<string | undefined>();
  const [documentId, setDocumentId] = useState<string | undefined>();
  const [isLocked, setIsLocked] = useState(false);

  const [vitals, setVitals] = useState({ bp: "", pulse: "", weight_kg: "", spo2: "" });
  const [chiefComplaint, setChiefComplaint] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [privateNotes, setPrivateNotes] = useState("");
  const [docTitle, setDocTitle] = useState("Treatment Suggested");
  const [contentJson, setContentJson] = useState<Record<string, unknown>>({});
  const [contentHtml, setContentHtml] = useState(DEFAULT_HTML);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getConsultationBootstrapAction();
      const patList = data.patients as PatientLite[];
      const brList = data.branches as BranchLite[];
      setPatients(patList);
      setBranches(brList);
      setTemplates(data.templates as DocTemplateOption[]);
      if (data.currentStaff) {
        setStaffName(data.currentStaff.full_name);
        setStaffTitle(data.currentStaff.title);
        setSignatureUrl(data.currentStaff.signedSignatureUrl);
      }
      setSelectedPatientId((prev) => prev || patList[0]?.id || "");
      setSelectedBranchId((prev) => prev || brList[0]?.id || "");
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load consultation workspace.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const loadHistory = useCallback(async (patientId: string) => {
    if (!patientId) return;
    const h = await getPatientClinicalHistoryAction(patientId);
    setHistoryConsults(h.consultations as HistoryConsult[]);
    setHistoryDocs(h.documents as HistoryDoc[]);
    setHistoryPackages(h.packages as HistoryPackage[]);

    const nextPending: Array<{ sessionId: string; label: string }> = [];
    for (const plan of (h.plans ?? []) as Array<{
      id: string;
      title: string;
      status: string;
      treatment_plan_sessions?: Array<{
        id: string;
        session_number: number;
        milestone_title: string | null;
        completed_at: string | null;
      }>;
    }>) {
      if (plan.status !== "active") continue;
      const pending = (plan.treatment_plan_sessions ?? [])
        .filter((s) => !s.completed_at)
        .sort((a, b) => a.session_number - b.session_number)[0];
      if (pending) {
        nextPending.push({
          sessionId: pending.id,
          label: `${plan.title} — ${pending.milestone_title ?? `Session ${pending.session_number}`}`,
        });
      }
    }
    setPendingPlanSessions(nextPending);
    setSelectedPlanSessionId(nextPending[0]?.sessionId ?? "");
  }, []);

  useEffect(() => {
    if (selectedPatientId) {
      void loadHistory(selectedPatientId);
    }
  }, [selectedPatientId, loadHistory]);

  const activePatient = patients.find((p) => p.id === selectedPatientId);

  const handleSave = async (finalize: boolean) => {
    if (!selectedPatientId || !selectedBranchId) {
      setMessage({ type: "err", text: "Select a patient and branch first." });
      return;
    }
    setSaving(true);
    setMessage(null);
    const res = await saveConsultationDraftAction({
      consultationId,
      documentId,
      branchId: selectedBranchId,
      patientId: selectedPatientId,
      chiefComplaint,
      vitals,
      diagnosis,
      privateInternalNotes: privateNotes,
      docTitle,
      contentJson,
      contentHtml,
      finalize,
      completePlanSessionId: finalize ? selectedPlanSessionId || undefined : undefined,
    });
    setSaving(false);

    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }

    setConsultationId(res.consultationId);
    setDocumentId(res.documentId);
    setIsLocked(res.isLocked);
    setMessage({
      type: "ok",
      text: res.isLocked
        ? res.completedSessionNumber
          ? `Document finalized & Session ${res.completedSessionNumber} automatically marked completed.`
          : "Document finalized. Click View PDF to print or download."
        : "Consultation draft saved.",
    });
    await loadHistory(selectedPatientId);
  };

  const handleSignatureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await uploadStaffSignatureAction(fd);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setSignatureUrl(res.signatureUrl);
    setMessage({ type: "ok", text: "Signature uploaded." });
  };

  const handleRemoveSignature = async () => {
    const res = await removeStaffSignatureAction();
    if (!res.ok) {
      setMessage({ type: "err", text: res.error });
      return;
    }
    setSignatureUrl(null);
    setMessage({ type: "ok", text: "Signature removed." });
  };

  const startNewDraft = () => {
    setConsultationId(undefined);
    setDocumentId(undefined);
    setIsLocked(false);
    setVitals({ bp: "", pulse: "", weight_kg: "", spo2: "" });
    setChiefComplaint("");
    setDiagnosis("");
    setPrivateNotes("");
    setContentHtml(DEFAULT_HTML);
    setMessage(null);
  };

  return (
    <AppShell hideSidebar={focusMode}>
      <div className="mx-auto max-w-full space-y-4">
        {/* Header Bar */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-[32px] font-normal leading-none tracking-tight text-charcoal-ink">
              Consultation Workspace
            </h1>
            <p className="mt-1 text-[13px] text-slate-gray">
              Chart patient visits and prepare signed Treatment Suggested documents.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-medium transition-colors ${
                showPreview
                  ? "border-botanical-teal bg-soft-sage text-botanical-teal"
                  : "border-hairline-border bg-white text-charcoal-ink hover:bg-warm-alabaster"
              }`}
            >
              <Eye className="h-4 w-4" />
              {showPreview ? "Hide A4 Preview" : "Live A4 Preview"}
            </button>
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-hairline-border bg-white px-3 py-2 text-[12.5px] font-medium text-charcoal-ink hover:bg-warm-alabaster"
            >
              {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              {focusMode ? "Show Sidebar" : "Focus Mode"}
            </button>
            {documentId && (
              <a
                href={`/api/pdf/treatment/${documentId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-hairline-border bg-white px-3 py-2 text-[12.5px] font-medium text-charcoal-ink hover:bg-warm-alabaster"
              >
                <ExternalLink className="h-4 w-4" />
                View PDF
              </a>
            )}
            <button
              type="button"
              onClick={startNewDraft}
              className="rounded-xl border border-hairline-border bg-white px-3 py-2 text-[12.5px] font-medium text-charcoal-ink hover:bg-warm-alabaster"
            >
              New
            </button>
            <button
              type="button"
              disabled={saving || isLocked || !selectedPatientId}
              onClick={() => void handleSave(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-hairline-border bg-white px-3 py-2 text-[12.5px] font-semibold text-charcoal-ink hover:bg-warm-alabaster disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving || isLocked || !selectedPatientId}
              onClick={() => void handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-botanical-teal px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-botanical-teal-hover disabled:opacity-50"
            >
              <FileCheck2 className="h-4 w-4" />
              {isLocked ? "Finalized" : "Finalize & PDF"}
            </button>
          </div>
        </div>

        {message && (
          <div
            className={`rounded-xl px-4 py-2.5 text-[13px] font-medium ${
              message.type === "ok"
                ? "bg-success-container text-success-ink"
                : "bg-error-container text-error-ink"
            }`}
          >
            {message.text}
          </div>
        )}

        {loading ? (
          <div className="surface-card rounded-2xl p-8 text-center text-[13px] text-muted-gray">
            Loading consultation workspace...
          </div>
        ) : (
          <>
            {/* Compact Full-Width Patient Context Strip (zero wasted vertical sidebar column!) */}
            <div className="surface-card flex flex-wrap items-center gap-4 rounded-2xl px-4 py-3">
              <div className="min-w-[220px] flex-1">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted-gray">
                  Patient
                </label>
                <select
                  value={selectedPatientId}
                  onChange={(e) => {
                    setSelectedPatientId(e.target.value);
                    startNewDraft();
                  }}
                  className="w-full rounded-lg border border-hairline-border bg-warm-alabaster/50 px-3 py-1.5 text-[13px] font-medium focus:border-botanical-teal focus:bg-white focus:outline-none"
                >
                  {patients.length === 0 && <option value="">No patients registered</option>}
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.patient_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-[200px] flex-1">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted-gray">
                  Branch
                </label>
                <select
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="w-full rounded-lg border border-hairline-border bg-warm-alabaster/50 px-3 py-1.5 text-[13px] focus:border-botanical-teal focus:bg-white focus:outline-none"
                >
                  {branches.length === 0 && <option value="">Add a branch in Admin</option>}
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              {activePatient?.allergies && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-error-container px-3 py-1.5 text-[12px] font-semibold text-error-ink">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Allergy: {activePatient.allergies}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-slate-gray">
                {pendingPlanSessions.length > 0 && (
                  <select
                    value={selectedPlanSessionId}
                    onChange={(e) => setSelectedPlanSessionId(e.target.value)}
                    title="Auto-complete session on Finalize"
                    className="rounded-full border border-botanical-teal/30 bg-soft-sage px-3 py-1 text-[11.5px] font-semibold text-botanical-teal"
                  >
                    <option value="">Don&apos;t mark session done</option>
                    {pendingPlanSessions.map((ps) => (
                      <option key={ps.sessionId} value={ps.sessionId}>
                        Auto-complete: {ps.label}
                      </option>
                    ))}
                  </select>
                )}
                <span className="rounded-full bg-warm-alabaster px-3 py-1">
                  {historyConsults.length} past visits
                </span>
                <span className="rounded-full bg-warm-alabaster px-3 py-1">
                  {historyDocs.length} documents
                </span>
                {historyPackages.length > 0 && (
                  <span className="rounded-full bg-soft-sage px-3 py-1 font-semibold text-botanical-teal">
                    {remainingSessions(
                      historyPackages[0]!.total_sessions,
                      historyPackages[0]!.used_sessions
                    )}{" "}
                    credits left
                  </span>
                )}
              </div>
            </div>

            {/* Balanced 2-Column Workspace: Charting + Editor (Left) | Live A4 Sheet (Right) */}
            <div className={`grid items-start gap-5 ${showPreview ? "xl:grid-cols-12" : "grid-cols-1"}`}>
              {/* Left Workspace */}
              <div className={`space-y-4 ${showPreview ? "xl:col-span-7" : ""}`}>
                <div className="surface-card rounded-2xl p-5">
                  {isLocked && (
                    <div className="mb-4 flex items-center gap-2 rounded-lg bg-soft-sage px-3 py-2 text-[12px] font-semibold text-botanical-teal">
                      <Lock className="h-4 w-4" />
                      Document finalized. Click New to start another record.
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold text-charcoal-ink">
                        Chief Complaint
                      </label>
                      <input
                        disabled={isLocked}
                        value={chiefComplaint}
                        onChange={(e) => setChiefComplaint(e.target.value)}
                        placeholder="Primary concern for this visit..."
                        className="w-full rounded-lg border border-hairline-border px-3 py-2 text-[13px] disabled:bg-warm-alabaster"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold text-charcoal-ink">
                        Clinical Diagnosis
                      </label>
                      <input
                        disabled={isLocked}
                        value={diagnosis}
                        onChange={(e) => setDiagnosis(e.target.value)}
                        placeholder="Assessment / working diagnosis..."
                        className="w-full rounded-lg border border-hairline-border px-3 py-2 text-[13px] disabled:bg-warm-alabaster"
                      />
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-yellow-200 bg-note-surface p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold text-on-note-surface">
                      <Lock className="h-3.5 w-3.5" />
                      Private Internal Notes (Hidden from Patient & PDFs)
                    </div>
                    <textarea
                      disabled={isLocked}
                      rows={2}
                      value={privateNotes}
                      onChange={(e) => setPrivateNotes(e.target.value)}
                      placeholder="Internal notes visible only to clinic staff..."
                      className="w-full resize-none rounded-lg border border-yellow-300/70 bg-white/80 px-3 py-1.5 text-[13px] text-charcoal-ink focus:outline-none disabled:opacity-70"
                    />
                  </div>
                </div>

                {/* Treatment Suggested Editor */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <input
                      disabled={isLocked}
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      className="rounded-md border border-transparent bg-transparent font-display text-[15px] font-semibold text-charcoal-ink hover:border-hairline-border focus:border-botanical-teal focus:bg-white focus:px-2 focus:outline-none"
                    />
                    <span className="text-[11px] text-muted-gray">
                      Appears on patient PDF
                    </span>
                  </div>
                  <TreatmentEditor
                    templates={templates}
                    initialHtml={contentHtml}
                    disabled={isLocked}
                    onChange={({ json, html }) => {
                      setContentJson(json);
                      setContentHtml(html);
                    }}
                  />
                </div>

                {/* Signature Upload Bar */}
                <div className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
                  <div>
                    <div className="text-[13.5px] font-semibold text-charcoal-ink">{staffName}</div>
                    {staffTitle && (
                      <div className="text-[11.5px] text-muted-gray">{staffTitle}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {signatureUrl ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={signatureUrl}
                          alt="Practitioner signature"
                          className="h-11 max-w-[150px] rounded border border-hairline-border bg-white object-contain p-1"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRemoveSignature()}
                          className="rounded-xl border border-hairline-border bg-white px-2.5 py-1.5 text-[12px] font-medium text-error hover:bg-error-container"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <span className="text-[12px] text-muted-gray">No signature uploaded</span>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-hairline-border bg-warm-alabaster px-3 py-1.5 text-[12px] font-medium text-charcoal-ink hover:bg-soft-sage">
                      <Upload className="h-3.5 w-3.5" />
                      Upload JPG/PNG
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={handleSignatureUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Compact History Strip (only when there are past items) */}
                {(historyDocs.length > 0 || historyConsults.length > 0) && (
                  <div className="surface-card rounded-2xl p-4">
                    <div className="mb-2.5 text-[12px] font-semibold text-charcoal-ink">
                      Recent Records for {activePatient?.full_name}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {historyDocs.slice(0, 4).map((d) => (
                        <a
                          key={d.id}
                          href={`/api/pdf/treatment/${d.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between rounded-lg border border-hairline-border px-3 py-2 text-[12px] hover:bg-soft-sage/40"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{d.title} v{d.version}</div>
                            <div className="font-mono text-[10px] text-muted-gray">
                              {formatDateTimeIN(d.created_at)}
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-soft-sage px-1.5 py-0.5 text-[10px] font-semibold text-botanical-teal">
                            {d.is_locked ? "PDF" : "Draft"}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Spacious Sticky Physical A4 Preview */}
              {showPreview && (
                <div className="rounded-2xl bg-[#E4E7E1] p-5 xl:sticky xl:top-20 xl:col-span-5">
                  <div className="relative mx-auto flex aspect-[210/297] w-full flex-col overflow-hidden rounded-lg bg-white p-9 shadow-[0_24px_55px_-22px_rgba(7,40,49,0.28)]">
                    {/* Whisper-light brand watermark */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/logo-square.png"
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-10 -right-10 h-56 w-56 object-contain opacity-[0.04]"
                    />
                    <div className="relative z-10 flex items-start justify-between border-b border-warm-brass pb-4">
                      <div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/images/logo-horizontal.png"
                          alt={BRAND_CONFIG.name}
                          className="h-9 w-auto object-contain object-left"
                        />
                      </div>
                      <div className="text-right text-[10.5px] text-slate-gray">
                        <div className="font-semibold text-charcoal-ink">
                          {branches.find((b) => b.id === selectedBranchId)?.name ?? "Clinic Branch"}
                        </div>
                        <div>Date: {formatDateIN(new Date())}</div>
                      </div>
                    </div>

                    <div className="mt-4 rounded-lg bg-soft-sage/60 px-3.5 py-2.5 text-[12px]">
                      <span className="font-semibold text-charcoal-ink">
                        {activePatient?.full_name ?? "Patient"}
                      </span>
                      {activePatient && (
                        <span className="ml-2 font-mono text-[10.5px] text-muted-gray">
                          ({activePatient.patient_code})
                        </span>
                      )}
                    </div>

                    {(chiefComplaint || diagnosis) && (
                      <div className="mt-3.5 space-y-1.5 rounded-lg border border-hairline-border p-3 text-[12px]">
                        {chiefComplaint && (
                          <div>
                            <span className="font-semibold text-botanical-teal">Chief Complaint: </span>
                            {chiefComplaint}
                          </div>
                        )}
                        {diagnosis && (
                          <div>
                            <span className="font-semibold text-botanical-teal">Assessment: </span>
                            {diagnosis}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-6 border-b border-hairline-border pb-1.5 font-serif text-xl text-botanical-teal">
                      {docTitle || "Treatment Suggested"}
                    </div>
                    <div
                      className="mt-3 text-[13px] leading-relaxed text-charcoal-ink [&_h1]:font-display [&_h1]:text-base [&_h1]:font-bold [&_h2]:font-semibold [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-hairline-border [&_th]:bg-soft-sage [&_th]:p-1.5 [&_td]:border [&_td]:border-hairline-border [&_td]:p-1.5"
                      dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(contentHtml) }}
                    />

                    <div className="mt-auto flex items-end justify-between border-t border-hairline-border pt-4">
                      <span className="text-[10px] text-muted-gray">
                        {BRAND_CONFIG.supportEmail}
                      </span>
                      <div className="text-right">
                        {signatureUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={signatureUrl}
                            alt="Signature preview"
                            className="ml-auto mb-1 h-11 max-w-[140px] object-contain"
                          />
                        )}
                        <div className="text-[12px] font-semibold text-charcoal-ink">
                          {staffName}
                        </div>
                        {staffTitle && (
                          <div className="text-[10.5px] text-muted-gray">{staffTitle}</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
