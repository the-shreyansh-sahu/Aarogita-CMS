"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Plus, UserPlus, X } from "lucide-react";
import {
  formatDateTimeIN,
  remainingSessions,
  type AppointmentStatus,
} from "@aarogita/shared";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOver } from "@/components/ui/MotionPrimitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import {
  createAppointmentAction,
  getAppointmentsBootstrapAction,
  updateAppointmentStatusAction,
} from "@/app/actions/appointments";
import { createClient } from "@/lib/supabase/client";

interface ApptRow {
  id: string;
  branch_id: string;
  patient_id: string;
  staff_id: string | null;
  room_id: string | null;
  patient_package_id: string | null;
  package_redeemed: boolean;
  source: string;
  status: AppointmentStatus;
  starts_at: string;
  reason: string | null;
  patients?: { full_name?: string; phone?: string } | null;
  branches?: { name?: string } | null;
  staff_profiles?: { full_name?: string } | null;
  rooms?: { name?: string } | null;
  patient_packages?: {
    total_sessions: number;
    used_sessions: number;
    catalog_items?: { name?: string } | null;
  } | null;
}

const STATUS_META: Record<AppointmentStatus, { label: string; cls: string }> = {
  booked: { label: "Booked", cls: "bg-info-container text-info-ink" },
  checked_in: { label: "Checked-In", cls: "bg-warning-container text-warning-ink" },
  in_consultation: { label: "In-Consultation", cls: "bg-soft-sage text-botanical-teal" },
  completed: { label: "Completed", cls: "bg-success-container text-success-ink" },
  no_show: { label: "No-Show", cls: "bg-error-container text-error-ink" },
  cancelled: { label: "Cancelled", cls: "bg-surface-variant text-slate-gray" },
};

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<ApptRow[]>([]);
  const [branches, setBranches] = useState<Array<{ id: string; name: string; slot_duration_mins: number }>>([]);
  const [rooms, setRooms] = useState<Array<{ id: string; branch_id: string; name: string }>>([]);
  const [practitioners, setPractitioners] = useState<Array<{ user_id: string; full_name: string }>>([]);
  const [patients, setPatients] = useState<Array<{ id: string; full_name: string; phone: string }>>([]);
  const [packages, setPackages] = useState<Array<{ id: string; patient_id: string; total_sessions: number; used_sessions: number; catalog_items?: { name?: string } | null }>>([]);

  const [branchFilter, setBranchFilter] = useState("all");
  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const [modalSource, setModalSource] = useState<"scheduled" | "walk_in" | null>(null);
  const [bookForm, setBookForm] = useState({
    branchId: "",
    patientId: "",
    staffId: "",
    roomId: "",
    patientPackageId: "",
    date: new Date().toISOString().slice(0, 10),
    timeHHMM: "10:00",
    reason: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAppointmentsBootstrapAction({
        branchId: branchFilter,
      });
      const appts = data.appointments as ApptRow[];
      setAppointments(appts);
      setBranches(data.branches as typeof branches);
      setRooms(data.rooms as typeof rooms);
      setPractitioners(data.practitioners as typeof practitioners);
      setPatients(data.patients as typeof patients);
      setPackages(data.packages as typeof packages);
      setSelectedId((prev) => prev || appts[0]?.id || "");
      setBookForm((f) => ({
        ...f,
        branchId: f.branchId || (data.branches[0]?.id ?? ""),
        patientId: f.patientId || (data.patients[0]?.id ?? ""),
        staffId: f.staffId || (data.practitioners[0]?.user_id ?? ""),
      }));
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load appointments.",
      });
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Live Supabase Realtime subscription on public.appointments
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    const channel = supabase
      .channel("appointments-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointments" },
        () => {
          void loadData();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadData]);

  const selectedApt = appointments.find((a) => a.id === selectedId) ?? appointments[0];

  const handleStatusChange = async (apt: ApptRow, status: AppointmentStatus) => {
    setFeedback(null);
    const res = await updateAppointmentStatusAction(
      apt.id,
      status,
      status === "cancelled" ? cancelReason || "Cancelled by staff" : undefined
    );
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setFeedback({
      type: "ok",
      text:
        status === "completed" && apt.patient_package_id && !apt.package_redeemed
          ? "Completed & 1 package session deducted."
          : `Status updated to ${STATUS_META[status].label}.`,
    });
    setCancelReason("");
    await loadData();
  };

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookForm.branchId || !bookForm.patientId) {
      setFeedback({ type: "err", text: "Select a branch and patient first." });
      return;
    }
    const branch = branches.find((b) => b.id === bookForm.branchId);
    const res = await createAppointmentAction({
      branchId: bookForm.branchId,
      patientId: bookForm.patientId,
      staffId: bookForm.staffId,
      roomId: bookForm.roomId || undefined,
      patientPackageId: bookForm.patientPackageId || undefined,
      source: modalSource ?? "scheduled",
      date: bookForm.date,
      timeHHMM: bookForm.timeHHMM,
      durationMins: branch?.slot_duration_mins ?? 30,
      reason: bookForm.reason || undefined,
    });
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setModalSource(null);
    setFeedback({ type: "ok", text: "Appointment booked." });
    await loadData();
  };

  const patientPkgs = packages.filter(
    (p) =>
      p.patient_id === bookForm.patientId &&
      remainingSessions(p.total_sessions, p.used_sessions) > 0
  );

  const weekDays = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return {
        iso: d.toISOString().slice(0, 10),
        dayName: d.toLocaleDateString("en-IN", { weekday: "short" }),
        dayNum: d.getDate(),
      };
    });
  }, []);

  const visibleAppointments = useMemo(() => {
    if (selectedDate === "all") return appointments;
    return appointments.filter((a) => a.starts_at.slice(0, 10) === selectedDate);
  }, [appointments, selectedDate]);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-warm-brass">
              {greeting}
            </p>
            <h1 className="mt-1 font-serif text-[34px] font-normal leading-none tracking-tight text-charcoal-ink">
              Appointments & Queue
            </h1>
            <p className="mt-2 text-[13px] text-slate-gray">
              Manage daily schedules, walk-ins, and active patient queue across branches.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setModalSource("walk_in")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-border bg-white px-3.5 py-2 text-[13px] font-medium"
            >
              <UserPlus className="h-4 w-4" />
              Walk-In
            </button>
            <button
              type="button"
              onClick={() => setModalSource("scheduled")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-botanical-teal px-3.5 py-2 text-[13px] font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Book Appointment
            </button>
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

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Interactive 7-Day Pill Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-hairline-border bg-white p-1.5 shadow-card">
            <button
              type="button"
              onClick={() => setSelectedDate("all")}
              className={`relative rounded-xl px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                selectedDate === "all" ? "text-white" : "text-slate-gray hover:bg-warm-alabaster"
              }`}
            >
              {selectedDate === "all" && (
                <motion.span
                  layoutId="day-strip-pill"
                  className="absolute inset-0 rounded-xl bg-botanical-teal"
                />
              )}
              <span className="relative z-10">All</span>
            </button>
            {weekDays.map((day) => {
              const active = selectedDate === day.iso;
              return (
                <button
                  key={day.iso}
                  type="button"
                  onClick={() => setSelectedDate(day.iso)}
                  className={`relative flex flex-col items-center rounded-xl px-3 py-1 text-[11px] font-semibold transition-colors ${
                    active ? "text-white" : "text-slate-gray hover:bg-warm-alabaster"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="day-strip-pill"
                      className="absolute inset-0 rounded-xl bg-botanical-teal"
                    />
                  )}
                  <span className="relative z-10 uppercase opacity-75">{day.dayName}</span>
                  <span className="relative z-10 font-mono text-[12px]">{day.dayNum}</span>
                </button>
              );
            })}
          </div>

          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded-xl border border-hairline-border bg-white px-3.5 py-2 text-[12.5px] font-medium shadow-card"
          >
            <option value="all">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {loading ? (
              <TableSkeleton rows={4} cols={4} />
            ) : visibleAppointments.length === 0 ? (
              <EmptyState
                title="No appointments scheduled"
                description="Book a visit or register a walk-in patient to begin today's queue."
                action={
                  <button
                    type="button"
                    onClick={() => setModalSource("scheduled")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-botanical-teal px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover"
                  >
                    <Plus className="h-4 w-4" />
                    Book Appointment
                  </button>
                }
              />
            ) : (
              <div className="surface-card overflow-x-auto rounded-2xl">
                <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-hairline-border bg-warm-alabaster/70 text-[11.5px] font-semibold text-slate-gray">
                      <th className="px-4 py-3">Date / Slot</th>
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Branch / Room</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-border">
                    {visibleAppointments.map((apt) => (
                      <tr
                        key={apt.id}
                        onClick={() => setSelectedId(apt.id)}
                        className={`group cursor-pointer transition-colors ${
                          apt.id === selectedApt?.id ? "bg-soft-sage/55" : "hover:bg-warm-alabaster"
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-[12px]">
                          {formatDateTimeIN(apt.starts_at)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-charcoal-ink">
                            {apt.patients?.full_name ?? "—"}
                          </div>
                          <div className="text-[11px] text-muted-gray">
                            {apt.patients?.phone ?? ""}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-gray">
                          {apt.branches?.name ?? "—"}
                          {apt.rooms?.name ? ` · ${apt.rooms.name}` : ""}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_META[apt.status].cls}`}
                            >
                              {apt.status === "in_consultation" && (
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-botanical-teal" />
                              )}
                              {STATUS_META[apt.status].label}
                            </span>
                            {apt.status === "booked" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleStatusChange(apt, "checked_in");
                                }}
                                className="rounded-md bg-soft-sage px-2 py-0.5 text-[10.5px] font-semibold text-botanical-teal opacity-0 transition-opacity group-hover:opacity-100 hover:bg-soft-sage-strong"
                              >
                                Check In
                              </button>
                            )}
                            {apt.status === "checked_in" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleStatusChange(apt, "in_consultation");
                                }}
                                className="rounded-md bg-botanical-teal px-2 py-0.5 text-[10.5px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100"
                              >
                                Consult
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-hairline-border bg-white p-5 lg:col-span-4">
            {selectedApt ? (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-charcoal-ink">
                    Appointment Details
                  </h2>
                  <p className="font-mono text-[11px] text-muted-gray">
                    {formatDateTimeIN(selectedApt.starts_at)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(["booked", "checked_in", "in_consultation", "completed"] as AppointmentStatus[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleStatusChange(selectedApt, st)}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold ${
                          selectedApt.status === st
                            ? "bg-botanical-teal text-white"
                            : "border border-hairline-border bg-warm-alabaster"
                        }`}
                      >
                        {STATUS_META[st].label}
                      </button>
                    )
                  )}
                </div>

                {selectedApt.patient_packages && (
                  <div className="rounded-lg bg-soft-sage/60 p-3 text-[12px]">
                    <div className="font-semibold text-botanical-teal">
                      Linked Package: {selectedApt.patient_packages.catalog_items?.name ?? "Package"}
                    </div>
                    <div className="mt-0.5 text-slate-gray">
                      {remainingSessions(
                        selectedApt.patient_packages.total_sessions,
                        selectedApt.patient_packages.used_sessions
                      )}{" "}
                      left · {selectedApt.package_redeemed ? "Redeemed" : "Deducts on Completed"}
                    </div>
                  </div>
                )}

                <div className="space-y-2 border-t border-hairline-border pt-3">
                  <input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Cancellation reason"
                    className="w-full rounded-lg border border-hairline-border px-3 py-1.5 text-[12px]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(selectedApt, "no_show")}
                      className="rounded-lg border border-hairline-border py-1.5 text-[12px] text-error"
                    >
                      No-Show
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(selectedApt, "cancelled")}
                      className="rounded-lg border border-hairline-border py-1.5 text-[12px] text-slate-gray"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-muted-gray">Select an appointment to manage.</p>
            )}
          </div>
        </div>
      </div>

      <SlideOver
        open={Boolean(modalSource)}
        title={modalSource === "walk_in" ? "Walk-In Check-In" : "Book Appointment"}
        subtitle="Select patient, branch, slot, and optional package credit."
        onClose={() => setModalSource(null)}
      >
            <form onSubmit={handleBookSubmit} className="space-y-3.5 text-[13px]">
              <select value={bookForm.patientId} onChange={(e) => setBookForm({ ...bookForm, patientId: e.target.value, patientPackageId: "" })} className="w-full rounded-lg border border-hairline-border bg-white px-3 py-2" required>
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.phone})
                  </option>
                ))}
              </select>
              <select value={bookForm.branchId} onChange={(e) => setBookForm({ ...bookForm, branchId: e.target.value })} className="w-full rounded-lg border border-hairline-border bg-white px-3 py-2" required>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" value={bookForm.date} onChange={(e) => setBookForm({ ...bookForm, date: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" required />
                <input type="time" value={bookForm.timeHHMM} onChange={(e) => setBookForm({ ...bookForm, timeHHMM: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" required />
              </div>
              <select value={bookForm.staffId} onChange={(e) => setBookForm({ ...bookForm, staffId: e.target.value })} className="w-full rounded-lg border border-hairline-border bg-white px-3 py-2">
                <option value="">Assign practitioner (optional)</option>
                {practitioners.map((d) => (
                  <option key={d.user_id} value={d.user_id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
              <select value={bookForm.roomId} onChange={(e) => setBookForm({ ...bookForm, roomId: e.target.value })} className="w-full rounded-lg border border-hairline-border bg-white px-3 py-2">
                <option value="">Assign room (optional)</option>
                {rooms
                  .filter((r) => !bookForm.branchId || r.branch_id === bookForm.branchId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
              {patientPkgs.length > 0 && (
                <select value={bookForm.patientPackageId} onChange={(e) => setBookForm({ ...bookForm, patientPackageId: e.target.value })} className="w-full rounded-lg border border-hairline-border bg-white px-3 py-2">
                  <option value="">Standalone (no package credit)</option>
                  {patientPkgs.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.catalog_items?.name ?? "Package"} ({remainingSessions(pkg.total_sessions, pkg.used_sessions)} left)
                    </option>
                  ))}
                </select>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalSource(null)} className="rounded-lg border border-hairline-border px-4 py-2">
                  Cancel
                </button>
                <button type="submit" className="btn-primary-luxury rounded-xl px-4 py-2 font-semibold">
                  Save Appointment
                </button>
              </div>
            </form>
      </SlideOver>
    </AppShell>
  );
}
