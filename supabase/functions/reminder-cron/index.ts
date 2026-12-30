// Supabase Edge Function: reminder-cron
// Triggered by pg_cron to queue 24h and 2h appointment reminders for patients
// with active DPDP whatsapp_comms consent.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async () => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const now = Date.now();
  const windows = [
    { key: "reminder_24h", label: "24h Reminder", startMs: 23.5 * 3600_000, endMs: 24.5 * 3600_000 },
    { key: "reminder_2h", label: "2h Reminder", startMs: 1.5 * 3600_000, endMs: 2.5 * 3600_000 },
  ];

  let queuedCount = 0;

  for (const win of windows) {
    const { data: trigger } = await supabase
      .from("comm_triggers")
      .select("is_enabled")
      .eq("key", win.key)
      .maybeSingle();

    if (!trigger?.is_enabled) continue;

    const fromIso = new Date(now + win.startMs).toISOString();
    const toIso = new Date(now + win.endMs).toISOString();

    const { data: appts } = await supabase
      .from("appointments")
      .select("id, branch_id, patient_id, starts_at, patients(full_name, phone)")
      .eq("status", "booked")
      .gte("starts_at", fromIso)
      .lte("starts_at", toIso);

    for (const appt of appts ?? []) {
      const patient = appt.patients as { full_name?: string; phone?: string } | null;
      if (!patient?.phone) continue;

      const { data: consent } = await supabase
        .from("patient_consents")
        .select("whatsapp_comms")
        .eq("patient_id", appt.patient_id)
        .order("recorded_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!consent?.whatsapp_comms) continue;

      await supabase.from("comm_logs").insert({
        branch_id: appt.branch_id,
        patient_id: appt.patient_id,
        channel: "whatsapp",
        template_name: win.key,
        recipient: patient.phone,
        payload: { appointment_id: appt.id, starts_at: appt.starts_at, label: win.label },
        status: "queued",
      });
      queuedCount++;
    }
  }

  return Response.json({ ok: true, queuedCount });
});
