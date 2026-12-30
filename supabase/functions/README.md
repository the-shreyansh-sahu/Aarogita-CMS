# Supabase Edge Functions

Edge Functions will be implemented in Phases 3 & 5:
- **Phase 3:** `generate-pdf` (Headless Chromium / Playwright worker for Treatment Suggested & GST Invoice A4 PDFs)
- **Phase 5:** `send-comms` (WhatsApp Cloud API / Email triggers respecting `whatsapp_comms` consent) and `reminder-cron` (24h & 2h appointment reminders via `pg_cron`)
