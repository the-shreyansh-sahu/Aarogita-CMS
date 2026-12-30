-- ============================================================================
-- Aarogita Clinic OS — Migration 0001: Core Schema
-- Single Brand, Multi-Branch | Adults-Only | No ABDM/ABHA | No Drug e-Rx
-- Pre-Calculated GST-Inclusive Pricing | DPDP Unbundled Consents
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
CREATE TYPE catalog_item_type AS ENUM ('standalone', 'package');
CREATE TYPE appointment_source AS ENUM ('scheduled', 'walk_in', 'self_booked');
CREATE TYPE appointment_status AS ENUM (
  'booked',
  'checked_in',
  'in_consultation',
  'completed',
  'no_show',
  'cancelled'
);
CREATE TYPE package_status AS ENUM ('active', 'exhausted', 'expired', 'cancelled');
CREATE TYPE invoice_status AS ENUM ('draft', 'finalized', 'partially_paid', 'paid', 'refunded');
CREATE TYPE payment_mode AS ENUM ('upi', 'card', 'cash', 'online');
CREATE TYPE comm_channel AS ENUM ('whatsapp', 'sms', 'email');
CREATE TYPE comm_status AS ENUM ('queued', 'sent', 'delivered', 'read', 'failed');
CREATE TYPE patient_gender AS ENUM ('male', 'female', 'other', 'prefer_not_to_say');

-- ----------------------------------------------------------------------------
-- Helper: updated_at trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Org & Granular RBAC
-- ----------------------------------------------------------------------------
CREATE TABLE public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL CHECK (pincode ~ '^\d{6}$'),
  phone TEXT NOT NULL,
  email TEXT,
  gstin TEXT NOT NULL CHECK (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$'),
  invoice_prefix TEXT NOT NULL CHECK (char_length(invoice_prefix) BETWEEN 2 AND 12),
  next_invoice_serial INTEGER NOT NULL DEFAULT 1 CHECK (next_invoice_serial >= 1),
  slot_duration_mins INTEGER NOT NULL DEFAULT 30 CHECK (slot_duration_mins BETWEEN 10 AND 180),
  buffer_mins INTEGER NOT NULL DEFAULT 5 CHECK (buffer_mins BETWEEN 0 AND 60),
  operating_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  logo_url TEXT,
  default_signature_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.permissions (
  key TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.role_permissions (
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_key TEXT NOT NULL REFERENCES public.permissions(key) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_key)
);

CREATE TABLE public.staff_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  title TEXT,
  role_id UUID NOT NULL REFERENCES public.roles(id),
  all_branches BOOLEAN NOT NULL DEFAULT false,
  is_practitioner BOOLEAN NOT NULL DEFAULT false,
  signature_url TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.staff_branches (
  staff_user_id UUID NOT NULL REFERENCES public.staff_profiles(user_id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (staff_user_id, branch_id)
);

-- ----------------------------------------------------------------------------
-- 2. Patient CRM (Global, Adults-Only)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.patient_code_seq START 1;

CREATE TABLE public.patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_code TEXT NOT NULL UNIQUE DEFAULT (
    'AR-PAT-' || lpad(nextval('public.patient_code_seq')::text, 5, '0')
  ),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  home_branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT,
  dob DATE NOT NULL,
  gender patient_gender NOT NULL DEFAULT 'prefer_not_to_say',
  allergies TEXT,
  baseline_vitals JSONB NOT NULL DEFAULT '{}'::jsonb,
  intake_notes TEXT,
  blood_group TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enforce adults-only (>= 18) dynamically at insert/update time
CREATE OR REPLACE FUNCTION public.enforce_adult_patient()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF age(current_date, NEW.dob) < interval '18 years' THEN
    RAISE EXCEPTION 'Adults-only clinic: patient must be at least 18 years old.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_patients_adult_only
  BEFORE INSERT OR UPDATE OF dob ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.enforce_adult_patient();

CREATE INDEX idx_patients_phone ON public.patients(phone);
CREATE INDEX idx_patients_name_trgm ON public.patients USING gin (full_name gin_trgm_ops);

CREATE TABLE public.patient_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  clinical_care BOOLEAN NOT NULL DEFAULT false,
  whatsapp_comms BOOLEAN NOT NULL DEFAULT false,
  captured_via TEXT NOT NULL DEFAULT 'staff_portal',
  captured_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_patient_consents_patient ON public.patient_consents(patient_id, recorded_at DESC);

CREATE TABLE public.patient_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT,
  category TEXT NOT NULL DEFAULT 'report',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Catalog & Packages (Pre-Calculated GST-Inclusive Pricing)
-- ----------------------------------------------------------------------------
CREATE TABLE public.catalog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  type catalog_item_type NOT NULL,
  sac_code TEXT NOT NULL,
  base_price NUMERIC(12, 2) NOT NULL CHECK (base_price >= 0),
  gst_amount NUMERIC(12, 2) NOT NULL CHECK (gst_amount >= 0),
  total_price NUMERIC(12, 2) NOT NULL CHECK (total_price >= 0),
  total_sessions INTEGER NOT NULL DEFAULT 1 CHECK (total_sessions >= 1),
  validity_days INTEGER CHECK (validity_days IS NULL OR validity_days >= 1),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_catalog_gst_sum CHECK (abs((base_price + gst_amount) - total_price) < 0.01)
);

CREATE TABLE public.patient_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_items(id) ON DELETE RESTRICT,
  purchased_branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  invoice_item_id UUID,
  total_sessions INTEGER NOT NULL CHECK (total_sessions >= 1),
  used_sessions INTEGER NOT NULL DEFAULT 0 CHECK (used_sessions >= 0 AND used_sessions <= total_sessions),
  expires_at TIMESTAMPTZ,
  status package_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_patient_packages_patient ON public.patient_packages(patient_id, status);

-- ----------------------------------------------------------------------------
-- 4. Scheduling (Branch-Scoped)
-- ----------------------------------------------------------------------------
CREATE TABLE public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  floor_or_suite TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, name)
);

CREATE TABLE public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  staff_id UUID REFERENCES public.staff_profiles(user_id) ON DELETE SET NULL,
  room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
  patient_package_id UUID REFERENCES public.patient_packages(id) ON DELETE SET NULL,
  catalog_item_id UUID REFERENCES public.catalog_items(id) ON DELETE SET NULL,
  source appointment_source NOT NULL DEFAULT 'scheduled',
  status appointment_status NOT NULL DEFAULT 'booked',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  reason TEXT,
  cancellation_reason TEXT,
  rescheduled_from_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  package_redeemed BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX idx_appointments_branch_time ON public.appointments(branch_id, starts_at);
CREATE INDEX idx_appointments_patient ON public.appointments(patient_id, starts_at DESC);

-- ----------------------------------------------------------------------------
-- 5. Clinical Workspace, Treatment Plans & "Treatment Suggested" Docs
-- ----------------------------------------------------------------------------
CREATE TABLE public.doc_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slash_command TEXT NOT NULL UNIQUE,
  description TEXT,
  content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_html TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.consultations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  appointment_id UUID UNIQUE REFERENCES public.appointments(id) ON DELETE SET NULL,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  staff_id UUID REFERENCES public.staff_profiles(user_id) ON DELETE SET NULL,
  chief_complaint TEXT,
  vitals JSONB NOT NULL DEFAULT '{}'::jsonb,
  observations TEXT,
  diagnosis TEXT,
  private_internal_notes TEXT, -- Strictly hidden from patients and PDFs
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.treatment_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  patient_package_id UUID REFERENCES public.patient_packages(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  diagnosis_summary TEXT,
  total_sessions INTEGER NOT NULL CHECK (total_sessions >= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.treatment_plan_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  treatment_plan_id UUID NOT NULL REFERENCES public.treatment_plans(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  session_number INTEGER NOT NULL,
  milestone_title TEXT,
  progress_notes TEXT,
  before_after_notes TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (treatment_plan_id, session_number)
);

CREATE TABLE public.treatment_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID NOT NULL REFERENCES public.consultations(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  staff_id UUID REFERENCES public.staff_profiles(user_id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'Treatment Suggested',
  content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_html TEXT NOT NULL DEFAULT '',
  signature_url TEXT,
  is_locked BOOLEAN NOT NULL DEFAULT false,
  finalized_at TIMESTAMPTZ,
  pdf_url TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  supersedes_id UUID REFERENCES public.treatment_documents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Prevent editing locked Treatment Suggested documents
CREATE OR REPLACE FUNCTION public.prevent_locked_doc_edit()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.is_locked = true AND current_setting('app.allow_locked_doc_update', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Finalized Treatment Suggested documents are immutable. Create a new version instead.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_treatment_docs_immutable
  BEFORE UPDATE OR DELETE ON public.treatment_documents
  FOR EACH ROW EXECUTE FUNCTION public.prevent_locked_doc_edit();

-- ----------------------------------------------------------------------------
-- 6. Billing, GST Invoices, Payments & Credit Notes
-- ----------------------------------------------------------------------------
CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  invoice_number TEXT UNIQUE CHECK (invoice_number IS NULL OR char_length(invoice_number) <= 16),
  branch_gstin TEXT NOT NULL,
  subtotal_base NUMERIC(12, 2) NOT NULL DEFAULT 0,
  cgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  sgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  grand_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  paid_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  balance_due NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status invoice_status NOT NULL DEFAULT 'draft',
  is_finalized BOOLEAN NOT NULL DEFAULT false,
  finalized_at TIMESTAMPTZ,
  pdf_url TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  catalog_item_id UUID REFERENCES public.catalog_items(id) ON DELETE RESTRICT,
  item_name TEXT NOT NULL,
  item_type catalog_item_type NOT NULL,
  sac_code TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  base_price NUMERIC(12, 2) NOT NULL CHECK (base_price >= 0),
  cgst_amount NUMERIC(12, 2) NOT NULL CHECK (cgst_amount >= 0),
  sgst_amount NUMERIC(12, 2) NOT NULL CHECK (sgst_amount >= 0),
  gst_amount NUMERIC(12, 2) NOT NULL CHECK (gst_amount >= 0),
  total_price NUMERIC(12, 2) NOT NULL CHECK (total_price >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.patient_packages
  ADD CONSTRAINT fk_patient_packages_invoice_item
  FOREIGN KEY (invoice_item_id) REFERENCES public.invoice_items(id) ON DELETE SET NULL;

CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  mode payment_mode NOT NULL,
  reference_no TEXT,
  notes TEXT,
  received_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.credit_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  credit_note_number TEXT NOT NULL UNIQUE CHECK (char_length(credit_note_number) <= 16),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  issued_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Prevent editing or deleting finalized invoices (refunds must use credit_notes)
CREATE OR REPLACE FUNCTION public.prevent_finalized_invoice_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.is_finalized THEN
    RAISE EXCEPTION 'Finalized invoices cannot be deleted. Issue a Credit Note instead.';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_finalized THEN
    -- Allow payment status / balance updates & PDF URL attachment only
    IF NEW.invoice_number IS DISTINCT FROM OLD.invoice_number
       OR NEW.branch_id IS DISTINCT FROM OLD.branch_id
       OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
       OR NEW.subtotal_base IS DISTINCT FROM OLD.subtotal_base
       OR NEW.gst_total IS DISTINCT FROM OLD.gst_total
       OR NEW.grand_total IS DISTINCT FROM OLD.grand_total
       OR NEW.is_finalized IS DISTINCT FROM OLD.is_finalized THEN
      RAISE EXCEPTION 'Finalized invoice financial fields are immutable. Issue a Credit Note instead.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_invoices_immutable
  BEFORE UPDATE OR DELETE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.prevent_finalized_invoice_mutation();

-- ----------------------------------------------------------------------------
-- 7. Communications & Immutable Audit Logs
-- ----------------------------------------------------------------------------
CREATE TABLE public.comm_triggers (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  channels comm_channel[] NOT NULL DEFAULT ARRAY['whatsapp']::comm_channel[],
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.comm_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  channel comm_channel NOT NULL,
  template_name TEXT NOT NULL,
  recipient TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status comm_status NOT NULL DEFAULT 'queued',
  provider_message_id TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  branch_id UUID,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  old_data JSONB,
  new_data JSONB,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_recorded ON public.audit_logs(recorded_at DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_branch ON public.audit_logs(branch_id, recorded_at DESC);

-- Strictly append-only: revoke UPDATE/DELETE at DB role level + defensive trigger
REVOKE UPDATE, DELETE ON public.audit_logs FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is strictly append-only and cannot be modified or deleted.';
END;
$$;

CREATE TRIGGER trg_audit_logs_append_only
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Attach updated_at triggers
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'branches', 'roles', 'staff_profiles', 'patients', 'catalog_items',
    'patient_packages', 'rooms', 'appointments', 'doc_templates',
    'consultations', 'treatment_plans', 'treatment_plan_sessions',
    'treatment_documents', 'invoices'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl
    );
  END LOOP;
END;
$$;
