// Supabase Edge Function: send-comms
// Dispatches WhatsApp Cloud API / Resend Email notifications while strictly
// enforcing the patient's latest DPDP whatsapp_comms consent flag.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

interface SendCommsPayload {
  patient_id: string;
  branch_id?: string | null;
  channel: "whatsapp" | "sms" | "email";
  template_name: string;
  recipient: string;
  subject?: string;
  body: string;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const payload = (await req.json()) as SendCommsPayload;

  // Enforce DPDP consent check for WhatsApp/SMS communications
  if (payload.channel === "whatsapp" || payload.channel === "sms") {
    const { data: latestConsent } = await supabase
      .from("patient_consents")
      .select("whatsapp_comms")
      .eq("patient_id", payload.patient_id)
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!latestConsent?.whatsapp_comms) {
      await supabase.from("comm_logs").insert({
        branch_id: payload.branch_id ?? null,
        patient_id: payload.patient_id,
        channel: payload.channel,
        template_name: payload.template_name,
        recipient: payload.recipient,
        payload,
        status: "failed",
        error_message: "Blocked: DPDP whatsapp_comms consent not granted.",
      });
      return Response.json(
        { ok: false, error: "DPDP consent not granted" },
        { status: 403 }
      );
    }
  }

  let status: "sent" | "queued" | "failed" = "queued";
  let providerMessageId: string | null = null;
  let errorMessage: string | null = null;

  try {
    if (payload.channel === "whatsapp") {
      const token = Deno.env.get("WHATSAPP_CLOUD_API_TOKEN");
      const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
      if (token && phoneId) {
        const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: payload.recipient.replace(/^\+/, ""),
            type: "text",
            text: { body: payload.body },
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(JSON.stringify(json));
        status = "sent";
        providerMessageId = json.messages?.[0]?.id ?? null;
      }
    } else if (payload.channel === "email") {
      const resendKey = Deno.env.get("RESEND_API_KEY");
      const from = Deno.env.get("EMAIL_FROM") ?? "no-reply@aarogita.in";
      if (resendKey) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [payload.recipient],
            subject: payload.subject ?? payload.template_name,
            html: payload.body,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(JSON.stringify(json));
        status = "sent";
        providerMessageId = json.id ?? null;
      }
    }
  } catch (err) {
    status = "failed";
    errorMessage = err instanceof Error ? err.message : "Delivery error";
  }

  await supabase.from("comm_logs").insert({
    branch_id: payload.branch_id ?? null,
    patient_id: payload.patient_id,
    channel: payload.channel,
    template_name: payload.template_name,
    recipient: payload.recipient,
    payload,
    status,
    provider_message_id: providerMessageId,
    error_message: errorMessage,
    sent_at: status === "sent" ? new Date().toISOString() : null,
  });

  return Response.json({ ok: status !== "failed", status, providerMessageId, errorMessage });
});
