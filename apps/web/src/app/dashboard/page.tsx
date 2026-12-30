"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, X } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatINR } from "@aarogita/shared";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiGridSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { TiltCard } from "@/components/ui/TiltCard";
import { getExecutiveDashboardAction } from "@/app/actions/analytics";

type DashboardData = Awaited<ReturnType<typeof getExecutiveDashboardAction>>;

const MODE_COLORS = ["#0C4452", "#2B7A8B", "#B07D4F", "#8FA8A2"];

export default function ExecutiveDashboardPage() {
  const [branchFilter, setBranchFilter] = useState("all");
  const [period, setPeriod] = useState<"7d" | "30d" | "90d" | "all">("all");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wallMode, setWallMode] = useState(false);
  const [clock, setClock] = useState("");
  const [spot, setSpot] = useState({ x: 50, y: 50 });

  useEffect(() => {
    if (!wallMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWallMode(false);
    };
    window.addEventListener("keydown", onKey);
    const tick = () =>
      setClock(
        new Intl.DateTimeFormat("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }).format(new Date())
      );
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      clearInterval(id);
      window.removeEventListener("keydown", onKey);
    };
  }, [wallMode]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getExecutiveDashboardAction(branchFilter, period);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      setLoading(false);
    }
  }, [branchFilter, period]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const pct = (n: number, total: number) =>
    total > 0 ? `${Math.round((n / total) * 1000) / 10}%` : "0%";

  const paymentSeries = Object.entries(data?.paymentModeTotals ?? {}).map(
    ([mode, amount]) => ({
      name: mode.toUpperCase(),
      value: amount,
    })
  );
  const hasPayments = paymentSeries.some((p) => p.value > 0);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow-brass text-[11px] font-semibold uppercase tracking-[0.14em] text-warm-brass">
              Overview
            </p>
            <h1 className="mt-1.5 font-display text-[34px] font-medium leading-none tracking-tight text-charcoal-ink">
              Executive{" "}
              <em className="font-serif text-[42px] font-normal italic text-warm-brass">
                Dashboard
              </em>
            </h1>
            <p className="mt-2 text-[13.5px] text-slate-gray">
              Revenue, collections, appointments, and performance across your branches.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-hairline-border bg-white p-1 shadow-card">
              {(
                [
                  { id: "7d", label: "7D" },
                  { id: "30d", label: "30D" },
                  { id: "90d", label: "90D" },
                  { id: "all", label: "All" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`relative rounded-lg px-3 py-1 text-[12px] font-semibold transition-colors ${
                    period === p.id ? "text-white" : "text-slate-gray hover:text-charcoal-ink"
                  }`}
                >
                  {period === p.id && (
                    <motion.span
                      layoutId="dashboard-period-pill"
                      className="absolute inset-0 rounded-lg bg-botanical-teal"
                    />
                  )}
                  <span className="relative z-10">{p.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setWallMode(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-hairline-border bg-white px-3.5 py-2 text-[12.5px] font-medium text-charcoal-ink shadow-card hover:bg-soft-sage"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Wall Mode
            </button>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-xl border border-hairline-border bg-white px-3.5 py-2 text-[12.5px] font-medium text-charcoal-ink shadow-card"
            >
              <option value="all">All Branches</option>
              {data?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-error-container px-4 py-3 text-[13px] font-medium text-error-ink">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="space-y-5">
            <KpiGridSkeleton count={4} />
            <div className="grid gap-5 lg:grid-cols-12">
              <Skeleton className="h-72 lg:col-span-7 rounded-2xl" />
              <Skeleton className="h-72 lg:col-span-5 rounded-2xl" />
            </div>
          </div>
        ) : (
          <>
            {/* KPI Row */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Total Revenue",
                  value: formatINR(data.totalRevenue),
                  sub: `Collected ${formatINR(data.totalCollected)}`,
                  accent: true,
                },
                {
                  label: "Pending Dues",
                  value: formatINR(data.pendingDues),
                  sub: "Open invoice balance",
                },
                {
                  label: "Total Patients",
                  value: String(data.totalPatients),
                  sub: `${data.apptTotal} appointments logged`,
                },
                {
                  label: "Package Redemption",
                  value: `${data.redemptionRate}%`,
                  sub: `${data.activePackages} active packages`,
                },
              ].map((kpi) => (
                <TiltCard
                  key={kpi.label}
                  style={
                    kpi.accent
                      ? {
                          backgroundImage: `radial-gradient(260px circle at ${spot.x}% ${spot.y}%, rgba(215,178,142,0.30), transparent 65%), linear-gradient(135deg, #0D3D4A 0%, #062129 100%)`,
                          border: "1px solid rgba(215, 178, 142, 0.35)",
                        }
                      : undefined
                  }
                  className={`rounded-2xl p-5 ${
                    kpi.accent ? "text-white shadow-elevated" : "surface-card"
                  }`}
                >
                  {kpi.accent && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-6 right-2 select-none font-serif text-[120px] leading-none text-white/[0.06]"
                    >
                      ₹
                    </span>
                  )}
                  <div
                    className={`text-[11.5px] font-medium ${
                      kpi.accent ? "text-white/70" : "text-muted-gray"
                    }`}
                  >
                    {kpi.label}
                  </div>
                  <div
                    className={`mt-2 font-display text-[28px] font-bold leading-none tabular-nums ${
                      kpi.accent ? "text-white" : "text-charcoal-ink"
                    }`}
                  >
                    {kpi.value}
                  </div>
                  <div
                    className={`mt-2.5 text-[11.5px] font-medium ${
                      kpi.accent ? "text-[#E4C9AE]" : "text-botanical-teal"
                    }`}
                  >
                    {kpi.sub}
                  </div>
                </TiltCard>
              ))}
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Branch Revenue Chart */}
              <div className="surface-card rounded-2xl p-6 lg:col-span-7">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-[15px] font-semibold text-charcoal-ink">
                      Revenue by Branch
                    </h2>
                    <p className="text-[12px] text-muted-gray">
                      Finalized billing totals across locations
                    </p>
                  </div>
                </div>
                {data.branchComparison.length === 0 ? (
                  <EmptyState
                    title="No branches yet"
                    description="Add your clinic locations in Admin to compare branch revenue and visits here."
                  />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={data.branchComparison}
                        margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="aarogitaRevGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#1E8A7A" stopOpacity={0.42} />
                            <stop offset="95%" stopColor="#1E8A7A" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(140,160,155,0.18)" vertical={false} />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: "#829791", fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: "#829791", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => `₹${v}`}
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid rgba(215,178,142,0.3)",
                            backgroundColor: "rgba(255,255,255,0.92)",
                            color: "#141A19",
                            boxShadow: "0 16px 36px -14px rgba(7,40,49,0.24)",
                            fontSize: "12px",
                          }}
                          formatter={(value) => formatINR(Number(value))}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#1E8A7A"
                          strokeWidth={2.5}
                          fill="url(#aarogitaRevGrad)"
                          dot={{ r: 4, fill: "#D7B28E", stroke: "#0C4452", strokeWidth: 2 }}
                          activeDot={{ r: 6, fill: "#D7B28E" }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Payment Mode Donut */}
              <div className="surface-card rounded-2xl p-6 lg:col-span-5">
                <h2 className="font-display text-[15px] font-semibold text-charcoal-ink">
                  Collections by Mode
                </h2>
                <p className="text-[12px] text-muted-gray">
                  Share of payments collected across channels
                </p>

                {hasPayments ? (
                  <div className="mt-4 h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentSeries.filter((p) => p.value > 0)}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={72}
                          paddingAngle={3}
                        >
                          {paymentSeries
                            .filter((p) => p.value > 0)
                            .map((entry, idx) => (
                              <Cell
                                key={entry.name}
                                fill={MODE_COLORS[idx % MODE_COLORS.length]}
                              />
                            ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid #E4E7E2",
                            fontSize: "12px",
                          }}
                          formatter={(value) => formatINR(Number(value))}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="mt-5 rounded-xl bg-warm-alabaster p-5 text-center text-[12.5px] text-muted-gray">
                    Payments recorded on invoices will chart here automatically.
                  </div>
                )}

                <dl className="mt-4 grid grid-cols-2 gap-2.5 text-[12.5px]">
                  {paymentSeries.map((item, idx) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between rounded-xl bg-warm-alabaster/80 px-3 py-2"
                    >
                      <dt className="flex items-center gap-2 font-medium text-slate-gray">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: MODE_COLORS[idx % MODE_COLORS.length] }}
                        />
                        {item.name}
                      </dt>
                      <dd className="font-mono font-semibold text-charcoal-ink tabular-nums">
                        {formatINR(item.value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            {/* Appointment Breakdown */}
            <div className="surface-card rounded-2xl p-6">
              <h2 className="font-display text-[15px] font-semibold text-charcoal-ink">
                Appointment Outcomes
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  {
                    label: "Completed",
                    value: pct(data.completedCount, data.apptTotal),
                    sub: `${data.completedCount} visits`,
                    cls: "bg-success-container/65 text-success-ink",
                  },
                  {
                    label: "Cancelled",
                    value: pct(data.cancelledCount, data.apptTotal),
                    sub: `${data.cancelledCount} visits`,
                    cls: "bg-warning-container/75 text-warning-ink",
                  },
                  {
                    label: "No-Show",
                    value: pct(data.noShowCount, data.apptTotal),
                    sub: `${data.noShowCount} visits`,
                    cls: "bg-error-container/75 text-error-ink",
                  },
                ].map((s) => (
                  <div key={s.label} className={`rounded-2xl p-5 ${s.cls}`}>
                    <div className="text-[12px] font-medium opacity-80">{s.label}</div>
                    <div className="mt-1.5 font-display text-3xl font-bold tabular-nums">
                      {s.value}
                    </div>
                    <div className="mt-1 text-[11.5px] opacity-75">{s.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Full-Screen Sanctuary Wall Mode (Portal to body so never clipped!) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {wallMode && data && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9990] flex flex-col justify-between overflow-hidden bg-[#051216] p-10 text-white lg:p-16"
              >
                <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-[56vw] w-[56vw] rounded-full bg-emerald-600/35 blur-[110px]" />
                <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-32 h-[48vw] w-[48vw] rounded-full bg-[#D7B28E]/22 blur-[110px]" />
                <div aria-hidden="true" className="film-grain" />

                <div className="relative z-10 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/images/logo-square.png" alt="Aarogita" className="h-9 w-9 object-contain brightness-125" />
                    <span className="font-display text-sm font-semibold tracking-[0.22em]">AAROGITA</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWallMode(false)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[12.5px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                    Exit Wall Mode (ESC)
                  </button>
                </div>

                <div className="relative z-10 my-auto">
                  <div className="font-serif text-[clamp(48px,8vw,118px)] italic leading-none text-[#E4C9AE] tabular-nums">
                    {clock}
                  </div>
                  <div className="mt-10 grid gap-8 border-t border-white/10 pt-8 sm:grid-cols-3">
                    <div>
                      <div className="text-[11px] uppercase tracking-[0.16em] text-white/50">Total Revenue</div>
                      <div className="mt-2 font-display text-5xl font-semibold tabular-nums">{formatINR(data.totalRevenue)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-[0.16em] text-white/50">Collected</div>
                      <div className="mt-2 font-display text-5xl font-semibold text-[#79D2BC] tabular-nums">{formatINR(data.totalCollected)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-[0.16em] text-white/50">Total Patients</div>
                      <div className="mt-2 font-display text-5xl font-semibold tabular-nums">{data.totalPatients}</div>
                    </div>
                  </div>
                </div>

                <div className="relative z-10 flex items-center justify-between text-[12px] text-white/45">
                  <span>Live Sanctuary Wall · {period.toUpperCase()}</span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                    Live
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </AppShell>
  );
}
