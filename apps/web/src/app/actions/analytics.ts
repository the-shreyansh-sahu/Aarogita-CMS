"use server";

import { createServerSupabase } from "@/lib/supabase/server";

export async function getExecutiveDashboardAction(
  branchId?: string,
  period: "7d" | "30d" | "90d" | "all" = "all"
) {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase not configured.");

  const cutoff =
    period === "all"
      ? null
      : new Date(
          Date.now() - (period === "7d" ? 7 : period === "30d" ? 30 : 90) * 86400_000
        ).toISOString();

  let invQ = supabase.from("invoices").select("branch_id, grand_total, paid_total, balance_due, status, created_at").eq("is_finalized", true);
  let payQ = supabase.from("payments").select("branch_id, mode, amount, paid_at");
  let aptQ = supabase.from("appointments").select("branch_id, status, patient_id, starts_at");
  let pkgQ = supabase.from("patient_packages").select("purchased_branch_id, total_sessions, used_sessions");

  if (branchId && branchId !== "all") {
    invQ = invQ.eq("branch_id", branchId);
    payQ = payQ.eq("branch_id", branchId);
    aptQ = aptQ.eq("branch_id", branchId);
    pkgQ = pkgQ.eq("purchased_branch_id", branchId);
  }
  if (cutoff) {
    invQ = invQ.gte("created_at", cutoff);
    payQ = payQ.gte("paid_at", cutoff);
    aptQ = aptQ.gte("starts_at", cutoff);
  }

  const [branchesRes, patientsRes, invRes, payRes, aptRes, pkgRes] = await Promise.all([
    supabase.from("branches").select("id, name, code").order("name"),
    supabase.from("patients").select("id", { count: "exact", head: true }),
    invQ,
    payQ,
    aptQ,
    pkgQ,
  ]);

  const branches = branchesRes.data ?? [];
  const invoices = invRes.data ?? [];
  const payments = payRes.data ?? [];
  const appointments = aptRes.data ?? [];
  const packages = pkgRes.data ?? [];

  const totalRevenue = invoices.reduce((s, i) => s + Number(i.grand_total), 0);
  const totalCollected = payments.reduce((s, p) => s + Number(p.amount), 0);
  const pendingDues = invoices.reduce((s, i) => s + Number(i.balance_due), 0);

  const paymentModeTotals: Record<string, number> = { upi: 0, card: 0, cash: 0, online: 0 };
  for (const p of payments) {
    paymentModeTotals[p.mode] = (paymentModeTotals[p.mode] ?? 0) + Number(p.amount);
  }

  const apptTotal = appointments.length;
  const completedCount = appointments.filter((a) => a.status === "completed").length;
  const cancelledCount = appointments.filter((a) => a.status === "cancelled").length;
  const noShowCount = appointments.filter((a) => a.status === "no_show").length;

  const totalPkgSessions = packages.reduce((s, p) => s + Number(p.total_sessions), 0);
  const usedPkgSessions = packages.reduce((s, p) => s + Number(p.used_sessions), 0);
  const redemptionRate = totalPkgSessions > 0 ? Math.round((usedPkgSessions / totalPkgSessions) * 1000) / 10 : 0;

  const branchComparison = branches.map((b) => ({
    id: b.id,
    name: b.name,
    revenue: invoices.filter((i) => i.branch_id === b.id).reduce((s, i) => s + Number(i.grand_total), 0),
    appointments: appointments.filter((a) => a.branch_id === b.id).length,
  }));

  return {
    branches,
    totalPatients: patientsRes.count ?? 0,
    totalRevenue,
    totalCollected,
    pendingDues,
    paymentModeTotals,
    apptTotal,
    completedCount,
    cancelledCount,
    noShowCount,
    redemptionRate,
    activePackages: packages.length,
    branchComparison,
  };
}
