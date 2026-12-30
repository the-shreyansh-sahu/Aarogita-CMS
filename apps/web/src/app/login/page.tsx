"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { BRAND_CONFIG, loginCredentialsSchema } from "@aarogita/shared";
import { clearStaffContextCache } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/client";

type Step = 1 | 2;

interface BranchOption {
  id: string;
  name: string;
  address: string;
  gstin: string;
}

export default function StaffLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = loginCredentialsSchema.safeParse({ email, password, trustDevice });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid credentials");
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setError("Authentication service unavailable. Please try again.");
      return;
    }

    setLoading(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (authError) {
      setLoading(false);
      setError(authError.message);
      return;
    }

    clearStaffContextCache();
    const { data: branchRows, error: branchErr } = await supabase
      .from("branches")
      .select("id, name, address, gstin")
      .eq("is_active", true)
      .order("name");

    setLoading(false);

    if (branchErr) {
      setError(branchErr.message);
      return;
    }

    const list = branchRows ?? [];
    setBranches(list);
    if (list.length > 0) {
      setSelectedBranchId(list[0]!.id);
    }
    setStep(2);
  };

  const handleBranchContinue = () => {
    clearStaffContextCache();
    if (typeof window !== "undefined" && selectedBranchId) {
      window.localStorage.setItem("aarogita_active_branch_id", selectedBranchId);
    }
    router.push("/dashboard");
    router.refresh();
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-warm-alabaster p-4 md:p-8">
      {/* Subtle atmospheric aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-soft-sage opacity-80 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-40 h-[480px] w-[480px] rounded-full bg-warm-brass-soft opacity-80 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative grid w-full max-w-[1040px] overflow-hidden rounded-[28px] border border-hairline-border/80 bg-white shadow-glass md:grid-cols-12"
      >
        {/* Left Atmospheric Photography Panel (Slow Ken Burns) */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-botanical-deep p-9 text-white md:col-span-5 md:p-11">
          <motion.img
            src="/images/clinic-hero.jpg"
            alt="Aarogita Clinic Lounge"
            initial={{ scale: 1 }}
            animate={{ scale: 1.07 }}
            transition={{ duration: 24, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-botanical-deep/90 via-botanical-deep/35 to-botanical-deep/55"
          />

          <div className="relative z-10 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/95 p-1.5 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo-square.png"
                alt={BRAND_CONFIG.name}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="leading-tight">
              <div className="font-display text-[16px] font-semibold tracking-wider text-white">
                AAROGITA
              </div>
              <div className="text-[11px] text-white/75">
                {BRAND_CONFIG.subtitle}
              </div>
            </div>
          </div>

          <div className="relative z-10 my-12">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D7B28E]">
              Clinic Operating System
            </p>
            <h1 className="font-serif text-[42px] font-normal leading-[1.06] tracking-tight text-white">
              Calm precision <em className="italic text-[#E4C9AE]">across</em> every branch.
            </h1>
            <p className="mt-4 text-[14px] leading-relaxed text-white/75">
              One quiet workspace for shared patient journeys, clinical notes, signed care
              documents, and GST billing.
            </p>
          </div>

          <div className="relative z-10 flex items-center gap-2 border-t border-white/15 pt-5 text-[11px] text-white/65">
            <ShieldCheck className="h-3.5 w-3.5 text-[#D7B28E]" />
            <span>Private · Individual staff access · DPDP ready</span>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="flex flex-col justify-center p-8 md:col-span-7 md:p-14">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-serif text-[32px] font-normal leading-tight text-charcoal-ink">
                Welcome back
              </h2>
              <p className="mt-1 text-[13.5px] text-slate-gray">
                Sign in with your staff email to continue to your workspace.
              </p>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-2.5">
            {[
              { id: 1, label: "Sign In" },
              { id: 2, label: "Choose Branch" },
            ].map((item) => {
              const active = step === item.id;
              const done = step > item.id;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[12px] font-semibold transition-colors ${
                    active
                      ? "border-botanical-teal/40 bg-soft-sage/70 text-botanical-teal"
                      : done
                      ? "border-hairline-border bg-warm-alabaster text-success"
                      : "border-hairline-border bg-white text-muted-gray"
                  }`}
                >
                  <span className="font-mono text-[11px]">
                    {done ? <Check className="h-3.5 w-3.5" /> : `0${item.id}`}
                  </span>
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-error/15 bg-error-container px-4 py-3 text-[13px] font-medium text-error-ink">
              {error}
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleCredentialsSubmit} className="mt-7 space-y-4">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-charcoal-ink">
                  Work email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@aarogita.in"
                  className="w-full rounded-xl border border-hairline-border bg-warm-alabaster/40 px-4 py-3 text-[14px] text-charcoal-ink transition-all focus:border-botanical-teal focus:bg-white focus:outline-none focus:ring-2 focus:ring-botanical-teal/15"
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-[12.5px] font-medium text-charcoal-ink">
                    Password
                  </label>
                  <span className="text-[11px] font-medium text-muted-gray">
                    Individual login required
                  </span>
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-hairline-border bg-warm-alabaster/40 px-4 py-3 text-[14px] text-charcoal-ink transition-all focus:border-botanical-teal focus:bg-white focus:outline-none focus:ring-2 focus:ring-botanical-teal/15"
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3">
                <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-slate-gray">
                  <input
                    type="checkbox"
                    checked={trustDevice}
                    onChange={(e) => setTrustDevice(e.target.checked)}
                    className="h-4 w-4 rounded border-hairline-border text-botanical-teal focus:ring-botanical-teal"
                  />
                  Trust this terminal for 12 hours
                </label>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary-luxury inline-flex items-center gap-2 rounded-xl px-6 py-3 text-[13.5px] font-semibold disabled:opacity-60"
                >
                  {loading ? "Signing in..." : "Sign In"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <div className="mt-7 space-y-4">
              <p className="text-[13px] text-slate-gray">
                Select your active branch for this session. Patient records remain shared across
                every branch.
              </p>

              <div className="space-y-2.5">
                {branches.map((branch) => {
                  const selected = selectedBranchId === branch.id;
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      onClick={() => setSelectedBranchId(branch.id)}
                      className={`flex w-full items-center justify-between rounded-xl border p-4 text-left transition-all ${
                        selected
                          ? "border-botanical-teal bg-soft-sage/55 shadow-sm"
                          : "border-hairline-border bg-white hover:bg-warm-alabaster"
                      }`}
                    >
                      <div>
                        <div className="font-display text-[14px] font-semibold text-charcoal-ink">
                          {branch.name}
                        </div>
                        <div className="mt-0.5 text-[12px] text-muted-gray">
                          {branch.address}
                        </div>
                      </div>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                          selected
                            ? "border-botanical-teal bg-botanical-teal text-white"
                            : "border-hairline-border bg-white"
                        }`}
                      >
                        {selected && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
                {branches.length === 0 && (
                  <div className="rounded-xl border border-hairline-border bg-warm-alabaster p-4 text-[13px] text-slate-gray">
                    No active branches are configured yet. Continue to add your first clinic
                    branch in Admin.
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleBranchContinue}
                  className="inline-flex items-center gap-2 rounded-xl bg-botanical-teal px-6 py-3 text-[13.5px] font-semibold text-white transition-all hover:bg-botanical-teal-hover active:scale-[0.98]"
                >
                  Enter Workspace
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
