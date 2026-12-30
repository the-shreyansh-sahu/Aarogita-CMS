"use server";

import { createServerSupabase } from "@/lib/supabase/server";

export interface SpotlightSearchResult {
  id: string;
  type: "patient" | "invoice" | "plan";
  title: string;
  subtitle: string;
  href: string;
}

export async function globalSpotlightSearchAction(
  query: string
): Promise<SpotlightSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const supabase = await createServerSupabase();
  if (!supabase) return [];

  const [patientsRes, invoicesRes, plansRes] = await Promise.all([
    supabase
      .from("patients")
      .select("id, full_name, phone, patient_code")
      .or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,patient_code.ilike.%${q}%`)
      .limit(5),
    supabase
      .from("invoices")
      .select("id, invoice_number, grand_total, status")
      .ilike("invoice_number", `%${q}%`)
      .limit(4),
    supabase
      .from("plan_templates")
      .select("id, title, total_sessions")
      .ilike("title", `%${q}%`)
      .limit(4),
  ]);

  const results: SpotlightSearchResult[] = [];
  for (const p of patientsRes.data ?? []) {
    results.push({
      id: `p-${p.id}`,
      type: "patient",
      title: p.full_name,
      subtitle: `${p.patient_code} · ${p.phone}`,
      href: "/patients",
    });
  }
  for (const inv of invoicesRes.data ?? []) {
    results.push({
      id: `i-${inv.id}`,
      type: "invoice",
      title: inv.invoice_number ?? "Draft Invoice",
      subtitle: `₹${Number(inv.grand_total).toLocaleString("en-IN")} · ${inv.status}`,
      href: `/api/pdf/invoice/${inv.id}`,
    });
  }
  for (const pl of plansRes.data ?? []) {
    results.push({
      id: `t-${pl.id}`,
      type: "plan",
      title: pl.title,
      subtitle: `${pl.total_sessions} sessions · Standardized Plan`,
      href: "/treatment-plans",
    });
  }
  return results;
}
