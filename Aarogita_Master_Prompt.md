# Clinic Management System — Architecture & Implementation Spec

> **System Directive for Antigravity:** You are tasked with architecting, building, and verifying a complete, production-grade, multi-branch Clinic Management System from start to finish. Do **not** build a simplified MVP or placeholder prototype. Implement full database migrations, Row-Level Security (RLS) policies, immutable audit triggers, shared TypeScript/Zod validation, responsive web workflows, native mobile screens, and branded PDF generation according to the exact specifications below.

---

## 1. Product Context & Hard Constraints

This system is built for a single healthcare/wellness brand operating across **multiple physical branches in India**. All architectural decisions must strictly respect the following domain rules:

* **Single Brand, Multi-Branch Tenancy:** Patient records are **global** across all branches (a patient visiting Branch B has full access to their history and active packages from Branch A). Appointments, consultation rooms, staff schedules, and GST invoice sequences are **branch-scoped**.
* **Adults-Only Patient Base:** Do not build minor, pediatric, or parent/guardian consent workflows.
* **No ABDM / ABHA Integration:** Do not include ABHA IDs, HFR/HPR fields, or FHIR R4 export pipelines.
* **Custom "Treatment Suggested" Documents (No Drug e-Rx):** Do not include NMC registration numbers, drug databases, Schedule H/H1/X flags, or drug-interaction checkers. Instead, practitioners author a richly formatted **"Treatment Suggested"** document using a block/rich-text editor, rendered into a custom-branded PDF with a single uploaded static signature image (JPG/PNG).
* **Pre-Calculated GST-Inclusive Pricing:** Every catalog item (Standalone Session or Multi-Session Package) explicitly stores `base_price`, `gst_amount`, and `total_price`. Do not perform reverse-percentage tax math at invoice time; snapshot the stored values directly onto invoice line items and split `gst_amount` 50/50 into CGST and SGST.
* **India DPDP Compliance:** Enforce unbundled patient consent tracking (`clinical_care` vs. `whatsapp_comms`), individual staff logins (no shared reception accounts), granular RBAC via Supabase RLS, and strictly append-only audit trails.
* **Zero AI/LLM Dependencies:** The application itself is 100% deterministic software. Playwright is used strictly as a headless Chromium HTML-to-PDF printer, and cron jobs (`pg_cron`) are used strictly for time-based appointment reminders.

---

## 2. Monorepo & Technology Stack

Initialize a **Turborepo** TypeScript monorepo so database types, Zod schemas, and business logic are shared seamlessly between the web platform and native mobile app.

```text
clinic-os/
├── apps/
│   ├── web/            # Next.js (App Router, TypeScript, Tailwind CSS)
│   │                   # Staff Portal, Consultation Workspace, Billing, Admin, Public Booking
│   └── mobile/         # Expo (React Native, TypeScript, NativeWind / Expo Router)
│                       # Native Patient Self-Service App (no WebViews)
├── packages/
│   ├── shared/         # Zod validation schemas, shared TypeScript types, date/currency utils
│   └── db/             # Supabase SQL migrations, RLS policies, triggers, generated DB types
└── supabase/
    └── functions/      # Edge Functions: PDF generation, WhatsApp/SMS/Email triggers, cron jobs
```

| Layer | Technology | Implementation Responsibility |
| :--- | :--- | :--- |
| **Web Application** | Next.js (App Router) + Tailwind CSS | Desktop/tablet clinical workspace, reception calendar, billing engine, RBAC/admin console, audit viewer, and public patient web portal. |
| **Mobile Application** | Expo (React Native) + Expo Router | True native mobile app for patient self-service: booking, rescheduling, viewing/downloading PDFs, tracking package credits, and managing consent. |
| **Database & Auth** | Supabase (PostgreSQL, Auth, Storage, Realtime) | Relational data store, JWT-based RBAC via RLS, private buckets for signatures/attachments/PDFs, and live queue/calendar updates. |
| **Rich-Text Editor** | TipTap (ProseMirror) | Powers the "Treatment Suggested" editor with headings, bold/italic/highlights, lists, checklists, tables, and `/` slash-command reusable templates. |
| **PDF Generation** | Headless Chromium / Playwright Worker | Renders branded HTML templates into pixel-accurate A4 PDFs for both Treatment Suggested documents and GST Tax Invoices, saving immutable copies to Supabase Storage. |
| **Communications** | WhatsApp Cloud API (or Interakt/AiSensy) + Resend/SMTP | Triggered via Supabase Edge Functions for booking confirmations, reminders, PDF delivery, and follow-up nudges. |

---

## 3. Supabase Database Schema & Security Architecture

Design all tables in PostgreSQL with UUID primary keys, `created_at` / `updated_at` timestamps, and strict foreign-key constraints. Enforce branch-level and role-level access via **Supabase Row-Level Security (RLS)** using custom JWT claims or helper SQL functions.

| Domain | Core Tables | Key Columns & Integrity Rules |
| :--- | :--- | :--- |
| **Org & Granular RBAC** | `branches`, `roles`, `permissions`, `role_permissions`, `staff_profiles`, `staff_branches` | `branches` stores name, address, phone, GSTIN, invoice prefix (e.g., `BR1/26-27/`), and operating hours. `permissions` uses granular keys (e.g., `billing.refund`, `consult.edit`, `audit.view`). `staff_branches` scopes each staff user to one, multiple, or all branches. |
| **Patient CRM (Global)** | `patients`, `patient_consents`, `patient_files` | `patients` has unique `phone`, full name, DOB/age, gender, email, allergies, baseline vitals, and intake notes. `patient_consents` logs timestamped boolean flags for `clinical_care` and `whatsapp_comms`. `patient_files` references Supabase Storage paths. |
| **Catalog & Packages** | `catalog_items`, `patient_packages` | `catalog_items` stores `type` (`standalone` \| `package`), `base_price`, `gst_amount`, `total_price`, `sac_code`, `total_sessions`, and `validity_days`. `patient_packages` tracks `total_sessions`, `used_sessions`, `expires_at`, and status. |
| **Scheduling** | `rooms`, `appointments` | Branch-scoped. `appointments` links `branch_id`, `patient_id`, `staff_id`, `room_id`, optional `patient_package_id`, `source` (`scheduled` \| `walk_in` \| `self_booked`), status enum (`booked`, `checked_in`, `in_consultation`, `completed`, `no_show`, `cancelled`), and cancellation reason. |
| **Clinical & Docs** | `consultations`, `treatment_plans`, `treatment_documents`, `doc_templates` | `consultations` stores chief complaint, vitals JSON, diagnosis, and private internal notes. `treatment_plans` tracks multi-session care protocols and session milestones. `treatment_documents` stores TipTap `content_json`, `content_html`, `signature_url`, locked status, and immutable `pdf_url`. |
| **Billing & Payments** | `invoices`, `invoice_items`, `payments`, `credit_notes` | `invoices` uses per-branch sequential numbering (max 16 chars per Indian GST Rule 46). `invoice_items` snapshots `base_price`, `cgst_amount`, `sgst_amount`, `gst_amount`, `total_price`, and `sac_code`. `payments` supports split/partial modes (`upi`, `card`, `cash`, `online`). Finalized invoices are immutable; refunds create `credit_notes`. |
| **Comms & Audit** | `comm_logs`, `audit_logs` | `comm_logs` tracks channel, template name, recipient, payload, and delivery status. `audit_logs` is populated automatically by PostgreSQL `AFTER INSERT/UPDATE/DELETE` triggers on all clinical, patient, and billing tables. Revoke `UPDATE` and `DELETE` on `audit_logs` at the DB role level. |

---

## 4. Detailed Module Specifications

### 4.1 Multi-Branch & Granular RBAC
* Build an Admin Console to create/edit branches, configure consultation rooms, upload the clinic logo and practitioner/clinic signature (JPG/PNG), and manage per-branch invoice serial counters.
* Implement a visual Role & Permission Matrix allowing Super Admins to create custom roles (e.g., Super Admin, Branch Manager, Practitioner, Receptionist, Accountant) and toggle permissions per resource and action (`view`, `create`, `edit`, `delete`, `refund`, `export`).
* Enforce branch isolation in both API handlers and Supabase RLS policies so a receptionist assigned only to Branch A cannot view Branch B's appointments or invoices, while still being able to search global patient profiles.

### 4.2 Patient CRM (Global, Adults-Only)
* Provide instant global search by phone number, full name, or patient ID with automatic duplicate-phone detection during registration.
* Build a unified Patient Profile displaying demographics, allergies, baseline vitals, active packages (with remaining session counts), past appointments across all branches, treatment plans, uploaded files, and billing history.
* Include a DPDP Consent tab recording explicit, timestamped toggles for **Clinical Care** and **WhatsApp/Marketing Communications**, with full history of consent changes.

### 4.3 Appointments & Scheduling
* Build a multi-branch calendar (Day, Week, Month views) filterable by branch, practitioner, and consultation room, supporting configurable slot durations and buffer times.
* Support both scheduled appointments and quick walk-in registration with live status transitions (`Booked` -> `Checked-In` -> `In-Consultation` -> `Completed` / `No-Show` / `Cancelled`) powered by Supabase Realtime.
* **Package-Linked Redemption:** When booking or checking in a patient with an active package, allow linking the appointment to `patient_package_id`. Marking the appointment as `Completed` must execute an atomic PostgreSQL transaction that increments `used_sessions` by 1 and prevents over-redemption.

### 4.4 Consultation Workspace & "Treatment Suggested" Editor
* Design a split-screen clinical workspace: the **left pane** displays patient summary, allergies, past visits, and active treatment plans; the **right pane** hosts live consultation charting.
* Include structured fields for Chief Complaint, Vitals/Observations, Diagnosis Notes, and **Private Internal Notes** (strictly hidden from patients and PDFs).
* Integrate **TipTap** for the **"Treatment Suggested"** section with full formatting controls: headings, bold/italic/underline/highlight, bullet & numbered lists, checklists, tables, and `/` slash-command reusable templates managed in `doc_templates`.
* **Branded PDF Generation:** Clicking "Finalize & Generate PDF" locks the document from silent edits, renders a branded HTML template (clinic logo/header, branch info, date, patient details, formatted TipTap HTML, and the uploaded static JPG/PNG signature at the bottom) to PDF, stores it in Supabase Storage, and makes it immediately available for printing or WhatsApp delivery.

### 4.5 Diagnosis & Multi-Session Treatment Plans
* Allow practitioners to create multi-visit care protocols linked to a patient's diagnosis (e.g., 6-session or 12-session plans).
* Track session-by-session progress notes, milestones, and before/after observations across visits, with a one-click prompt at the end of a consultation to schedule the next follow-up session.

### 4.6 Catalog, Packages & Billing Engine
* Provide a Catalog Manager for **Standalone Sessions** and **Multi-Session Packages**. Each item explicitly stores `base_price`, `gst_amount`, `total_price`, `sac_code`, and (for packages) `total_sessions` and `validity_days`.
* **1-Click Invoice Generation:** Reception selects one or more catalog items, applies an optional discount, and generates a finalized GST Tax Invoice PDF displaying branch GSTIN, sequential invoice number, itemized Base Price, CGST (50% of `gst_amount`), SGST (50% of `gst_amount`), and Total.
* Purchasing a package item automatically creates a `patient_packages` credit ledger row upon invoice finalization.
* Support single and split payments (`UPI`, `Card`, `Cash`, `Online`), partial payments with balance-due tracking, and formal **Credit Notes** for refunds/cancellations (never allow editing or deleting a finalized invoice).

### 4.7 Automated Communications
* Implement Supabase Edge Functions and scheduled cron jobs integrated with WhatsApp Cloud API (or Interakt/AiSensy) and Email/SMS, respecting each patient's `whatsapp_comms` consent flag.
* Automate four core triggers:
  1. Instant booking confirmation.
  2. Automated reminders at 24 hours and 2 hours before the slot.
  3. Instant delivery of finalized **Treatment Suggested PDF** and **GST Invoice PDF**.
  4. Follow-up and package-renewal nudges.
* Log every outbound message and webhook delivery status in `comm_logs`, visible inside the patient's profile.

### 4.8 Patient Self-Service (Next.js Web Portal & Expo Mobile App)
* Authenticate patients via OTP (Phone/Email) using Supabase Auth, linked directly to their global `patients` record.
* Provide identical core capabilities across both the Next.js web portal and the native Expo mobile app: browse branches and available slots to book/reschedule appointments, view/download all past "Treatment Suggested" PDFs and GST invoices, track live remaining package credits and treatment progress, and manage profile details and DPDP consent preferences.

### 4.9 Immutable Audit Trails & Security
* Attach PostgreSQL triggers to `patients`, `patient_consents`, `appointments`, `consultations`, `treatment_documents`, `invoices`, `payments`, and `credit_notes` to record actor ID, branch ID, action, old/new JSON diffs, and timestamp into `audit_logs`.
* Provide a read-only Audit Log Viewer in the Admin Console with filters by date range, staff member, branch, entity type, and action.

### 4.10 Executive Dashboard (Build Last)
* Implement as the final phase once all operational data flows are verified.
* Include branch-comparable analytics: daily/monthly revenue and collections by payment mode, pending dues, appointment volume, no-show/cancellation rates, practitioner utilization, package redemption rates, and new vs. returning patient trends.

---

## 5. Phased Execution Plan

Execute the build strictly in the following order. Complete database migrations, RLS policies, API routes, and UI verification for each phase before advancing to the next.

| Phase | Milestone | Deliverables & Verification Criteria |
| :--- | :--- | :--- |
| **Phase 1** | Foundation, Auth, RBAC & Audit | Turborepo setup, full Supabase SQL schema, RLS policies, audit triggers, branch manager, role/permission matrix, and staff authentication. |
| **Phase 2** | Patient CRM & Scheduling | Global adult patient registration, duplicate-phone check, DPDP consent ledger, file uploads, multi-branch calendar, walk-in flow, and Realtime status board. |
| **Phase 3** | Clinical Workspace & PDFs | Split-screen consultation view, TipTap "Treatment Suggested" editor with slash templates, multi-session treatment plans, signature upload, and branded PDF worker. |
| **Phase 4** | Catalog, Packages & Billing | Catalog CRUD (`base_price`, `gst_amount`, `total_price`), 1-click GST invoice PDF with sequential numbering, split/partial payments, credit notes, and atomic package session deduction. |
| **Phase 5** | Automated Communications | Supabase Edge Functions for WhatsApp/Email triggers, 24h/2h reminder crons, PDF delivery webhooks, and patient communication logs. |
| **Phase 6** | Patient Self-Service (Web + Expo) | Patient OTP auth, Next.js public booking/records portal, and native Expo mobile app sharing Zod schemas and Supabase types from `packages/shared` and `packages/db`. |
| **Phase 7** | Executive Dashboard (Final) | Branch-level revenue, payment-mode breakdown, no-show rates, practitioner utilization, package redemption, and retention analytics. |

---

## 6. Quality & Engineering Standards

* **Type Safety End-to-End:** Generate Supabase TypeScript types into `packages/db` and validate every API payload and form with Zod schemas from `packages/shared`.
* **Atomic Financial & Package Operations:** Wrap invoice finalization, package credit creation, and session credit deduction inside PostgreSQL RPC functions/transactions to prevent race conditions or double-deductions.
* **Private Storage by Default:** Store all patient files, signatures, Treatment Suggested PDFs, and GST Invoice PDFs in private Supabase Storage buckets, served only via short-lived signed URLs after RLS authorization.
* **Seed Data & Verification:** Provide a repeatable seed script creating 2 sample branches, default RBAC roles, sample standalone/package catalog items, and test staff accounts so every workflow can be tested end-to-end immediately after build.