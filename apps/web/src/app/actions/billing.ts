"use server";

import { revalidatePath } from "next/cache";
import {
  catalogItemSchema,
  formatInvoiceNumber,
  splitGst,
  type PaymentMode,
} from "@aarogita/shared";
import { createServerSupabase } from "@/lib/supabase/server";

export async function getBillingBootstrapAction() {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  const [catalogRes, branchesRes, patientsRes, invoicesRes, paymentsRes, creditNotesRes] =
    await Promise.all([
      supabase.from("catalog_items").select("*").order("created_at", { ascending: false }),
      supabase
        .from("branches")
        .select("id, name, code, gstin, invoice_prefix, next_invoice_serial")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("patients")
        .select("id, full_name, phone, patient_code")
        .order("full_name")
        .limit(200),
      supabase
        .from("invoices")
        .select("*, patients(full_name, phone, patient_code), branches(name, gstin)")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.from("payments").select("*").order("paid_at", { ascending: false }).limit(200),
      supabase.from("credit_notes").select("*").order("issued_at", { ascending: false }).limit(100),
    ]);

  if (catalogRes.error) throw new Error(catalogRes.error.message);
  if (invoicesRes.error) throw new Error(invoicesRes.error.message);

  return {
    catalog: catalogRes.data ?? [],
    branches: branchesRes.data ?? [],
    patients: patientsRes.data ?? [],
    invoices: invoicesRes.data ?? [],
    payments: paymentsRes.data ?? [],
    creditNotes: creditNotesRes.data ?? [],
  };
}

export async function createCatalogItemAction(rawInput: {
  name: string;
  description?: string;
  type: "standalone" | "package";
  sac_code: string;
  base_price: number;
  gst_amount: number;
  total_price: number;
  total_sessions: number;
  validity_days?: number | null;
}) {
  const parsed = catalogItemSchema.safeParse({
    ...rawInput,
    is_active: true,
  });
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid catalog item.",
    };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const { data, error } = await supabase
    .from("catalog_items")
    .insert({
      name: parsed.data.name,
      description: rawInput.description?.trim() || null,
      type: parsed.data.type,
      sac_code: parsed.data.sac_code,
      base_price: parsed.data.base_price,
      gst_amount: parsed.data.gst_amount,
      total_price: parsed.data.total_price,
      total_sessions: parsed.data.type === "package" ? parsed.data.total_sessions : 1,
      validity_days: parsed.data.type === "package" ? parsed.data.validity_days ?? null : null,
      is_active: true,
    })
    .select("*")
    .single();

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/billing");
  return { ok: true as const, item: data };
}

export async function toggleCatalogItemActiveAction(id: string, isActive: boolean) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const { error } = await supabase
    .from("catalog_items")
    .update({ is_active: isActive })
    .eq("id", id);

  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/billing");
  return { ok: true as const };
}

export async function createAndFinalizeInvoiceAction(input: {
  branchId: string;
  patientId: string;
  discountAmount: number;
  lines: Array<{ catalogItemId: string; quantity: number }>;
  payments: Array<{ mode: PaymentMode; amount: number; referenceNo?: string }>;
}) {
  if (input.lines.length === 0) {
    return { ok: false as const, error: "Add at least one catalog item." };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Authentication required." };

  const { data: branch, error: brErr } = await supabase
    .from("branches")
    .select("id, gstin")
    .eq("id", input.branchId)
    .single();
  if (brErr || !branch) {
    return { ok: false as const, error: brErr?.message ?? "Branch not found." };
  }

  const itemIds = input.lines.map((l) => l.catalogItemId);
  const { data: catalogRows, error: catErr } = await supabase
    .from("catalog_items")
    .select("*")
    .in("id", itemIds);
  if (catErr || !catalogRows) {
    return { ok: false as const, error: catErr?.message ?? "Catalog lookup failed." };
  }

  // 1. Create draft invoice
  const { data: draftInv, error: invErr } = await supabase
    .from("invoices")
    .insert({
      branch_id: input.branchId,
      patient_id: input.patientId,
      branch_gstin: branch.gstin,
      discount_amount: Math.max(0, input.discountAmount || 0),
      status: "draft",
      is_finalized: false,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (invErr || !draftInv) {
    return { ok: false as const, error: invErr?.message ?? "Failed to create invoice draft." };
  }

  // 2. Snapshot pre-calculated values directly (50/50 CGST/SGST split, NO reverse tax math)
  const itemInserts = input.lines.map((line) => {
    const item = catalogRows.find((c) => c.id === line.catalogItemId);
    if (!item) throw new Error("Selected catalog item not found.");
    const gstAmt = Number(item.gst_amount);
    const { cgst, sgst } = splitGst(gstAmt);
    return {
      invoice_id: draftInv.id,
      catalog_item_id: item.id,
      item_name: item.name,
      item_type: item.type,
      sac_code: item.sac_code,
      quantity: line.quantity,
      base_price: Number(item.base_price),
      cgst_amount: cgst,
      sgst_amount: sgst,
      gst_amount: gstAmt,
      total_price: Number(item.total_price),
    };
  });

  const { error: itemsErr } = await supabase.from("invoice_items").insert(itemInserts);
  if (itemsErr) return { ok: false as const, error: itemsErr.message };

  // 3. Record any split/partial payments before finalization so RPC computes exact balance_due
  const validPayments = input.payments.filter((p) => p.amount > 0);
  if (validPayments.length > 0) {
    const { error: payErr } = await supabase.from("payments").insert(
      validPayments.map((p) => ({
        invoice_id: draftInv.id,
        branch_id: input.branchId,
        amount: p.amount,
        mode: p.mode,
        reference_no: p.referenceNo?.trim() || null,
        received_by: user.id,
      }))
    );
    if (payErr) return { ok: false as const, error: payErr.message };
  }

  // 4. Atomically finalize via RPC (Rule 46 sequential number + locks invoice + issues patient_packages)
  const { data: finalized, error: rpcErr } = await supabase.rpc("finalize_invoice", {
    p_invoice_id: draftInv.id,
  });
  if (rpcErr) return { ok: false as const, error: rpcErr.message };

  revalidatePath("/billing");
  revalidatePath("/patients");
  revalidatePath("/audit");
  return { ok: true as const, invoice: finalized };
}

export async function recordAdditionalPaymentAction(input: {
  invoiceId: string;
  branchId: string;
  amount: number;
  mode: PaymentMode;
  referenceNo?: string;
}) {
  if (input.amount <= 0) {
    return { ok: false as const, error: "Payment amount must be greater than 0." };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error: payErr } = await supabase.from("payments").insert({
    invoice_id: input.invoiceId,
    branch_id: input.branchId,
    amount: input.amount,
    mode: input.mode,
    reference_no: input.referenceNo?.trim() || null,
    received_by: user?.id ?? null,
  });
  if (payErr) return { ok: false as const, error: payErr.message };

  // Recompute paid_total & balance_due (allowed by immutability trigger)
  const [invRes, paymentsRes] = await Promise.all([
    supabase.from("invoices").select("grand_total").eq("id", input.invoiceId).single(),
    supabase.from("payments").select("amount").eq("invoice_id", input.invoiceId),
  ]);

  if (invRes.data && paymentsRes.data) {
    const paidTotal = paymentsRes.data.reduce((sum, p) => sum + Number(p.amount), 0);
    const grandTotal = Number(invRes.data.grand_total);
    const balanceDue = Math.max(0, grandTotal - paidTotal);
    await supabase
      .from("invoices")
      .update({
        paid_total: paidTotal,
        balance_due: balanceDue,
        status: balanceDue <= 0 ? "paid" : "partially_paid",
      })
      .eq("id", input.invoiceId);
  }

  revalidatePath("/billing");
  revalidatePath("/audit");
  return { ok: true as const };
}

export async function issueCreditNoteAction(input: {
  invoiceId: string;
  branchId: string;
  amount: number;
  reason: string;
}) {
  if (input.amount <= 0) {
    return { ok: false as const, error: "Credit note amount must be greater than 0." };
  }
  if (!input.reason.trim()) {
    return { ok: false as const, error: "Reason is required for a Credit Note." };
  }

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false as const, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { count } = await supabase
    .from("credit_notes")
    .select("*", { count: "exact", head: true })
    .eq("branch_id", input.branchId);

  const cnNumber = formatInvoiceNumber("CN/26-27/", (count ?? 0) + 1);

  const { error } = await supabase.from("credit_notes").insert({
    invoice_id: input.invoiceId,
    branch_id: input.branchId,
    credit_note_number: cnNumber,
    amount: input.amount,
    reason: input.reason.trim(),
    issued_by: user?.id ?? null,
  });

  if (error) return { ok: false as const, error: error.message };

  // Only mark invoice fully refunded if cumulative Credit Notes >= grand_total
  const [invRes, cnRes] = await Promise.all([
    supabase.from("invoices").select("grand_total").eq("id", input.invoiceId).single(),
    supabase.from("credit_notes").select("amount").eq("invoice_id", input.invoiceId),
  ]);
  const totalCredited = (cnRes.data ?? []).reduce((sum, c) => sum + Number(c.amount), 0);
  const grandTotal = Number(invRes.data?.grand_total ?? 0);
  if (grandTotal > 0 && totalCredited >= grandTotal) {
    await supabase
      .from("invoices")
      .update({ status: "refunded" })
      .eq("id", input.invoiceId);
  }

  revalidatePath("/billing");
  revalidatePath("/audit");
  return { ok: true as const, creditNoteNumber: cnNumber };
}

export async function getPatientActivePlansAction(patientId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return [];

  const { data } = await supabase
    .from("treatment_plans")
    .select(
      "id, title, total_sessions, status, plan_templates(catalog_item_id), treatment_plan_sessions(id, completed_at)"
    )
    .eq("patient_id", patientId)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  return data ?? [];
}
