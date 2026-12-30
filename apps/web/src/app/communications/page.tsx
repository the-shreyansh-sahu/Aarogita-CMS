"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { formatDateTimeIN } from "@aarogita/shared";
import { AppShell } from "@/components/AppShell";
import { TableSkeleton } from "@/components/ui/Skeleton";
import {
  getCommunicationsBootstrapAction,
  retryCommLogAction,
  toggleCommTriggerAction,
} from "@/app/actions/communications";

interface TriggerRow {
  key: string;
  name: string;
  description: string | null;
  channels: string[];
  is_enabled: boolean;
}

interface CommLogRow {
  id: string;
  channel: string;
  template_name: string;
  recipient: string;
  status: "queued" | "sent" | "delivered" | "read" | "failed";
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
  patients?: { full_name?: string; phone?: string } | null;
  branches?: { name?: string } | null;
}

const STATUS_BADGE: Record<CommLogRow["status"], string> = {
  queued: "bg-surface-variant text-slate-gray",
  sent: "bg-info-container text-info-ink",
  delivered: "bg-soft-sage text-botanical-teal",
  read: "bg-success-container text-success-ink",
  failed: "bg-error-container text-error-ink",
};

export default function CommunicationsPage() {
  const [triggers, setTriggers] = useState<TriggerRow[]>([]);
  const [logs, setLogs] = useState<CommLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getCommunicationsBootstrapAction();
      setTriggers(data.triggers as TriggerRow[]);
      setLogs(data.logs as CommLogRow[]);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load communications.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleToggle = async (trigger: TriggerRow) => {
    const nextVal = !trigger.is_enabled;
    setTriggers((prev) =>
      prev.map((t) => (t.key === trigger.key ? { ...t, is_enabled: nextVal } : t))
    );
    const res = await toggleCommTriggerAction(trigger.key, nextVal);
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      await loadData();
    }
  };

  const handleRetry = async (logId: string) => {
    const res = await retryCommLogAction(logId);
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error });
      return;
    }
    setFeedback({ type: "ok", text: "Message re-queued for delivery." });
    await loadData();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[32px] font-normal leading-none tracking-tight text-charcoal-ink">
              Communications
            </h1>
            <p className="mt-1 text-[13px] text-slate-gray">
              Automated appointment reminders and document delivery for patients who have opted
              in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-border bg-white px-3.5 py-2 text-[13px] font-medium hover:bg-warm-alabaster"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh Logs
          </button>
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

        {loading ? (
          <TableSkeleton rows={4} cols={4} />
        ) : (
          <>
            {/* Trigger Toggle Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {triggers.map((t) => (
                <div
                  key={t.key}
                  className="flex flex-col justify-between rounded-xl border border-hairline-border bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[14px] font-semibold text-charcoal-ink">
                        {t.name}
                      </h2>
                      <p className="mt-1 text-[12px] text-slate-gray">
                        {t.description ?? "Automated trigger"}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={t.is_enabled}
                      onChange={() => void handleToggle(t)}
                      className="mt-1 h-4 w-4 rounded border-hairline-border text-botanical-teal focus:ring-botanical-teal"
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {t.channels.map((ch) => (
                      <span
                        key={ch}
                        className="rounded bg-soft-sage px-2 py-0.5 text-[10px] font-semibold uppercase text-botanical-teal"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Delivery Logs Table */}
            <div className="overflow-x-auto rounded-xl border border-hairline-border bg-white">
              <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-hairline-border bg-warm-alabaster/70 text-[12px] font-semibold text-slate-gray">
                    <th className="px-4 py-3">Patient / Recipient</th>
                    <th className="px-4 py-3">Template</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-border">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-warm-alabaster/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-charcoal-ink">
                          {log.patients?.full_name ?? "—"}
                        </div>
                        <div className="font-mono text-[11px] text-muted-gray">
                          {log.recipient}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px]">{log.template_name}</td>
                      <td className="px-4 py-3 uppercase text-[11px] font-semibold text-slate-gray">
                        {log.channel}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-gray">
                        {formatDateTimeIN(log.sent_at ?? log.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${STATUS_BADGE[log.status]}`}
                          >
                            {log.status}
                          </span>
                          {log.status === "failed" && (
                            <button
                              type="button"
                              onClick={() => void handleRetry(log.id)}
                              className="text-[11px] font-semibold text-botanical-teal underline"
                            >
                              Retry
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-gray">
                        No messages sent yet. Once WhatsApp or email delivery is connected,
                        sent reminders and documents will appear here.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
