"use client";

import { useCallback, useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { formatDateTimeIN } from "@aarogita/shared";
import { AppShell } from "@/components/AppShell";
import { getAuditLogsAction } from "@/app/actions/admin";

interface AuditRow {
  id: string;
  actor_id: string | null;
  branch_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: "INSERT" | "UPDATE" | "DELETE";
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  recorded_at: string;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [staff, setStaff] = useState<Array<{ user_id: string; full_name: string }>>([]);
  const [branchFilter, setBranchFilter] = useState("all");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [selected, setSelected] = useState<AuditRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAuditLogsAction({
        branchId: branchFilter,
        entityType: moduleFilter,
        action: actionFilter,
      });
      const rows = res.logs as AuditRow[];
      setLogs(rows);
      setBranches(res.branches);
      setStaff(res.staff);
      setSelected(rows[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [branchFilter, moduleFilter, actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const branchName = (id: string | null) =>
    id ? branches.find((b) => b.id === id)?.name ?? id.slice(0, 8) : "Global";
  const staffName = (id: string | null) =>
    id ? staff.find((s) => s.user_id === id)?.full_name ?? id.slice(0, 8) : "System";

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-[32px] font-normal leading-none tracking-tight text-charcoal-ink">
            Activity & Audit Log
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-sage px-3 py-1 text-[11px] font-semibold text-botanical-teal">
            <Lock className="h-3 w-3" />
            Protected Activity Log
          </span>
        </div>

        {error && (
          <div className="rounded-lg border border-error/20 bg-error-container px-4 py-2.5 text-[13px] font-medium text-error-ink">
            {error}
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div className="flex flex-wrap gap-2.5">
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="rounded-lg border border-hairline-border bg-white px-3 py-2 text-[12px] font-medium text-charcoal-ink"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>

              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="rounded-lg border border-hairline-border bg-white px-3 py-2 text-[12px] font-medium text-charcoal-ink"
              >
                <option value="all">All Modules</option>
                {[
                  "patients",
                  "patient_consents",
                  "appointments",
                  "consultations",
                  "treatment_documents",
                  "invoices",
                  "payments",
                  "credit_notes",
                ].map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>

              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="rounded-lg border border-hairline-border bg-white px-3 py-2 text-[12px] font-medium text-charcoal-ink"
              >
                <option value="all">All Actions</option>
                <option value="INSERT">INSERT</option>
                <option value="UPDATE">UPDATE</option>
                <option value="DELETE">DELETE</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border border-hairline-border bg-white">
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-hairline-border bg-warm-alabaster/70 text-[12px] font-semibold text-slate-gray">
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Module</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-border text-[13px]">
                  {loading && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-gray">
                        Loading activity log...
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    logs.map((log) => (
                      <tr
                        key={log.id}
                        onClick={() => setSelected(log)}
                        className={`cursor-pointer transition-colors ${
                          selected?.id === log.id ? "bg-soft-sage/50" : "hover:bg-warm-alabaster"
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-gray">
                          {formatDateTimeIN(log.recorded_at)}
                        </td>
                        <td className="px-4 py-3 font-medium text-charcoal-ink">
                          {staffName(log.actor_id)}
                        </td>
                        <td className="px-4 py-3 text-slate-gray">
                          {branchName(log.branch_id)}
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] text-charcoal-ink">
                          {log.entity_type}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded bg-info-container px-2 py-0.5 font-mono text-[11px] font-semibold text-info-ink">
                            {log.action}
                          </span>
                        </td>
                      </tr>
                    ))}
                  {!loading && logs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-gray">
                        No activity recorded yet. Changes to patients, appointments, and billing
                        will appear here automatically.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-hairline-border bg-white p-5 lg:col-span-4">
            <h2 className="font-display text-[15px] font-semibold text-charcoal-ink">
              Audit Event Diff
            </h2>
            {selected ? (
              <>
                <p className="mt-0.5 font-mono text-[11px] text-muted-gray">
                  {selected.entity_type} · {formatDateTimeIN(selected.recorded_at)}
                </p>
                <div className="mt-4 space-y-4">
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-error">
                      Before (JSON)
                    </div>
                    <pre className="max-h-64 overflow-auto rounded-lg bg-error-container/50 p-3 font-mono text-[11px] leading-relaxed text-error-ink">
                      {JSON.stringify(selected.old_data, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-success">
                      After (JSON)
                    </div>
                    <pre className="max-h-64 overflow-auto rounded-lg bg-success-container/50 p-3 font-mono text-[11px] leading-relaxed text-success-ink">
                      {JSON.stringify(selected.new_data, null, 2)}
                    </pre>
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-3 text-[13px] text-muted-gray">Select an audit event to inspect.</p>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
