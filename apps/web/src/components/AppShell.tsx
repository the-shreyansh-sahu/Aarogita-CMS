"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Calendar,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FileSearch,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PanelBottom,
  PanelLeft,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Sun,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { useTheme } from "./ThemeProvider";
import { BrandIntroOverlay } from "./ui/BrandIntroOverlay";
import { CommandPalette } from "./ui/CommandPalette";
import { LiquidAuroraCanvas } from "./ui/LiquidAuroraCanvas";
import { PageEnter } from "./ui/MotionPrimitives";
import { getCurrentStaffContextAction, signOutAction } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  requiredPerm: string;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Clinic",
    items: [
      { href: "/appointments", label: "Appointments", icon: Calendar, requiredPerm: "appointments.view" },
      { href: "/patients", label: "Patients", icon: Users, requiredPerm: "patients.view" },
      { href: "/consultations", label: "Consultation", icon: Stethoscope, requiredPerm: "consult.view" },
      { href: "/treatment-plans", label: "Treatment Plans", icon: ClipboardList, requiredPerm: "plans.view" },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/billing", label: "Billing & Catalog", icon: CreditCard, requiredPerm: "billing.view" },
      { href: "/communications", label: "Communications", icon: MessageSquare, requiredPerm: "comms.view" },
      { href: "/dashboard", label: "Executive Dashboard", icon: LayoutDashboard, requiredPerm: "analytics.view" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/admin", label: "Staff & RBAC", icon: ShieldCheck, requiredPerm: "roles.manage" },
      { href: "/audit", label: "Audit Logs", icon: FileSearch, requiredPerm: "audit.view" },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

interface AppShellProps {
  children: React.ReactNode;
  activeBranchLabel?: string;
  hideSidebar?: boolean;
}

interface CachedStaffContext {
  userId: string;
  branches: Array<{ id: string; name: string }>;
  staffName: string;
  staffRole: string;
  permissions: string[];
}

let cachedStaffCtx: CachedStaffContext | null = null;
let inflightStaffCtx: Promise<CachedStaffContext | null> | null = null;

export function clearStaffContextCache() {
  cachedStaffCtx = null;
  inflightStaffCtx = null;
}

export function AppShell({
  children,
  activeBranchLabel,
  hideSidebar = false,
}: AppShellProps) {
  const pathname = usePathname();
  const [selectedBranch, setSelectedBranch] = useState(activeBranchLabel ?? "All Branches");
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>(
    cachedStaffCtx?.branches ?? []
  );
  const [staffName, setStaffName] = useState(cachedStaffCtx?.staffName ?? "Staff");
  const [staffRole, setStaffRole] = useState(cachedStaffCtx?.staffRole ?? "");
  const [permissions, setPermissions] = useState<string[] | null>(
    cachedStaffCtx?.permissions ?? null
  );
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dockMode, setDockMode] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);
  const mainRef = useRef<HTMLElement | null>(null);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    const saved = window.localStorage.getItem("aarogita_nav_mode");
    if (saved === "rail") setDockMode(false);
    else setDockMode(true);
  }, []);

  const toggleDockMode = () => {
    setDockMode((prev) => {
      const next = !prev;
      window.localStorage.setItem("aarogita_nav_mode", next ? "dock" : "rail");
      return next;
    });
  };

  // Clear cached RBAC context automatically on any Supabase auth change (sign out / switch user)
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session || (cachedStaffCtx && cachedStaffCtx.userId !== session.user.id)) {
        clearStaffContextCache();
        setPermissions(null);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (cachedStaffCtx) {
      setBranches(cachedStaffCtx.branches);
      setStaffName(cachedStaffCtx.staffName);
      setStaffRole(cachedStaffCtx.staffRole);
      setPermissions(cachedStaffCtx.permissions);
      return;
    }

    let mounted = true;
    if (!inflightStaffCtx) {
      inflightStaffCtx = getCurrentStaffContextAction()
        .then((ctx) => {
          if (!ctx) return null;
          const r = ctx.profile?.roles as { name?: string } | null;
          const value: CachedStaffContext = {
            userId: ctx.user.id,
            branches: ctx.branches.map((b) => ({ id: b.id, name: b.name })),
            staffName: ctx.profile?.full_name ?? ctx.user.email,
            staffRole: r?.name ?? ctx.profile?.title ?? "Staff",
            permissions: ctx.permissions,
          };
          cachedStaffCtx = value;
          return value;
        })
        .catch(() => null)
        .finally(() => {
          inflightStaffCtx = null;
        });
    }

    inflightStaffCtx?.then((val) => {
      if (!mounted || !val) return;
      setBranches(val.branches);
      setStaffName(val.staffName);
      setStaffRole(val.staffRole);
      setPermissions(val.permissions);
    });

    return () => {
      mounted = false;
    };
  }, []);

  // Filter sidebar strictly by live role permissions
  const visibleGroups = useMemo(() => {
    if (!permissions) return NAV_GROUPS;
    return NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((item) => permissions.includes(item.requiredPerm)),
    })).filter((g) => g.items.length > 0);
  }, [permissions]);

  const firstAllowedHref = useMemo(() => {
    if (!permissions) return "/billing";
    return ALL_NAV_ITEMS.find((i) => permissions.includes(i.requiredPerm))?.href ?? "/login";
  }, [permissions]);

  // Enforce direct URL guard if user lacks permission for current route
  const activeRouteMeta = ALL_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const isDenied = Boolean(
    permissions && activeRouteMeta && !permissions.includes(activeRouteMeta.requiredPerm)
  );

  const initials = staffName
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const todayLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(new Date());

  const canBook = !permissions || permissions.includes("appointments.create");

  const renderNavContent = (onNavigate?: () => void) => (
    <>
      <div className="flex h-14 items-center px-4">
        <Link href={firstAllowedHref} onClick={onNavigate} className="focus:outline-none">
          <BrandMark />
        </Link>
      </div>

      <div className="px-3 pb-4 pt-2">
        <div className="relative">
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            className="w-full appearance-none rounded-xl border border-[#DCE0D8] bg-white/80 py-2 pl-3 pr-8 text-[12.5px] font-medium text-charcoal-ink shadow-sm backdrop-blur-sm hover:bg-white"
          >
            <option value="All Branches">All Branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.name}>
                {branch.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-muted-gray" />
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5">
        {visibleGroups.map((group) => (
          <div key={group.label}>
            <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-gray/80">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onNavigate}
                    className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                      isActive
                        ? "text-botanical-teal"
                        : "text-slate-gray hover:bg-white/60 hover:text-charcoal-ink"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: "spring", stiffness: 440, damping: 34 }}
                        className="absolute inset-0 rounded-xl bg-white shadow-[0_1px_3px_rgba(12,68,82,0.08)]"
                      />
                    )}
                    <Icon
                      className={`relative z-10 h-[16px] w-[16px] shrink-0 ${
                        isActive ? "text-botanical-teal" : "text-muted-gray"
                      }`}
                      strokeWidth={isActive ? 2 : 1.7}
                    />
                    <span className="relative z-10 truncate">{label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-4 space-y-2 px-2.5">
        <button
          type="button"
          onClick={toggleDockMode}
          className="hidden w-full items-center justify-between rounded-xl border border-hairline-border/80 bg-white/60 px-3 py-2 text-[11.5px] font-medium text-slate-gray transition-all hover:bg-white lg:flex"
        >
          <span className="flex items-center gap-2">
            <PanelBottom className="h-3.5 w-3.5 text-botanical-teal" />
            <span>Switch to Bottom Dock</span>
          </span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-xl border border-hairline-border/80 bg-white/60 px-3 py-2 text-[11.5px] font-medium text-slate-gray transition-all hover:bg-white"
        >
          <span className="flex items-center gap-2">
            {theme === "morning" ? (
              <Sun className="h-3.5 w-3.5 text-warm-brass" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[#D7B28E]" />
            )}
            <span>{theme === "morning" ? "Morning Travertine" : "Midnight Sanctuary"}</span>
          </span>
          <span className="rounded bg-soft-sage px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-botanical-teal">
            {theme === "morning" ? "Day" : "Night"}
          </span>
        </button>

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-white/75 p-2 shadow-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-botanical-teal font-display text-[11px] font-semibold text-white">
              {initials || "ST"}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[12px] font-semibold text-charcoal-ink">
                {staffName}
              </div>
              <div className="truncate text-[10.5px] font-medium text-muted-gray">
                {staffRole || "Loading..."}
              </div>
            </div>
          </div>
          <form
            action={signOutAction}
            onSubmit={() => {
              clearStaffContextCache();
            }}
          >
            <button
              type="submit"
              title="Sign out"
              className="rounded-lg p-1.5 text-muted-gray transition-colors hover:bg-warm-alabaster hover:text-error"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </>
  );

  return (
    <div className="aurora-canvas flex h-[100dvh] overflow-hidden p-0 lg:gap-3.5 lg:p-3.5">
      <BrandIntroOverlay />
      <LiquidAuroraCanvas />
      <div aria-hidden="true" className="film-grain" />

      {/* Desktop Frosted Spatial Glass Rail (hidden when Bottom Dock mode is active) */}
      {!hideSidebar && !dockMode && (
        <aside className="glass-rail relative z-10 hidden min-h-0 w-[240px] shrink-0 flex-col rounded-[28px] py-3 lg:flex">
          {renderNavContent()}
        </aside>
      )}

      {/* Mobile Hamburger Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="absolute inset-0 bg-botanical-deep/35 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320 }}
              className="relative z-10 flex h-full w-64 flex-col bg-[#ECEEE9] py-3 shadow-elevated"
            >
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-gray hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
              {renderNavContent(() => setMobileNavOpen(false))}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Frosted Spatial Glass Workspace Slab */}
      <div className="glass-slab relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:rounded-[28px]">
        {/* Scroll-linked champagne-brass progress hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 top-0 z-30 h-[2px] origin-left bg-gradient-to-r from-[#0C4452] via-[#1E9E7A] to-[#D7B28E]"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
        <header className="relative z-20 flex h-[64px] shrink-0 items-center justify-between gap-3 border-b border-hairline-border/60 bg-transparent px-4 backdrop-blur-md lg:px-7">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline-border bg-white text-slate-gray lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {dockMode && !hideSidebar && (
              <Link href={firstAllowedHref} className="hidden shrink-0 lg:flex">
                <BrandMark compact />
              </Link>
            )}

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex w-full max-w-sm items-center justify-between rounded-xl border border-hairline-border/90 bg-white/85 px-3.5 py-2 text-[12.5px] text-muted-gray shadow-[0_1px_2px_rgba(12,68,82,0.03)] transition-all hover:border-botanical-teal/35 hover:bg-white"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                <span>Search or jump...</span>
              </span>
              <kbd className="hidden rounded border border-hairline-border bg-warm-alabaster px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-gray sm:inline">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden text-[12px] font-medium text-muted-gray md:inline">
              {todayLabel}
            </span>
            {canBook && (
              <Link
                href="/appointments"
                className="btn-primary-luxury inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New Appointment</span>
              </Link>
            )}
            <button
              type="button"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-hairline-border bg-white/90 text-slate-gray transition-colors hover:bg-white"
            >
              <Bell className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main
          ref={mainRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const max = el.scrollHeight - el.clientHeight;
            setScrollProgress(max > 0 ? Math.min(1, el.scrollTop / max) : 0);
          }}
          className={`min-h-0 flex-1 overflow-y-auto p-5 lg:p-8 ${dockMode ? "pb-24" : ""}`}
        >
          {isDenied ? (
            <div className="mx-auto mt-16 max-w-md rounded-2xl border border-hairline-border bg-white p-8 text-center shadow-card">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-error-container text-error">
                <Lock className="h-5 w-5" />
              </div>
              <h1 className="font-serif text-[28px] text-charcoal-ink">Access Restricted</h1>
              <p className="mt-2 text-[13px] leading-relaxed text-slate-gray">
                Your role (<strong>{staffRole}</strong>) does not have permission to open{" "}
                <strong>{activeRouteMeta?.label}</strong>.
              </p>
              <Link
                href={firstAllowedHref}
                className="btn-primary-luxury mt-6 inline-flex items-center rounded-xl px-5 py-2.5 text-[13px] font-semibold"
              >
                Go to Allowed Workspace
              </Link>
            </div>
          ) : (
            <PageEnter>{children}</PageEnter>
          )}
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      {/* Floating Bottom Frosted Glass Dock — dead-center wrapper so Framer transform never offsets it */}
      <AnimatePresence>
        {dockMode && !hideSidebar && (
          <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 hidden justify-center lg:flex">
            <motion.nav
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="glass-slab pointer-events-auto flex items-center gap-1.5 rounded-full px-3 py-2"
            >
              {visibleGroups.flatMap((g) => g.items).map(({ href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    title={label}
                    className={`group relative flex h-10 w-10 items-center justify-center rounded-full transition-all duration-200 hover:scale-125 ${
                      active
                        ? "bg-botanical-teal text-white shadow-md"
                        : "text-slate-gray hover:bg-white/70 hover:text-botanical-teal"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.1 : 1.7} />
                  </Link>
                );
              })}
              <span className="mx-1 h-5 w-px bg-hairline-border" />
              <button
                type="button"
                onClick={toggleTheme}
                title="Toggle Theme"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-gray transition-transform hover:scale-110 hover:bg-white/70"
              >
                {theme === "morning" ? (
                  <Sun className="h-[17px] w-[17px] text-warm-brass" />
                ) : (
                  <Moon className="h-[17px] w-[17px] text-[#D7B28E]" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleDockMode}
                title="Switch to Sidebar Rail"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-gray transition-transform hover:scale-110 hover:bg-white/70"
              >
                <PanelLeft className="h-[17px] w-[17px]" />
              </button>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
