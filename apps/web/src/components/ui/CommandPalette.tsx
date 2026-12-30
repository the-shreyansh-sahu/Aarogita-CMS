"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  CreditCard,
  FileSearch,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Search,
  ShieldCheck,
  Stethoscope,
  Users,
} from "lucide-react";
import {
  globalSpotlightSearchAction,
  type SpotlightSearchResult,
} from "@/app/actions/search";

const COMMANDS = [
  { label: "Appointments & Queue", href: "/appointments", icon: Calendar },
  { label: "Patients", href: "/patients", icon: Users },
  { label: "Consultation Workspace", href: "/consultations", icon: Stethoscope },
  { label: "Treatment Plans", href: "/treatment-plans", icon: ClipboardList },
  { label: "Billing & Catalog", href: "/billing", icon: CreditCard },
  { label: "Communications", href: "/communications", icon: MessageSquare },
  { label: "Staff & RBAC", href: "/admin", icon: ShieldCheck },
  { label: "Audit Logs", href: "/audit", icon: FileSearch },
  { label: "Executive Dashboard", href: "/dashboard", icon: LayoutDashboard },
] as const;

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [liveResults, setLiveResults] = useState<SpotlightSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setLiveResults([]);
    }
  }, [open]);

  // Debounced live Supabase search across patients, invoices, and plans
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setLiveResults([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      globalSpotlightSearchAction(query)
        .then((res) => {
          if (active) setLiveResults(res);
        })
        .catch(() => {
          if (active) setLiveResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open]);

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMANDS;
    return COMMANDS.filter((c) => c.label.toLowerCase().includes(q));
  }, [query]);

  const go = (href: string) => {
    onClose();
    if (href.startsWith("/api/pdf/")) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    router.push(href);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[13vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-botanical-deep/35 backdrop-blur-[4px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-hairline-border bg-white shadow-elevated"
          >
            <div className="flex items-center gap-3 border-b border-hairline-border px-4 py-3.5">
              <Search className="h-4 w-4 text-muted-gray" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search patients, phone, invoices, plans, or pages..."
                className="w-full bg-transparent text-[14px] text-charcoal-ink placeholder:text-muted-gray focus:outline-none focus:ring-0"
                style={{ boxShadow: "none" }}
              />
              <kbd className="rounded border border-hairline-border bg-warm-alabaster px-1.5 py-0.5 font-mono text-[10px] text-muted-gray">
                ESC
              </kbd>
            </div>

            <div className="max-h-96 overflow-y-auto p-2">
              {liveResults.length > 0 && (
                <div className="mb-2">
                  <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-warm-brass">
                    Records
                  </div>
                  {liveResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => go(item.href)}
                      className="group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-soft-sage"
                    >
                      <span className="flex items-center gap-3">
                        {item.type === "patient" && (
                          <Users className="h-4 w-4 text-botanical-teal" />
                        )}
                        {item.type === "invoice" && (
                          <FileText className="h-4 w-4 text-warm-brass" />
                        )}
                        {item.type === "plan" && (
                          <ClipboardList className="h-4 w-4 text-botanical-teal" />
                        )}
                        <span>
                          <span className="block text-[13px] font-semibold text-charcoal-ink">
                            {item.title}
                          </span>
                          <span className="block font-mono text-[11px] text-muted-gray">
                            {item.subtitle}
                          </span>
                        </span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
              )}

              {searching && (
                <div className="px-3 py-2 text-[12px] text-muted-gray">Searching records...</div>
              )}

              {filteredPages.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-gray">
                    Navigate
                  </div>
                  {filteredPages.map(({ label, href, icon: Icon }) => (
                    <button
                      key={href}
                      type="button"
                      onClick={() => go(href)}
                      className="group flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium text-charcoal-ink transition-colors hover:bg-soft-sage hover:text-botanical-teal"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-muted-gray transition-colors group-hover:text-botanical-teal" />
                        {label}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
              )}

              {!searching && liveResults.length === 0 && filteredPages.length === 0 && (
                <div className="py-8 text-center text-[13px] text-muted-gray">
                  No matching records or pages.
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
