"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  ExternalLink,
  FileText,
  LogOut,
  Package,
  ShieldCheck,
} from "lucide-react";
import {
  BRAND_CONFIG,
  formatDateTimeIN,
  formatINR,
  patientSchema,
  remainingSessions,
} from "@aarogita/shared";
import { BrandMark } from "@/components/BrandMark";
import { createClient } from "@/lib/supabase/client";

type PortalTab = "home" | "book" | "records" | "profile";

export default function PatientPortalPage() {
  const [authUser, setAuthUser] = useState<{
    id: string;
    email?: string;
    fullName?: string;
  } | null>(null);
  const [tab, setTab] = useState<PortalTab>("home");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Patient live data
  const [patient, setPatient] = useState<Record<string, unknown> | null>(null);
  const [branches, setBranches] = useState<
    Array<{ id: string; name: string; address: string; slot_duration_mins: number }>
  >([]);
  const [catalog, setCatalog] = useState<
    Array<{ id: string; name: string; type: string; total_price: number }>
  >([]);
  const [appointments, setAppointments] = useState<Array<Record<string, unknown>>>([]);
  const [packages, setPackages] = useState<Array<Record<string, unknown>>>([]);
  const [treatmentDocs, setTreatmentDocs] = useState<Array<Record<string, unknown>>>([]);
  const [invoices, setInvoices] = useState<Array<Record<string, unknown>>>([]);
  const [latestConsent, setLatestConsent] = useState<{
    clinical_care: boolean;
    whatsapp_comms: boolean;
  } | null>(null);

  // First-time Google profile completion form
  const [onboarding, setOnboarding] = useState({
    full_name: "",
    phone: "",
    dob: "1995-01-01",
    gender: "prefer_not_to_say" as "male" | "female" | "other" | "prefer_not_to_say",
    allergies: "",
    clinical_care_consent: true,
    whatsapp_comms_consent: false,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Self-booking form
  const [bookBranchId, setBookBranchId] = useState("");
  const [bookServiceId, setBookServiceId] = useState("");
  const [bookPackageId, setBookPackageId] = useState("");
  const [bookDate, setBookDate] = useState(new Date().toISOString().slice(0, 10));
  const [bookTime, setBookTime] = useState("10:30");

  const loadPortalData = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setAuthUser(null);
      setLoading(false);
      return;
    }

    const googleName =
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      "";
    setAuthUser({ id: user.id, email: user.email, fullName: googleName });
    setOnboarding((prev) => ({
      ...prev,
      full_name: prev.full_name || googleName,
    }));

    const [patRes, brRes, catRes] = await Promise.all([
      supabase.from("patients").select("*").eq("auth_user_id", user.id).maybeSingle(),
      supabase
        .from("branches")
        .select("id, name, address, slot_duration_mins")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("catalog_items")
        .select("id, name, type, total_price")
        .eq("is_active", true)
        .order("name"),
    ]);

    const brList = (brRes.data ?? []) as typeof branches;
    setBranches(brList);
    setCatalog((catRes.data ?? []) as typeof catalog);
    if (brList.length > 0) setBookBranchId((p) => p || brList[0]!.id);

    if (patRes.data) {
      setPatient(patRes.data);
      const pid = patRes.data.id as string;
      const [aptRes, pkgRes, docRes, invRes, conRes] = await Promise.all([
        supabase
          .from("appointments")
          .select("*, branches(name)")
          .eq("patient_id", pid)
          .order("starts_at", { ascending: false }),
        supabase
          .from("patient_packages")
          .select("*, catalog_items(name)")
          .eq("patient_id", pid)
          .order("created_at", { ascending: false }),
        supabase
          .from("treatment_documents")
          .select("id, title, version, finalized_at, created_at")
          .eq("patient_id", pid)
          .eq("is_locked", true)
          .order("finalized_at", { ascending: false }),
        supabase
          .from("invoices")
          .select("id, invoice_number, grand_total, balance_due, status, finalized_at")
          .eq("patient_id", pid)
          .eq("is_finalized", true)
          .order("finalized_at", { ascending: false }),
        supabase
          .from("patient_consents")
          .select("clinical_care, whatsapp_comms")
          .eq("patient_id", pid)
          .order("recorded_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      setAppointments((aptRes.data ?? []) as Array<Record<string, unknown>>);
      setPackages((pkgRes.data ?? []) as Array<Record<string, unknown>>);
      setTreatmentDocs((docRes.data ?? []) as Array<Record<string, unknown>>);
      setInvoices((invRes.data ?? []) as Array<Record<string, unknown>>);
      setLatestConsent(conRes.data ?? null);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    const supabase = createClient();
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/portal`,
      },
    });
    if (error) {
      setFeedback({ type: "err", text: error.message });
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    setFeedback(null);

    const parsed = patientSchema.safeParse({
      full_name: onboarding.full_name,
      phone: onboarding.phone,
      email: authUser.email ?? "",
      dob: onboarding.dob,
      gender: onboarding.gender,
      allergies: onboarding.allergies,
      clinical_care_consent: onboarding.clinical_care_consent,
      whatsapp_comms_consent: onboarding.whatsapp_comms_consent,
    });
    if (!parsed.success) {
      setFeedback({
        type: "err",
        text: parsed.error.issues[0]?.message ?? "Please check your details.",
      });
      return;
    }
    if (!parsed.data.clinical_care_consent) {
      setFeedback({
        type: "err",
        text: "Clinical care consent is required to create your patient profile.",
      });
      return;
    }

    const supabase = createClient();
    if (!supabase) return;
    setSavingProfile(true);

    const { data: created, error } = await supabase
      .from("patients")
      .insert({
        auth_user_id: authUser.id,
        full_name: parsed.data.full_name,
        phone: parsed.data.phone,
        email: authUser.email ?? null,
        dob: parsed.data.dob,
        gender: parsed.data.gender,
        allergies: parsed.data.allergies || null,
      })
      .select("*")
      .single();

    if (error || !created) {
      setSavingProfile(false);
      setFeedback({
        type: "err",
        text:
          error?.code === "23505"
            ? "This phone number is already registered. Ask the clinic front desk to link your Google login."
            : error?.message ?? "Could not save profile.",
      });
      return;
    }

    await supabase.from("patient_consents").insert({
      patient_id: created.id,
      clinical_care: parsed.data.clinical_care_consent,
      whatsapp_comms: parsed.data.whatsapp_comms_consent,
      captured_via: "google_portal",
      captured_by: authUser.id,
      notes: "Captured during patient onboarding via Google Sign-In.",
    });

    setSavingProfile(false);
    setFeedback({ type: "ok", text: "Welcome to Aarogita! Your profile is ready." });
    await loadPortalData();
  };

  const handleSelfBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !bookBranchId) return;
    const supabase = createClient();
    if (!supabase) return;

    const br = branches.find((b) => b.id === bookBranchId);
    const startsAt = new Date(`${bookDate}T${bookTime}:00+05:30`);
    const endsAt = new Date(startsAt.getTime() + (br?.slot_duration_mins ?? 30) * 60_000);

    const { error } = await supabase.from("appointments").insert({
      branch_id: bookBranchId,
      patient_id: patient.id as string,
      catalog_item_id: bookServiceId || null,
      patient_package_id: bookPackageId || null,
      source: "self_booked",
      status: "booked",
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    });
    if (error) {
      setFeedback({ type: "err", text: error.message });
      return;
    }
    setFeedback({ type: "ok", text: "Appointment booked successfully!" });
    await loadPortalData();
    setTab("home");
  };

  const handleConsentToggle = async (
    field: "clinical_care" | "whatsapp_comms",
    val: boolean
  ) => {
    if (!patient) return;
    const supabase = createClient();
    if (!supabase) return;
    const next = {
      clinical_care: field === "clinical_care" ? val : Boolean(latestConsent?.clinical_care),
      whatsapp_comms: field === "whatsapp_comms" ? val : Boolean(latestConsent?.whatsapp_comms),
    };
    const { error } = await supabase.from("patient_consents").insert({
      patient_id: patient.id as string,
      ...next,
      captured_via: "google_portal",
      notes: "Updated via Patient Portal.",
    });
    if (error) {
      setFeedback({ type: "err", text: error.message });
      return;
    }
    setLatestConsent(next);
    setFeedback({ type: "ok", text: "Consent preference saved." });
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    if (supabase) await supabase.auth.signOut();
    setAuthUser(null);
    setPatient(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#ECEEE9] text-[13px] text-muted-gray">
        Loading {BRAND_CONFIG.name}...
      </div>
    );
  }

  // Signed-out Google Sign-In screen
  if (!authUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#ECEEE9] p-4">
        <div className="w-full max-w-md overflow-hidden rounded-[26px] border border-hairline-border/80 bg-white shadow-glass">
          <div className="relative h-52 overflow-hidden bg-botanical-deep">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/clinic-hero.jpg"
              alt="Aarogita Wellness Lounge"
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-botanical-deep/70 via-botanical-deep/15 to-transparent" />
            <div className="absolute left-5 right-5 top-5 flex items-center justify-between">
              <div className="rounded-xl bg-white/95 px-3 py-1.5 backdrop-blur-sm">
                <BrandMark subtitle="Patient Portal" />
              </div>
              <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-botanical-teal backdrop-blur-sm">
                Adults 18+
              </span>
            </div>
          </div>

          <div className="p-7">
            <h1 className="font-serif text-[34px] font-normal leading-tight text-charcoal-ink">
              Your care, <em className="italic text-botanical-teal">calmly</em> connected.
            </h1>
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-gray">
              Sign in with Google to book visits, track package credits, and access your
              Treatment Suggested PDFs and GST invoices.
            </p>

            {feedback && (
              <div
                className={`mt-4 rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium ${
                  feedback.type === "ok"
                    ? "bg-success-container text-success-ink"
                    : "bg-error-container text-error-ink"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl border border-hairline-border bg-white px-4 py-3 text-[14px] font-semibold text-charcoal-ink shadow-card transition-all hover:bg-warm-alabaster active:scale-[0.98]"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continue with Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#ECEEE9]">
      <header className="border-b border-hairline-border/70 bg-white/90 px-6 py-3.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <BrandMark subtitle="Patient Portal" />
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-hairline-border px-3 py-1.5 text-[12px] font-medium text-slate-gray hover:bg-warm-alabaster"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 p-6">
        {feedback && (
          <div
            className={`rounded-xl px-4 py-2.5 text-[13px] font-medium ${
              feedback.type === "ok"
                ? "bg-success-container text-success-ink"
                : "bg-error-container text-error-ink"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* First-time Patient Details Form after Google Sign-In */}
        {!patient ? (
          <form
            onSubmit={handleCompleteProfile}
            className="surface-card mx-auto max-w-lg space-y-4 rounded-2xl p-7 text-[13px]"
          >
            <div>
              <p className="eyebrow-brass text-[11px] font-semibold uppercase tracking-[0.12em] text-warm-brass">
                One-Time Setup
              </p>
              <h1 className="mt-1 font-serif text-[30px] leading-tight text-charcoal-ink">
                Complete your details
              </h1>
              <p className="mt-1 text-[13px] text-slate-gray">
                Signed in as <strong>{authUser.email}</strong>. Tell us a few details to create
                your Aarogita profile.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block font-medium text-charcoal-ink">Full Name</label>
                <input
                  required
                  value={onboarding.full_name}
                  onChange={(e) => setOnboarding({ ...onboarding, full_name: e.target.value })}
                  placeholder="Your full name"
                  className="w-full rounded-xl border border-hairline-border px-3.5 py-2.5"
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-charcoal-ink">
                  Mobile Number
                </label>
                <input
                  required
                  value={onboarding.phone}
                  onChange={(e) => setOnboarding({ ...onboarding, phone: e.target.value })}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full rounded-xl border border-hairline-border px-3.5 py-2.5 font-mono"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-charcoal-ink">
                    Date of Birth (18+)
                  </label>
                  <input
                    type="date"
                    required
                    value={onboarding.dob}
                    onChange={(e) => setOnboarding({ ...onboarding, dob: e.target.value })}
                    className="w-full rounded-xl border border-hairline-border px-3.5 py-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-charcoal-ink">Gender</label>
                  <select
                    value={onboarding.gender}
                    onChange={(e) =>
                      setOnboarding({
                        ...onboarding,
                        gender: e.target.value as typeof onboarding.gender,
                      })
                    }
                    className="w-full rounded-xl border border-hairline-border bg-white px-3.5 py-2.5"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                    <option value="prefer_not_to_say">Prefer not to say</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-charcoal-ink">
                  Known Allergies (optional)
                </label>
                <input
                  value={onboarding.allergies}
                  onChange={(e) => setOnboarding({ ...onboarding, allergies: e.target.value })}
                  placeholder="Leave blank if none"
                  className="w-full rounded-xl border border-hairline-border px-3.5 py-2.5"
                />
              </div>

              <div className="space-y-2.5 rounded-xl bg-warm-alabaster p-4 text-[12px]">
                <label className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={onboarding.clinical_care_consent}
                    onChange={(e) =>
                      setOnboarding({ ...onboarding, clinical_care_consent: e.target.checked })
                    }
                    className="mt-0.5 rounded border-hairline-border text-botanical-teal"
                  />
                  <span>
                    <strong>Clinical Care Consent (Required):</strong> I agree to Aarogita
                    storing my medical notes, Treatment Suggested documents, and GST invoices
                    across branches.
                  </span>
                </label>
                <label className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={onboarding.whatsapp_comms_consent}
                    onChange={(e) =>
                      setOnboarding({ ...onboarding, whatsapp_comms_consent: e.target.checked })
                    }
                    className="mt-0.5 rounded border-hairline-border text-botanical-teal"
                  />
                  <span>
                    <strong>WhatsApp & Reminders (Optional):</strong> Receive appointment
                    reminders, documents, and invoices on WhatsApp.
                  </span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="btn-primary-luxury w-full rounded-xl py-3 text-[13.5px] font-semibold disabled:opacity-60"
            >
              {savingProfile ? "Creating Profile..." : "Save & Continue"}
            </button>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {[
                { id: "home" as const, label: "Home", icon: Package },
                { id: "book" as const, label: "Book Visit", icon: Calendar },
                { id: "records" as const, label: "My Records", icon: FileText },
                { id: "profile" as const, label: "Profile & Consent", icon: ShieldCheck },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                    tab === id
                      ? "bg-botanical-teal text-white"
                      : "border border-hairline-border bg-white text-slate-gray"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>

            {tab === "home" && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="surface-card rounded-2xl p-5">
                  <h2 className="font-display text-base font-semibold">My Appointments</h2>
                  <div className="mt-3 space-y-2">
                    {appointments.map((a) => (
                      <div key={a.id as string} className="rounded-xl bg-warm-alabaster p-3 text-[12px]">
                        <div className="font-mono font-semibold">
                          {formatDateTimeIN(a.starts_at as string)}
                        </div>
                        <div className="capitalize text-slate-gray">
                          Status: {String(a.status).replace("_", " ")}
                        </div>
                      </div>
                    ))}
                    {appointments.length === 0 && (
                      <p className="text-[12px] text-muted-gray">No appointments yet.</p>
                    )}
                  </div>
                </div>
                <div className="surface-card rounded-2xl p-5">
                  <h2 className="font-display text-base font-semibold">Active Packages</h2>
                  <div className="mt-3 space-y-2">
                    {packages.map((p) => {
                      const cat = p.catalog_items as { name?: string } | null;
                      const left = remainingSessions(
                        Number(p.total_sessions),
                        Number(p.used_sessions)
                      );
                      return (
                        <div key={p.id as string} className="rounded-xl bg-soft-sage/55 p-3 text-[12px]">
                          <div className="flex justify-between font-semibold">
                            <span>{cat?.name ?? "Package"}</span>
                            <span className="text-botanical-teal">{left} left</span>
                          </div>
                        </div>
                      );
                    })}
                    {packages.length === 0 && (
                      <p className="text-[12px] text-muted-gray">No active packages.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === "book" && (
              <form
                onSubmit={handleSelfBook}
                className="surface-card max-w-lg space-y-3.5 rounded-2xl p-5 text-[13px]"
              >
                <h2 className="font-display text-base font-semibold">Book an Appointment</h2>
                <select
                  value={bookBranchId}
                  onChange={(e) => setBookBranchId(e.target.value)}
                  className="w-full rounded-xl border border-hairline-border bg-white px-3 py-2.5"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <select
                  value={bookServiceId}
                  onChange={(e) => setBookServiceId(e.target.value)}
                  className="w-full rounded-xl border border-hairline-border bg-white px-3 py-2.5"
                >
                  <option value="">Select service (optional)</option>
                  {catalog.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {formatINR(Number(c.total_price))}
                    </option>
                  ))}
                </select>
                {packages.length > 0 && (
                  <select
                    value={bookPackageId}
                    onChange={(e) => setBookPackageId(e.target.value)}
                    className="w-full rounded-xl border border-hairline-border bg-white px-3 py-2.5"
                  >
                    <option value="">Pay at clinic (no package credit)</option>
                    {packages.map((p) => {
                      const cat = p.catalog_items as { name?: string } | null;
                      return (
                        <option key={p.id as string} value={p.id as string}>
                          Use Credit: {cat?.name ?? "Package"}
                        </option>
                      );
                    })}
                  </select>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <input type="date" value={bookDate} onChange={(e) => setBookDate(e.target.value)} className="rounded-xl border border-hairline-border px-3 py-2.5" />
                  <input type="time" value={bookTime} onChange={(e) => setBookTime(e.target.value)} className="rounded-xl border border-hairline-border px-3 py-2.5" />
                </div>
                <button
                  type="submit"
                  className="btn-primary-luxury w-full rounded-xl py-2.5 font-semibold"
                >
                  Confirm Booking
                </button>
              </form>
            )}

            {tab === "records" && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="surface-card rounded-2xl p-5">
                  <h2 className="font-display text-base font-semibold">
                    Treatment Suggested PDFs
                  </h2>
                  <div className="mt-3 space-y-2">
                    {treatmentDocs.map((d) => (
                      <a
                        key={d.id as string}
                        href={`/api/pdf/treatment/${d.id as string}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between rounded-xl border border-hairline-border px-3 py-2.5 text-[12px]"
                      >
                        <span className="font-medium">
                          {d.title as string} v{String(d.version)}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 text-botanical-teal" />
                      </a>
                    ))}
                    {treatmentDocs.length === 0 && (
                      <p className="text-[12px] text-muted-gray">No finalized documents yet.</p>
                    )}
                  </div>
                </div>
                <div className="surface-card rounded-2xl p-5">
                  <h2 className="font-display text-base font-semibold">GST Invoices</h2>
                  <div className="mt-3 space-y-2">
                    {invoices.map((inv) => (
                      <a
                        key={inv.id as string}
                        href={`/api/pdf/invoice/${inv.id as string}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between rounded-xl border border-hairline-border px-3 py-2.5 text-[12px]"
                      >
                        <span className="font-mono font-medium">
                          {inv.invoice_number as string} — {formatINR(Number(inv.grand_total))}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 text-botanical-teal" />
                      </a>
                    ))}
                    {invoices.length === 0 && (
                      <p className="text-[12px] text-muted-gray">No invoices yet.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === "profile" && (
              <div className="surface-card max-w-lg space-y-3 rounded-2xl p-5 text-[13px]">
                <h2 className="font-display text-base font-semibold">Consent Preferences</h2>
                <label className="flex items-start justify-between gap-4 rounded-xl border border-hairline-border p-3.5">
                  <span>
                    <strong>Clinical Care & Records</strong>
                    <span className="block text-[12px] text-muted-gray">
                      Allows practitioners across branches to access your notes and Treatment
                      Suggested documents.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(latestConsent?.clinical_care)}
                    onChange={(e) => void handleConsentToggle("clinical_care", e.target.checked)}
                  />
                </label>
                <label className="flex items-start justify-between gap-4 rounded-xl border border-hairline-border p-3.5">
                  <span>
                    <strong>WhatsApp & SMS Updates</strong>
                    <span className="block text-[12px] text-muted-gray">
                      Receive appointment reminders, Treatment Suggested PDFs, and GST invoices on
                      WhatsApp.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(latestConsent?.whatsapp_comms)}
                    onChange={(e) => void handleConsentToggle("whatsapp_comms", e.target.checked)}
                  />
                </label>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
