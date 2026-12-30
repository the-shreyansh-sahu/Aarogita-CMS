"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Plus, Trash2, X } from "lucide-react";
import {
  formatDateTimeIN,
  formatINR,
  formatInvoiceNumber,
  splitGst,
  type PaymentMode,
} from "@aarogita/shared";
import { AppShell } from "@/components/AppShell";
import { TableSkeleton } from "@/components/ui/Skeleton";
import {
  createAndFinalizeInvoiceAction,
  createCatalogItemAction,
  getBillingBootstrapAction,
  getPatientActivePlansAction,
  issueCreditNoteAction,
  recordAdditionalPaymentAction,
  toggleCatalogItemActiveAction,
} from "@/app/actions/billing";

type BillingTab = "builder" | "invoices" | "catalog";

interface CatalogItem {
  id: string;
  name: string;
  description: string | null;
  type: "standalone" | "package";
  sac_code: string;
  base_price: number;
  gst_amount: number;
  total_price: number;
  total_sessions: number;
  validity_days: number | null;
  is_active: boolean;
}

interface BranchLite {
  id: string;
  name: string;
  code: string;
  gstin: string;
  invoice_prefix: string;
  next_invoice_serial: number;
}

interface PatientLite {
  id: string;
  full_name: string;
  phone: string;
  patient_code: string;
}

interface InvoiceRow {
  id: string;
  branch_id: string;
  invoice_number: string | null;
  subtotal_base: number;
  cgst_total: number;
  sgst_total: number;
  discount_amount: number;
  grand_total: number;
  paid_total: number;
  balance_due: number;
  status: string;
  finalized_at: string | null;
  created_at: string;
  patients?: { full_name?: string; phone?: string } | null;
  branches?: { name?: string } | null;
}

export default function BillingPage() {
  const [tab, setTab] = useState<BillingTab>("builder");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [branches, setBranches] = useState<BranchLite[]>([]);
  const [patients, setPatients] = useState<PatientLite[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);

  // Invoice builder state
  const [branchId, setBranchId] = useState("");
  const [patientId, setPatientId] = useState("");
  const [patientPlans, setPatientPlans] = useState<
    Array<{
      id: string;
      title: string;
      total_sessions: number;
      plan_templates?: { catalog_item_id: string | null } | null;
      treatment_plan_sessions?: Array<{ id: string; completed_at: string | null }>;
    }>
  >([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [lines, setLines] = useState<Array<{ catalogItemId: string; quantity: number }>>([]);
  const [discount, setDiscount] = useState(0);
  const [payments, setPayments] = useState<Array<{ mode: PaymentMode; amount: number; referenceNo: string }>>([
    { mode: "upi", amount: 0, referenceNo: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Add Catalog Item modal
  const [showAddCatalog, setShowAddCatalog] = useState(false);
  const [catForm, setCatForm] = useState({
    name: "",
    description: "",
    type: "standalone" as "standalone" | "package",
    sac_code: "999312",
    base_price: 2000,
    gst_amount: 360,
    total_price: 2360,
    total_sessions: 6,
    validity_days: 180,
  });

  // Payment / Credit Note modals
  const [payTarget, setPayTarget] = useState<InvoiceRow | null>(null);
  const [payForm, setPayForm] = useState<{ mode: PaymentMode; amount: number; referenceNo: string }>({
    mode: "upi",
    amount: 0,
    referenceNo: "",
  });

  const [cnTarget, setCnTarget] = useState<InvoiceRow | null>(null);
  const [cnForm, setCnForm] = useState({ amount: 0, reason: "" });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getBillingBootstrapAction();
      setCatalog(data.catalog as CatalogItem[]);
      const br = data.branches as BranchLite[];
      const pat = data.patients as PatientLite[];
      setBranches(br);
      setPatients(pat);
      setInvoices(data.invoices as InvoiceRow[]);
      setBranchId((prev) => prev || br[0]?.id || "");
      setPatientId((prev) => prev || pat[0]?.id || "");
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load billing data.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Fetch active treatment plans whenever patient changes in Invoice Builder
  useEffect(() => {
    if (!patientId) {
      setPatientPlans([]);
      return;
    }
    let mounted = true;
    getPatientActivePlansAction(patientId)
      .then((rows) => {
        if (!mounted) return;
        const normalized = (rows ?? []).map((r) => {
          const tpl = Array.isArray(r.plan_templates) ? r.plan_templates[0] : r.plan_templates;
          return {
            id: r.id as string,
            title: r.title as string,
            total_sessions: Number(r.total_sessions),
            plan_templates: tpl ? { catalog_item_id: (tpl.catalog_item_id as string | null) ?? null } : null,
            treatment_plan_sessions: (r.treatment_plan_sessions ?? []) as Array<{ id: string; completed_at: string | null }>,
          };
        });
        setPatientPlans(normalized);
      })
      .catch(() => {
        if (mounted) setPatientPlans([]);
      });
    return () => {
      mounted = false;
    };
  }, [patientId]);

  const activeCatalog = useMemo(() => catalog.filter((c) => c.is_active), [catalog]);
  const activeBranch = branches.find((b) => b.id === branchId);

  const builderTotals = useMemo(() => {
    let base = 0;
    let cgst = 0;
    let sgst = 0;
    let total = 0;
    for (const line of lines) {
      const item = catalog.find((c) => c.id === line.catalogItemId);
      if (!item) continue;
      const split = splitGst(Number(item.gst_amount));
      base += Number(item.base_price) * line.quantity;
      cgst += split.cgst * line.quantity;
      sgst += split.sgst * line.quantity;
      total += Number(item.total_price) * line.quantity;
    }
    const grand = Math.max(0, total - (discount || 0));
    return { base, cgst, sgst, grand };
  }, [lines, catalog, discount]);

  // All packages are prepaid: auto-fill single payment amount to match Grand Total when still untouched
  useEffect(() => {
    setPayments((prev) => {
      if (prev.length === 1 && builderTotals.grand > 0) {
        return [{ ...prev[0]!, amount: builderTotals.grand }];
      }
      return prev;
    });
  }, [builderTotals.grand]);

  const handleAddLine = () => {
    if (!selectedCatalogId) return;
    setLines((prev) => {
      const existing = prev.find((l) => l.catalogItemId === selectedCatalogId);
      if (existing) {
        return prev.map((l) =>
          l.catalogItemId === selectedCatalogId ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...prev, { catalogItemId: selectedCatalogId, quantity: 1 }];
    });
    setSelectedCatalogId("");
  };

  const handleFinalize = async () => {
    if (!branchId || !patientId || lines.length === 0) {
      setFeedback({ type: "err", text: "Select branch, patient, and at least one item." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    const res = await createAndFinalizeInvoiceAction({
      branchId,
      patientId,
      discountAmount: discount,
      lines,
      payments,
    });
    setSubmitting(false);
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    const inv = res.invoice as InvoiceRow;
    setLines([]);
    setDiscount(0);
    setPayments([{ mode: "upi", amount: 0, referenceNo: "" }]);
    setFeedback({
      type: "ok",
      text: `Invoice ${inv.invoice_number} finalized & locked! Any purchased package credits were auto-issued.`,
    });
    await loadData();
    setTab("invoices");
  };

  const handleAddCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createCatalogItemAction({
      name: catForm.name,
      description: catForm.description,
      type: catForm.type,
      sac_code: catForm.sac_code,
      base_price: Number(catForm.base_price),
      gst_amount: Number(catForm.gst_amount),
      total_price: Number(catForm.total_price),
      total_sessions: Number(catForm.total_sessions),
      validity_days: catForm.type === "package" ? Number(catForm.validity_days) : null,
    });
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setShowAddCatalog(false);
    setCatForm({ ...catForm, name: "", description: "" });
    setFeedback({ type: "ok", text: "Catalog item added." });
    await loadData();
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = await recordAdditionalPaymentAction({
      invoiceId: payTarget.id,
      branchId: payTarget.branch_id,
      amount: Number(payForm.amount),
      mode: payForm.mode,
      referenceNo: payForm.referenceNo,
    });
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setPayTarget(null);
    setFeedback({ type: "ok", text: "Payment recorded & balance updated." });
    await loadData();
  };

  const handleCreditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cnTarget) return;
    const res = await issueCreditNoteAction({
      invoiceId: cnTarget.id,
      branchId: cnTarget.branch_id,
      amount: Number(cnForm.amount),
      reason: cnForm.reason,
    });
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setCnTarget(null);
    setFeedback({ type: "ok", text: `Credit Note ${res.creditNoteNumber} issued.` });
    await loadData();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[32px] font-normal leading-none tracking-tight text-charcoal-ink">
              Billing & Catalog
            </h1>
            <p className="mt-1 text-[13px] text-slate-gray">
              Create GST invoices, record split payments, issue credit notes, and manage your
              service catalog.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-hairline-border bg-white p-1">
            {[
              { id: "builder" as const, label: "Invoice Builder" },
              { id: "invoices" as const, label: `Invoices (${invoices.length})` },
              { id: "catalog" as const, label: `Catalog (${catalog.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  tab === t.id
                    ? "bg-soft-sage text-botanical-teal"
                    : "text-slate-gray hover:text-charcoal-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div
            className={`flex items-center justify-between rounded-lg px-4 py-2.5 text-[13px] font-medium ${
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
          <TableSkeleton rows={5} cols={5} />
        ) : (
          <>
            {/* Tab 1: Invoice Builder */}
            {tab === "builder" && (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="space-y-4 rounded-xl border border-hairline-border bg-white p-5 lg:col-span-8">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                        Branch
                      </label>
                      <select
                        value={branchId}
                        onChange={(e) => setBranchId(e.target.value)}
                        className="w-full rounded-lg border border-hairline-border bg-white px-3 py-2 text-[13px]"
                      >
                        {branches.length === 0 && <option value="">Add a branch in /admin</option>}
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                        Patient
                      </label>
                      <select
                        value={patientId}
                        onChange={(e) => setPatientId(e.target.value)}
                        className="w-full rounded-lg border border-hairline-border bg-white px-3 py-2 text-[13px]"
                      >
                        {patients.length === 0 && <option value="">Register a patient first</option>}
                        {patients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name} ({p.phone})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-muted-gray">
                        Next Invoice No.
                      </label>
                      <div className="rounded-lg border border-hairline-border bg-warm-alabaster px-3 py-2 font-mono text-[13px] font-semibold text-botanical-teal">
                        {activeBranch
                          ? formatInvoiceNumber(
                              activeBranch.invoice_prefix,
                              activeBranch.next_invoice_serial
                            )
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {/* Auto-fetched Active Treatment Plans for Selected Patient */}
                  {patientPlans.length > 0 && (
                    <div className="rounded-xl border border-botanical-teal/20 bg-soft-sage/50 p-3.5">
                      <div className="mb-2 text-[11.5px] font-semibold text-botanical-teal">
                        Active Treatment Plans for Selected Patient
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {patientPlans.map((tp) => {
                          const completed = (tp.treatment_plan_sessions ?? []).filter(
                            (s) => s.completed_at
                          ).length;
                          const linkedCatalogId = tp.plan_templates?.catalog_item_id;
                          return (
                            <div
                              key={tp.id}
                              className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-[12px] shadow-sm"
                            >
                              <div>
                                <div className="font-semibold text-charcoal-ink">{tp.title}</div>
                                <div className="text-[10.5px] text-muted-gray">
                                  {completed}/{tp.total_sessions} sessions done
                                </div>
                              </div>
                              {linkedCatalogId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLines((prev) => {
                                      const existing = prev.find(
                                        (l) => l.catalogItemId === linkedCatalogId
                                      );
                                      if (existing) {
                                        return prev.map((l) =>
                                          l.catalogItemId === linkedCatalogId
                                            ? { ...l, quantity: l.quantity + 1 }
                                            : l
                                        );
                                      }
                                      return [
                                        ...prev,
                                        { catalogItemId: linkedCatalogId, quantity: 1 },
                                      ];
                                    });
                                  }}
                                  className="rounded-lg bg-botanical-teal px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-botanical-teal-hover"
                                >
                                  + Add
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <select
                      value={selectedCatalogId}
                      onChange={(e) => setSelectedCatalogId(e.target.value)}
                      className="flex-1 rounded-lg border border-hairline-border bg-white px-3 py-2 text-[13px]"
                    >
                      <option value="">
                        {activeCatalog.length === 0
                          ? "No catalog items yet — click Add to Catalog →"
                          : "+ Add Standalone Session or Multi-Session Package..."}
                      </option>
                      {activeCatalog.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.type}) — {formatINR(Number(c.total_price))}
                        </option>
                      ))}
                    </select>
                    {activeCatalog.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowAddCatalog(true)}
                        className="rounded-lg bg-botanical-teal px-4 py-2 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover"
                      >
                        + Add to Catalog
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAddLine}
                        className="rounded-lg bg-soft-sage px-4 py-2 text-[13px] font-semibold text-botanical-teal hover:bg-soft-sage-strong"
                      >
                        Add Line
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-hairline-border">
                    <table className="w-full border-collapse text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-hairline-border bg-warm-alabaster/70 text-[11px] font-semibold text-slate-gray">
                          <th className="px-3 py-2.5">Item</th>
                          <th className="px-3 py-2.5">SAC</th>
                          <th className="px-3 py-2.5">Qty</th>
                          <th className="px-3 py-2.5 text-right">Base</th>
                          <th className="px-3 py-2.5 text-right">GST</th>
                          <th className="px-3 py-2.5 text-right">Total</th>
                          <th className="px-3 py-2.5" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline-border">
                        {lines.map((line) => {
                          const item = catalog.find((c) => c.id === line.catalogItemId);
                          if (!item) return null;
                          return (
                            <tr key={line.catalogItemId}>
                              <td className="px-3 py-2.5 font-medium">{item.name}</td>
                              <td className="px-3 py-2.5 font-mono text-[11px] text-muted-gray">
                                {item.sac_code}
                              </td>
                              <td className="px-3 py-2.5">
                                <input
                                  type="number"
                                  min={1}
                                  value={line.quantity}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((l) =>
                                        l.catalogItemId === line.catalogItemId
                                          ? { ...l, quantity: Math.max(1, Number(e.target.value)) }
                                          : l
                                      )
                                    )
                                  }
                                  className="w-14 rounded border border-hairline-border px-2 py-1 text-center text-[12px]"
                                />
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {formatINR(Number(item.base_price) * line.quantity)}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {formatINR(Number(item.gst_amount) * line.quantity)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                                {formatINR(Number(item.total_price) * line.quantity)}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLines((prev) =>
                                      prev.filter((l) => l.catalogItemId !== line.catalogItemId)
                                    )
                                  }
                                  className="text-muted-gray hover:text-error"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {lines.length === 0 && (
                          <tr>
                            <td colSpan={7} className="px-3 py-6 text-center text-muted-gray">
                              No items added yet. Create catalog items in the Catalog tab first if
                              empty.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-end gap-3 text-[13px]">
                    <span className="text-slate-gray">Optional Clinic Discount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={discount}
                      onChange={(e) => setDiscount(Number(e.target.value))}
                      className="w-28 rounded-lg border border-hairline-border px-3 py-1.5 text-right font-mono"
                    />
                  </div>
                </div>

                {/* Right Tax Summary & Split Payment Pane */}
                <div className="space-y-4 rounded-xl border border-hairline-border bg-white p-5 lg:col-span-4">
                  <h2 className="font-display text-base font-semibold text-charcoal-ink">
                    Tax Summary & Payment
                  </h2>
                  <dl className="space-y-2 text-[13px]">
                    <div className="flex justify-between">
                      <dt className="text-muted-gray">Subtotal (Base)</dt>
                      <dd className="tabular-nums">{formatINR(builderTotals.base)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-gray">CGST (50%)</dt>
                      <dd className="tabular-nums">{formatINR(builderTotals.cgst)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-gray">SGST (50%)</dt>
                      <dd className="tabular-nums">{formatINR(builderTotals.sgst)}</dd>
                    </div>
                    <div className="flex justify-between border-t border-hairline-border pt-2 font-display text-lg font-bold text-botanical-teal">
                      <dt>Grand Total</dt>
                      <dd className="tabular-nums">{formatINR(builderTotals.grand)}</dd>
                    </div>
                  </dl>

                  <div className="space-y-2 border-t border-hairline-border pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-slate-gray">
                        Split Payment (Optional)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPayments((prev) => [...prev, { mode: "cash", amount: 0, referenceNo: "" }])
                        }
                        className="text-[11px] font-semibold text-botanical-teal"
                      >
                        + Add Split
                      </button>
                    </div>
                    {payments.map((p, idx) => (
                      <div key={idx} className="space-y-1.5 rounded-lg bg-warm-alabaster p-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={p.mode}
                            onChange={(e) =>
                              setPayments((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, mode: e.target.value as PaymentMode } : row
                                )
                              )
                            }
                            className="rounded border border-hairline-border bg-white px-2 py-1.5 text-[12px]"
                          >
                            <option value="upi">UPI</option>
                            <option value="card">Card</option>
                            <option value="cash">Cash</option>
                            <option value="online">Online</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            placeholder="Amount"
                            value={p.amount || ""}
                            onChange={(e) =>
                              setPayments((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, amount: Number(e.target.value) } : row
                                )
                              )
                            }
                            className="rounded border border-hairline-border bg-white px-2 py-1.5 text-right font-mono text-[12px]"
                          />
                        </div>
                        <input
                          placeholder="UTR / Reference (optional)"
                          value={p.referenceNo}
                          onChange={(e) =>
                            setPayments((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, referenceNo: e.target.value } : row
                              )
                            )
                          }
                          className="w-full rounded border border-hairline-border bg-white px-2 py-1 text-[11px] font-mono"
                        />
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={submitting || lines.length === 0 || !branchId || !patientId}
                    onClick={() => void handleFinalize()}
                    className="w-full rounded-lg bg-botanical-teal py-2.5 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover disabled:opacity-50"
                  >
                    {submitting ? "Finalizing..." : "Generate Final Tax Invoice"}
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Invoices & Credit Notes */}
            {tab === "invoices" && (
              <div className="overflow-x-auto rounded-xl border border-hairline-border bg-white">
                <table className="w-full min-w-[740px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-hairline-border bg-warm-alabaster/70 text-[12px] font-semibold text-slate-gray">
                      <th className="px-4 py-3">Invoice No.</th>
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Balance Due</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-border">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-warm-alabaster/40">
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold text-botanical-teal">
                            {inv.invoice_number ?? "DRAFT"}
                          </div>
                          <div className="text-[11px] text-muted-gray">
                            {formatDateTimeIN(inv.finalized_at ?? inv.created_at)}
                          </div>
                        </td>
                        <td className="px-4 py-3">{inv.patients?.full_name ?? "—"}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatINR(Number(inv.grand_total))}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatINR(Number(inv.balance_due))}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-soft-sage px-2.5 py-0.5 text-[11px] font-semibold capitalize text-botanical-teal">
                            {inv.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={`/api/pdf/invoice/${inv.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-hairline-border px-2 py-1 text-[11px] font-medium hover:bg-warm-alabaster"
                            >
                              <ExternalLink className="h-3 w-3" />
                              PDF
                            </a>
                            {Number(inv.balance_due) > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayTarget(inv);
                                  setPayForm({
                                    mode: "upi",
                                    amount: Number(inv.balance_due),
                                    referenceNo: "",
                                  });
                                }}
                                className="rounded border border-hairline-border px-2 py-1 text-[11px] font-medium hover:bg-soft-sage"
                              >
                                Pay Due
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setCnTarget(inv);
                                setCnForm({ amount: Number(inv.grand_total), reason: "" });
                              }}
                              className="rounded border border-hairline-border px-2 py-1 text-[11px] font-medium text-error hover:bg-error-container"
                            >
                              Credit Note
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {invoices.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-muted-gray">
                          No invoices created yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Tab 3: Catalog Manager */}
            {tab === "catalog" && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAddCatalog(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-botanical-teal px-3.5 py-2 text-[13px] font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    Add Catalog Item
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-hairline-border bg-white">
                  <table className="w-full min-w-[740px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-hairline-border bg-warm-alabaster/70 text-[12px] font-semibold text-slate-gray">
                        <th className="px-4 py-3">Item Name</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">SAC</th>
                        <th className="px-4 py-3 text-right">Base</th>
                        <th className="px-4 py-3 text-right">GST</th>
                        <th className="px-4 py-3 text-right">Total</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline-border">
                      {catalog.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-3 font-semibold text-charcoal-ink">
                            {item.name}
                            {item.type === "package" && (
                              <div className="text-[11px] font-normal text-muted-gray">
                                {item.total_sessions} sessions
                                {item.validity_days ? ` · ${item.validity_days} days validity` : ""}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 capitalize">{item.type}</td>
                          <td className="px-4 py-3 font-mono text-[12px]">{item.sac_code}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {formatINR(Number(item.base_price))}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {formatINR(Number(item.gst_amount))}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {formatINR(Number(item.total_price))}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={async () => {
                                await toggleCatalogItemActiveAction(item.id, !item.is_active);
                                await loadData();
                              }}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                item.is_active
                                  ? "bg-success-container text-success-ink"
                                  : "bg-surface-variant text-slate-gray"
                              }`}
                            >
                              {item.is_active ? "Active" : "Inactive"}
                            </button>
                          </td>
                        </tr>
                      ))}
                      {catalog.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-muted-gray">
                            No catalog items yet. Click Add Catalog Item to create your real
                            sessions & packages.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add Catalog Item Modal */}
      {showAddCatalog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-ink/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-hairline-border bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-charcoal-ink">
                Add Catalog Item
              </h2>
              <button type="button" onClick={() => setShowAddCatalog(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddCatalog} className="mt-4 space-y-3 text-[13px]">
              <input
                required
                placeholder="Item / Package Name"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="w-full rounded-lg border border-hairline-border px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={catForm.type}
                  onChange={(e) =>
                    setCatForm({ ...catForm, type: e.target.value as "standalone" | "package" })
                  }
                  className="rounded-lg border border-hairline-border bg-white px-3 py-2"
                >
                  <option value="standalone">Standalone Session</option>
                  <option value="package">Multi-Session Package</option>
                </select>
                <input
                  required
                  placeholder="SAC Code"
                  value={catForm.sac_code}
                  onChange={(e) => setCatForm({ ...catForm, sac_code: e.target.value })}
                  className="rounded-lg border border-hairline-border px-3 py-2 font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-muted-gray">Base (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={catForm.base_price}
                    onChange={(e) => {
                      const base = Number(e.target.value);
                      setCatForm({ ...catForm, base_price: base, total_price: base + Number(catForm.gst_amount) });
                    }}
                    className="w-full rounded-lg border border-hairline-border px-2 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted-gray">GST (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={catForm.gst_amount}
                    onChange={(e) => {
                      const gst = Number(e.target.value);
                      setCatForm({ ...catForm, gst_amount: gst, total_price: Number(catForm.base_price) + gst });
                    }}
                    className="w-full rounded-lg border border-hairline-border px-2 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted-gray">Total (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={catForm.total_price}
                    onChange={(e) => setCatForm({ ...catForm, total_price: Number(e.target.value) })}
                    className="w-full rounded-lg border border-hairline-border bg-warm-alabaster px-2 py-2 font-mono"
                  />
                </div>
              </div>
              {catForm.type === "package" && (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min={1}
                    placeholder="Total Sessions"
                    value={catForm.total_sessions}
                    onChange={(e) => setCatForm({ ...catForm, total_sessions: Number(e.target.value) })}
                    className="rounded-lg border border-hairline-border px-3 py-2"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Validity (days)"
                    value={catForm.validity_days}
                    onChange={(e) => setCatForm({ ...catForm, validity_days: Number(e.target.value) })}
                    className="rounded-lg border border-hairline-border px-3 py-2"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddCatalog(false)} className="rounded-lg border border-hairline-border px-4 py-2">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-botanical-teal px-4 py-2 font-semibold text-white">
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Additional Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-ink/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-hairline-border bg-white p-6 shadow-xl">
            <h2 className="font-display text-lg font-semibold">Record Payment</h2>
            <p className="font-mono text-[11px] text-muted-gray">
              {payTarget.invoice_number} · Due: {formatINR(Number(payTarget.balance_due))}
            </p>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3 text-[13px]">
              <select
                value={payForm.mode}
                onChange={(e) => setPayForm({ ...payForm, mode: e.target.value as PaymentMode })}
                className="w-full rounded-lg border border-hairline-border bg-white px-3 py-2"
              >
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="online">Online</option>
              </select>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                className="w-full rounded-lg border border-hairline-border px-3 py-2 font-mono"
              />
              <input
                placeholder="UTR / Reference (optional)"
                value={payForm.referenceNo}
                onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })}
                className="w-full rounded-lg border border-hairline-border px-3 py-2 font-mono"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPayTarget(null)} className="rounded-lg border border-hairline-border px-3 py-1.5">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-botanical-teal px-4 py-1.5 font-semibold text-white">
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credit Note Modal */}
      {cnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-ink/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-hairline-border bg-white p-6 shadow-xl">
            <h2 className="font-display text-lg font-semibold">Issue Credit Note</h2>
            <p className="font-mono text-[11px] text-muted-gray">
              Against {cnTarget.invoice_number} (immutable)
            </p>
            <form onSubmit={handleCreditNote} className="mt-4 space-y-3 text-[13px]">
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={cnForm.amount}
                onChange={(e) => setCnForm({ ...cnForm, amount: Number(e.target.value) })}
                className="w-full rounded-lg border border-hairline-border px-3 py-2 font-mono"
              />
              <textarea
                required
                rows={2}
                placeholder="Reason for refund / cancellation..."
                value={cnForm.reason}
                onChange={(e) => setCnForm({ ...cnForm, reason: e.target.value })}
                className="w-full rounded-lg border border-hairline-border px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCnTarget(null)} className="rounded-lg border border-hairline-border px-3 py-1.5">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-error px-4 py-1.5 font-semibold text-white">
                  Issue Credit Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
