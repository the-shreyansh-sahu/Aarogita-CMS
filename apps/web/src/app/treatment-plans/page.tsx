"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, CheckCircle2, Plus, X } from "lucide-react";
import { formatDateTimeIN, formatINR } from "@aarogita/shared";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import {
  createPlanTemplateAction,
  getTreatmentPlansBootstrapAction,
  linkPlanTemplatePricingAction,
  togglePlanTemplateActiveAction,
  updateTreatmentPlanSessionAction,
} from "@/app/actions/clinical";

interface PlanTemplateRow {
  id: string;
  title: string;
  diagnosis_summary: string | null;
  total_sessions: number;
  catalog_item_id: string | null;
  default_milestones: string[];
  is_active: boolean;
  catalog_items?: { id: string; name: string; total_price: number } | null;
}

interface CatalogLite {
  id: string;
  name: string;
  type: string;
  total_price: number;
}

interface PlanRow {
  id: string;
  patient_id: string;
  title: string;
  diagnosis_summary: string | null;
  total_sessions: number;
  status: string;
  created_at: string;
  patients?: { full_name?: string; patient_code?: string } | null;
}

interface SessionRow {
  id: string;
  treatment_plan_id: string;
  session_number: number;
  milestone_title: string | null;
  progress_notes: string | null;
  before_after_notes: string | null;
  completed_at: string | null;
}

export default function TreatmentPlansPage() {
  const [tab, setTab] = useState<"templates" | "assigned">("templates");
  const [templates, setTemplates] = useState<PlanTemplateRow[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogLite[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [showCreateTpl, setShowCreateTpl] = useState(false);
  const [tplForm, setTplForm] = useState({
    title: "",
    diagnosisSummary: "",
    totalSessions: 6,
    sacCode: "999319",
    basePrice: 0,
    gstAmount: 0,
    totalPrice: 0,
    validityDays: 90,
  });

  const [pricingTarget, setPricingTarget] = useState<PlanTemplateRow | null>(null);
  const [priceForm, setPriceForm] = useState({
    sacCode: "999319",
    basePrice: 0,
    gstAmount: 0,
    totalPrice: 0,
    validityDays: 90,
  });

  const [editingSession, setEditingSession] = useState<SessionRow | null>(null);
  const [sessionDraft, setSessionDraft] = useState({
    milestoneTitle: "",
    progressNotes: "",
    beforeAfterNotes: "",
    markCompleted: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getTreatmentPlansBootstrapAction();
      setTemplates(data.templates as PlanTemplateRow[]);
      setCatalogItems(data.catalogItems as CatalogLite[]);
      const planRows = data.plans as PlanRow[];
      setPlans(planRows);
      setSessions(data.sessions as SessionRow[]);
      setSelectedPlanId((prev) => prev || planRows[0]?.id || "");
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load treatment plans.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activePlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];
  const activeSessions = sessions.filter((s) => s.treatment_plan_id === activePlan?.id);

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createPlanTemplateAction({
      title: tplForm.title,
      diagnosisSummary: tplForm.diagnosisSummary,
      totalSessions: Number(tplForm.totalSessions),
      sacCode: tplForm.sacCode,
      basePrice: Number(tplForm.basePrice),
      gstAmount: Number(tplForm.gstAmount),
      totalPrice: Number(tplForm.totalPrice),
      validityDays: Number(tplForm.validityDays),
    });
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setShowCreateTpl(false);
    setTplForm({
      title: "",
      diagnosisSummary: "",
      totalSessions: 6,
      sacCode: "999319",
      basePrice: 0,
      gstAmount: 0,
      totalPrice: 0,
      validityDays: 90,
    });
    setFeedback({ type: "ok", text: "Prepaid plan added & synced with Billing catalog." });
    await loadData();
  };

  const handleLinkPricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pricingTarget) return;
    const res = await linkPlanTemplatePricingAction({
      templateId: pricingTarget.id,
      sacCode: priceForm.sacCode,
      basePrice: Number(priceForm.basePrice),
      gstAmount: Number(priceForm.gstAmount),
      totalPrice: Number(priceForm.totalPrice),
      validityDays: Number(priceForm.validityDays),
    });
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setPricingTarget(null);
    setFeedback({ type: "ok", text: "Pricing saved & linked to Billing catalog." });
    await loadData();
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession) return;
    const res = await updateTreatmentPlanSessionAction({
      sessionId: editingSession.id,
      ...sessionDraft,
    });
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setEditingSession(null);
    setFeedback({ type: "ok", text: "Session milestone updated." });
    await loadData();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[32px] font-normal leading-none tracking-tight text-charcoal-ink">
              Treatment Plans
            </h1>
            <p className="mt-1.5 text-[13px] text-slate-gray">
              Create standardized care protocols here, then assign them to patients from the
              Patients page.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-hairline-border bg-white p-1">
              <button
                type="button"
                onClick={() => setTab("templates")}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  tab === "templates"
                    ? "bg-soft-sage text-botanical-teal"
                    : "text-slate-gray hover:text-charcoal-ink"
                }`}
              >
                Standardized Plans ({templates.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("assigned")}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  tab === "assigned"
                    ? "bg-soft-sage text-botanical-teal"
                    : "text-slate-gray hover:text-charcoal-ink"
                }`}
              >
                Assigned to Patients ({plans.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateTpl(true)}
              className="btn-primary-luxury inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold"
            >
              <Plus className="h-4 w-4" />
              New Standardized Plan
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-[13px] font-medium ${
              feedback.type === "ok"
                ? "bg-success-container text-success-ink"
                : "bg-error-container text-error-ink"
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={4} cols={4} />
        ) : tab === "templates" ? (
          templates.length === 0 ? (
            <EmptyState
              title="No standardized plans yet"
              description="Define reusable 6, 10, or 12-session care protocols here and link them to your catalog for 1-click invoicing."
              action={
                <button
                  type="button"
                  onClick={() => setShowCreateTpl(true)}
                  className="btn-primary-luxury inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-[13px] font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Create First Plan
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="surface-card flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-full bg-soft-sage px-2.5 py-0.5 font-mono text-[11px] font-semibold text-botanical-teal">
                        {tpl.total_sessions} sessions
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await togglePlanTemplateActiveAction(tpl.id, !tpl.is_active);
                          await loadData();
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          tpl.is_active
                            ? "bg-success-container text-success-ink"
                            : "bg-surface-variant text-slate-gray"
                        }`}
                      >
                        {tpl.is_active ? "Active" : "Paused"}
                      </button>
                    </div>
                    <h2 className="mt-3 font-display text-[16px] font-semibold text-charcoal-ink">
                      {tpl.title}
                    </h2>
                    {tpl.diagnosis_summary && (
                      <p className="mt-1 text-[12.5px] leading-relaxed text-slate-gray">
                        {tpl.diagnosis_summary}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-hairline-border pt-3 text-[12px]">
                    {tpl.catalog_items ? (
                      <span className="font-mono font-semibold text-botanical-teal">
                        {formatINR(Number(tpl.catalog_items.total_price))} prepaid
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setPricingTarget(tpl);
                          setPriceForm({
                            sacCode: "999319",
                            basePrice: 0,
                            gstAmount: 0,
                            totalPrice: 0,
                            validityDays: 90,
                          });
                        }}
                        className="font-semibold text-warm-brass hover:underline"
                      >
                        + Set Price
                      </button>
                    )}
                    <Link
                      href="/patients"
                      className="font-semibold text-botanical-teal hover:underline"
                    >
                      Assign →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : plans.length === 0 ? (
          <EmptyState
            title="No plans assigned yet"
            description="Open any patient profile in Patients to assign one of your standardized plans."
            action={
              <Link
                href="/patients"
                className="btn-primary-luxury inline-flex items-center rounded-xl px-4 py-2.5 text-[13px] font-semibold"
              >
                Go to Patients
              </Link>
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {plans.map((plan) => {
                const pSessions = sessions.filter((s) => s.treatment_plan_id === plan.id);
                const done = pSessions.filter((s) => s.completed_at).length;
                const pct = Math.round((done / plan.total_sessions) * 100);
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                      activePlan?.id === plan.id
                        ? "border-botanical-teal bg-soft-sage/45"
                        : "border-hairline-border bg-white hover:bg-warm-alabaster"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[14px] font-semibold text-charcoal-ink">
                          {plan.patients?.full_name ?? "Patient"}
                        </div>
                        <div className="text-[12px] text-slate-gray">
                          {plan.title} · <span className="capitalize">{plan.status}</span>
                        </div>
                      </div>
                      <span className="font-mono text-[12px] font-semibold text-botanical-teal">
                        {done}/{plan.total_sessions}
                      </span>
                    </div>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-hairline-border">
                      <div
                        className="h-full rounded-full bg-botanical-teal"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {activePlan && (
              <div className="surface-card rounded-2xl p-5 lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline-border pb-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-charcoal-ink">
                      {activePlan.patients?.full_name} — {activePlan.title}
                    </h2>
                    {activePlan.diagnosis_summary && (
                      <p className="mt-0.5 text-[12px] text-slate-gray">
                        {activePlan.diagnosis_summary}
                      </p>
                    )}
                  </div>
                  <Link
                    href="/appointments"
                    className="btn-primary-luxury inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Schedule Next
                  </Link>
                </div>

                <div className="mt-4 space-y-2.5">
                  {activeSessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-hairline-border p-3"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            s.completed_at
                              ? "bg-success-container text-success-ink"
                              : "bg-surface-variant text-slate-gray"
                          }`}
                        >
                          {s.completed_at ? <CheckCircle2 className="h-3.5 w-3.5" /> : s.session_number}
                        </span>
                        <div>
                          <div className="text-[13px] font-semibold text-charcoal-ink">
                            {s.milestone_title ?? `Session ${s.session_number}`}
                          </div>
                          {s.progress_notes && (
                            <p className="mt-0.5 text-[12px] text-slate-gray">{s.progress_notes}</p>
                          )}
                          {s.before_after_notes && (
                            <p className="mt-0.5 text-[11px] text-botanical-teal">
                              Observation: {s.before_after_notes}
                            </p>
                          )}
                          {s.completed_at && (
                            <div className="mt-0.5 font-mono text-[10px] text-muted-gray">
                              Completed {formatDateTimeIN(s.completed_at)}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSession(s);
                          setSessionDraft({
                            milestoneTitle: s.milestone_title ?? `Session ${s.session_number}`,
                            progressNotes: s.progress_notes ?? "",
                            beforeAfterNotes: s.before_after_notes ?? "",
                            markCompleted: Boolean(s.completed_at),
                          });
                        }}
                        className="shrink-0 rounded-lg border border-hairline-border px-2.5 py-1 text-[11px] font-medium hover:bg-warm-alabaster"
                      >
                        Update
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Standardized Plan Template Modal */}
      {showCreateTpl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-botanical-deep/35 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-hairline-border bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-charcoal-ink">
                New Standardized Plan
              </h2>
              <button type="button" onClick={() => setShowCreateTpl(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTemplate} className="mt-4 space-y-3 text-[13px]">
              <input
                required
                placeholder="Plan title (e.g., 10-Session Metabolic Reset)"
                value={tplForm.title}
                onChange={(e) => setTplForm({ ...tplForm, title: e.target.value })}
                className="w-full rounded-xl border border-hairline-border px-3 py-2"
              />
              <textarea
                rows={2}
                placeholder="Standard protocol description..."
                value={tplForm.diagnosisSummary}
                onChange={(e) => setTplForm({ ...tplForm, diagnosisSummary: e.target.value })}
                className="w-full rounded-xl border border-hairline-border px-3 py-2"
              />
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                    Sessions
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    required
                    value={tplForm.totalSessions}
                    onChange={(e) => setTplForm({ ...tplForm, totalSessions: Number(e.target.value) })}
                    className="w-full rounded-xl border border-hairline-border px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                    Validity (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={tplForm.validityDays}
                    onChange={(e) => setTplForm({ ...tplForm, validityDays: Number(e.target.value) })}
                    className="w-full rounded-xl border border-hairline-border px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                    SAC Code
                  </label>
                  <input
                    required
                    value={tplForm.sacCode}
                    onChange={(e) => setTplForm({ ...tplForm, sacCode: e.target.value })}
                    className="w-full rounded-xl border border-hairline-border px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                    Base Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={tplForm.basePrice}
                    onChange={(e) => {
                      const base = Number(e.target.value);
                      setTplForm({ ...tplForm, basePrice: base, totalPrice: base + Number(tplForm.gstAmount) });
                    }}
                    className="w-full rounded-xl border border-hairline-border px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                    GST (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={tplForm.gstAmount}
                    onChange={(e) => {
                      const gst = Number(e.target.value);
                      setTplForm({ ...tplForm, gstAmount: gst, totalPrice: Number(tplForm.basePrice) + gst });
                    }}
                    className="w-full rounded-xl border border-hairline-border px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                    Total Prepaid (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={tplForm.totalPrice}
                    onChange={(e) => setTplForm({ ...tplForm, totalPrice: Number(e.target.value) })}
                    className="w-full rounded-xl border border-hairline-border bg-warm-alabaster px-2.5 py-2 font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateTpl(false)}
                  className="rounded-xl border border-hairline-border px-4 py-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-luxury rounded-xl px-4 py-2 font-semibold"
                >
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Set Pricing Modal for existing plan */}
      {pricingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-botanical-deep/35 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-hairline-border bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-charcoal-ink">
                Set Prepaid Price — {pricingTarget.title}
              </h2>
              <button type="button" onClick={() => setPricingTarget(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLinkPricing} className="mt-4 space-y-3 text-[13px]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">SAC Code</label>
                  <input
                    required
                    value={priceForm.sacCode}
                    onChange={(e) => setPriceForm({ ...priceForm, sacCode: e.target.value })}
                    className="w-full rounded-xl border border-hairline-border px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">Validity (days)</label>
                  <input
                    type="number"
                    min={1}
                    value={priceForm.validityDays}
                    onChange={(e) => setPriceForm({ ...priceForm, validityDays: Number(e.target.value) })}
                    className="w-full rounded-xl border border-hairline-border px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">Base (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={priceForm.basePrice}
                    onChange={(e) => {
                      const base = Number(e.target.value);
                      setPriceForm({ ...priceForm, basePrice: base, totalPrice: base + Number(priceForm.gstAmount) });
                    }}
                    className="w-full rounded-xl border border-hairline-border px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">GST (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={priceForm.gstAmount}
                    onChange={(e) => {
                      const gst = Number(e.target.value);
                      setPriceForm({ ...priceForm, gstAmount: gst, totalPrice: Number(priceForm.basePrice) + gst });
                    }}
                    className="w-full rounded-xl border border-hairline-border px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-gray">Total (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={priceForm.totalPrice}
                    onChange={(e) => setPriceForm({ ...priceForm, totalPrice: Number(e.target.value) })}
                    className="w-full rounded-xl border border-hairline-border bg-warm-alabaster px-2.5 py-2 font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPricingTarget(null)} className="rounded-xl border border-hairline-border px-4 py-2">
                  Cancel
                </button>
                <button type="submit" className="btn-primary-luxury rounded-xl px-4 py-2 font-semibold">
                  Save & Link to Billing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-botanical-deep/35 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-hairline-border bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-charcoal-ink">
                Update Session {editingSession.session_number}
              </h2>
              <button type="button" onClick={() => setEditingSession(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSession} className="mt-4 space-y-3 text-[13px]">
              <input
                required
                placeholder="Milestone title"
                value={sessionDraft.milestoneTitle}
                onChange={(e) =>
                  setSessionDraft({ ...sessionDraft, milestoneTitle: e.target.value })
                }
                className="w-full rounded-xl border border-hairline-border px-3 py-2"
              />
              <textarea
                rows={3}
                placeholder="Session progress notes..."
                value={sessionDraft.progressNotes}
                onChange={(e) =>
                  setSessionDraft({ ...sessionDraft, progressNotes: e.target.value })
                }
                className="w-full rounded-xl border border-hairline-border px-3 py-2"
              />
              <textarea
                rows={2}
                placeholder="Before / after observations..."
                value={sessionDraft.beforeAfterNotes}
                onChange={(e) =>
                  setSessionDraft({ ...sessionDraft, beforeAfterNotes: e.target.value })
                }
                className="w-full rounded-xl border border-hairline-border px-3 py-2"
              />
              <label className="flex items-center gap-2 text-[12px] font-medium">
                <input
                  type="checkbox"
                  checked={sessionDraft.markCompleted}
                  onChange={(e) =>
                    setSessionDraft({ ...sessionDraft, markCompleted: e.target.checked })
                  }
                />
                Mark session completed
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSession(null)}
                  className="rounded-xl border border-hairline-border px-4 py-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-luxury rounded-xl px-4 py-2 font-semibold"
                >
                  Save Milestone
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
