import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { renderGstInvoiceHtml } from "@/lib/invoice-pdf-template";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createServerSupabase();
  if (!supabase) return new NextResponse("Supabase not configured", { status: 500 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  const [invRes, itemsRes, paymentsRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("*, branches(name, address, city, state, pincode, phone, gstin), patients(full_name, patient_code, phone)")
      .eq("id", id)
      .single(),
    supabase.from("invoice_items").select("*").eq("invoice_id", id),
    supabase.from("payments").select("*").eq("invoice_id", id).order("paid_at", { ascending: true }),
  ]);

  if (invRes.error || !invRes.data) {
    return new NextResponse("Invoice not found", { status: 404 });
  }

  const inv = invRes.data;
  const branch = inv.branches as {
    name: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    phone: string;
    gstin: string;
  };
  const patient = inv.patients as {
    full_name: string;
    patient_code: string;
    phone: string;
  };

  const html = renderGstInvoiceHtml({
    invoiceNumber: inv.invoice_number ?? "DRAFT",
    date: inv.finalized_at ?? inv.created_at,
    status: inv.status,
    branch,
    patient: {
      fullName: patient.full_name,
      patientCode: patient.patient_code,
      phone: patient.phone,
    },
    items: (itemsRes.data ?? []).map((it) => ({
      itemName: it.item_name,
      itemType: it.item_type,
      sacCode: it.sac_code,
      quantity: it.quantity,
      basePrice: Number(it.base_price),
      cgstAmount: Number(it.cgst_amount),
      sgstAmount: Number(it.sgst_amount),
      totalPrice: Number(it.total_price),
    })),
    subtotalBase: Number(inv.subtotal_base),
    cgstTotal: Number(inv.cgst_total),
    sgstTotal: Number(inv.sgst_total),
    discountAmount: Number(inv.discount_amount),
    grandTotal: Number(inv.grand_total),
    paidTotal: Number(inv.paid_total),
    balanceDue: Number(inv.balance_due),
    payments: (paymentsRes.data ?? []).map((p) => ({
      mode: p.mode,
      amount: Number(p.amount),
      referenceNo: p.reference_no,
    })),
  });

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
