-- ============================================================================
-- Aarogita Clinic OS — Migration 0002: Audit Triggers, Atomic RPCs & RLS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Automatic Immutable Audit Trigger Function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_audit_event()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor UUID;
  v_branch UUID;
  v_entity_id UUID;
  v_old JSONB;
  v_new JSONB;
BEGIN
  v_actor := auth.uid();

  IF TG_OP = 'INSERT' THEN
    v_new := to_jsonb(NEW);
    v_entity_id := NULLIF(v_new ->> 'id', '')::UUID;
    v_branch := NULLIF(v_new ->> 'branch_id', '')::UUID;
  ELSIF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    v_entity_id := NULLIF(v_new ->> 'id', '')::UUID;
    v_branch := COALESCE(NULLIF(v_new ->> 'branch_id', '')::UUID, NULLIF(v_old ->> 'branch_id', '')::UUID);
  ELSIF TG_OP = 'DELETE' THEN
    v_old := to_jsonb(OLD);
    v_entity_id := NULLIF(v_old ->> 'id', '')::UUID;
    v_branch := NULLIF(v_old ->> 'branch_id', '')::UUID;
  END IF;

  INSERT INTO public.audit_logs (
    actor_id, branch_id, entity_type, entity_id, action, old_data, new_data
  ) VALUES (
    v_actor, v_branch, TG_TABLE_NAME, v_entity_id, TG_OP, v_old, v_new
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Attach audit triggers to all required clinical, patient & billing tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'patients',
    'patient_consents',
    'appointments',
    'consultations',
    'treatment_documents',
    'invoices',
    'payments',
    'credit_notes'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();',
      tbl, tbl
    );
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. RLS Helper Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.staff_profiles sp
    WHERE sp.user_id = auth.uid() AND sp.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_key TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_profiles sp
    JOIN public.role_permissions rp ON rp.role_id = sp.role_id
    WHERE sp.user_id = auth.uid()
      AND sp.is_active = true
      AND rp.permission_key = p_key
  );
$$;

CREATE OR REPLACE FUNCTION public.has_branch_access(p_branch_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_profiles sp
    WHERE sp.user_id = auth.uid()
      AND sp.is_active = true
      AND (
        sp.all_branches = true
        OR EXISTS (
          SELECT 1 FROM public.staff_branches sb
          WHERE sb.staff_user_id = sp.user_id AND sb.branch_id = p_branch_id
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.current_patient_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id FROM public.patients p WHERE p.auth_user_id = auth.uid() LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 3. Atomic RPC Functions (Financial & Package Integrity)
-- ----------------------------------------------------------------------------

-- Atomically complete an appointment & redeem 1 linked package session
CREATE OR REPLACE FUNCTION public.complete_appointment_with_redemption(p_appointment_id UUID)
RETURNS public.appointments
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_appt public.appointments;
  v_pkg public.patient_packages;
BEGIN
  SELECT * INTO v_appt
  FROM public.appointments
  WHERE id = p_appointment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  IF NOT public.has_branch_access(v_appt.branch_id) THEN
    RAISE EXCEPTION 'Access denied for this branch';
  END IF;

  IF v_appt.patient_package_id IS NOT NULL AND v_appt.package_redeemed = false THEN
    SELECT * INTO v_pkg
    FROM public.patient_packages
    WHERE id = v_appt.patient_package_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Linked patient package not found';
    END IF;

    IF v_pkg.status <> 'active' THEN
      RAISE EXCEPTION 'Linked patient package is not active (status: %)', v_pkg.status;
    END IF;

    IF v_pkg.expires_at IS NOT NULL AND v_pkg.expires_at < now() THEN
      UPDATE public.patient_packages SET status = 'expired' WHERE id = v_pkg.id;
      RAISE EXCEPTION 'Linked patient package has expired';
    END IF;

    IF v_pkg.used_sessions >= v_pkg.total_sessions THEN
      RAISE EXCEPTION 'No remaining sessions in this package (over-redemption blocked)';
    END IF;

    UPDATE public.patient_packages
    SET
      used_sessions = used_sessions + 1,
      status = CASE WHEN used_sessions + 1 >= total_sessions THEN 'exhausted'::package_status ELSE 'active'::package_status END
    WHERE id = v_pkg.id;
  END IF;

  UPDATE public.appointments
  SET
    status = 'completed',
    package_redeemed = CASE WHEN patient_package_id IS NOT NULL THEN true ELSE package_redeemed END
  WHERE id = p_appointment_id
  RETURNING * INTO v_appt;

  RETURN v_appt;
END;
$$;

-- Atomically finalize a draft invoice, assign GST Rule 46 sequential number & issue package credits
CREATE OR REPLACE FUNCTION public.finalize_invoice(p_invoice_id UUID)
RETURNS public.invoices
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inv public.invoices;
  v_branch public.branches;
  v_serial INTEGER;
  v_inv_no TEXT;
  v_item RECORD;
  v_cat public.catalog_items;
  v_sub NUMERIC(12,2) := 0;
  v_cgst NUMERIC(12,2) := 0;
  v_sgst NUMERIC(12,2) := 0;
  v_gst NUMERIC(12,2) := 0;
  v_total NUMERIC(12,2) := 0;
  v_paid NUMERIC(12,2) := 0;
BEGIN
  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_inv.is_finalized THEN RAISE EXCEPTION 'Invoice is already finalized'; END IF;
  IF NOT public.has_branch_access(v_inv.branch_id) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF NOT public.has_permission('billing.create') THEN RAISE EXCEPTION 'Permission billing.create required'; END IF;

  -- Lock branch row for strict sequential GST invoice counter
  SELECT * INTO v_branch FROM public.branches WHERE id = v_inv.branch_id FOR UPDATE;
  v_serial := v_branch.next_invoice_serial;
  v_inv_no := left(
    upper(v_branch.invoice_prefix) || lpad(v_serial::text, greatest(1, least(4, 16 - char_length(v_branch.invoice_prefix))), '0'),
    16
  );

  UPDATE public.branches SET next_invoice_serial = next_invoice_serial + 1 WHERE id = v_branch.id;

  -- Aggregate snapshotted line items (never performs reverse GST math)
  SELECT
    COALESCE(SUM(base_price * quantity), 0),
    COALESCE(SUM(cgst_amount * quantity), 0),
    COALESCE(SUM(sgst_amount * quantity), 0),
    COALESCE(SUM(gst_amount * quantity), 0),
    COALESCE(SUM(total_price * quantity), 0)
  INTO v_sub, v_cgst, v_sgst, v_gst, v_total
  FROM public.invoice_items
  WHERE invoice_id = p_invoice_id;

  SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM public.payments WHERE invoice_id = p_invoice_id;

  UPDATE public.invoices
  SET
    invoice_number = v_inv_no,
    branch_gstin = v_branch.gstin,
    subtotal_base = v_sub,
    cgst_total = v_cgst,
    sgst_total = v_sgst,
    gst_total = v_gst,
    grand_total = greatest(0, v_total - v_inv.discount_amount),
    paid_total = v_paid,
    balance_due = greatest(0, (v_total - v_inv.discount_amount) - v_paid),
    status = CASE
      WHEN v_paid >= greatest(0, v_total - v_inv.discount_amount) AND v_total > 0 THEN 'paid'::invoice_status
      WHEN v_paid > 0 THEN 'partially_paid'::invoice_status
      ELSE 'finalized'::invoice_status
    END,
    is_finalized = true,
    finalized_at = now()
  WHERE id = p_invoice_id
  RETURNING * INTO v_inv;

  -- Automatically create patient_packages credit rows for purchased package items
  FOR v_item IN
    SELECT * FROM public.invoice_items WHERE invoice_id = p_invoice_id AND item_type = 'package'
  LOOP
    SELECT * INTO v_cat FROM public.catalog_items WHERE id = v_item.catalog_item_id;
    IF FOUND THEN
      FOR i IN 1..v_item.quantity LOOP
        INSERT INTO public.patient_packages (
          patient_id, catalog_item_id, purchased_branch_id, invoice_item_id,
          total_sessions, used_sessions, expires_at, status
        ) VALUES (
          v_inv.patient_id,
          v_cat.id,
          v_inv.branch_id,
          v_item.id,
          v_cat.total_sessions,
          0,
          CASE WHEN v_cat.validity_days IS NOT NULL THEN now() + (v_cat.validity_days || ' days')::interval ELSE NULL END,
          'active'
        );
      END LOOP;
    END IF;
  END LOOP;

  RETURN v_inv;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Enable Row-Level Security (RLS) on All Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doc_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treatment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treatment_plan_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treatment_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comm_triggers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comm_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Org & RBAC Policies
CREATE POLICY branches_select ON public.branches FOR SELECT USING (
  is_active = true OR public.has_permission('branches.view')
);
CREATE POLICY branches_insert ON public.branches FOR INSERT WITH CHECK (public.has_permission('branches.create'));
CREATE POLICY branches_update ON public.branches FOR UPDATE USING (public.has_permission('branches.edit'));

CREATE POLICY roles_select ON public.roles FOR SELECT USING (public.is_active_staff());
CREATE POLICY roles_manage ON public.roles FOR ALL USING (public.has_permission('roles.manage'));

CREATE POLICY permissions_select ON public.permissions FOR SELECT USING (public.is_active_staff());
CREATE POLICY role_permissions_select ON public.role_permissions FOR SELECT USING (public.is_active_staff());
CREATE POLICY role_permissions_manage ON public.role_permissions FOR ALL USING (public.has_permission('roles.manage'));

CREATE POLICY staff_profiles_select ON public.staff_profiles FOR SELECT USING (
  user_id = auth.uid() OR public.has_permission('staff.view') OR public.is_active_staff()
);
CREATE POLICY staff_profiles_insert ON public.staff_profiles FOR INSERT WITH CHECK (public.has_permission('staff.create'));
CREATE POLICY staff_profiles_update ON public.staff_profiles FOR UPDATE USING (
  user_id = auth.uid() OR public.has_permission('staff.edit')
);

CREATE POLICY staff_branches_select ON public.staff_branches FOR SELECT USING (
  staff_user_id = auth.uid() OR public.has_permission('staff.view')
);
CREATE POLICY staff_branches_manage ON public.staff_branches FOR ALL USING (public.has_permission('staff.edit'));

-- Patient CRM (GLOBAL across branches for authorized staff; self-access for patient)
CREATE POLICY patients_select ON public.patients FOR SELECT USING (
  public.has_permission('patients.view') OR auth_user_id = auth.uid()
);
CREATE POLICY patients_insert ON public.patients FOR INSERT WITH CHECK (
  public.has_permission('patients.create') OR auth_user_id = auth.uid()
);
CREATE POLICY patients_update ON public.patients FOR UPDATE USING (
  public.has_permission('patients.edit') OR auth_user_id = auth.uid()
);

CREATE POLICY patient_consents_select ON public.patient_consents FOR SELECT USING (
  public.has_permission('patients.view') OR patient_id = public.current_patient_id()
);
CREATE POLICY patient_consents_insert ON public.patient_consents FOR INSERT WITH CHECK (
  public.has_permission('patients.edit') OR public.has_permission('patients.create') OR patient_id = public.current_patient_id()
);

CREATE POLICY patient_files_select ON public.patient_files FOR SELECT USING (
  public.has_permission('patients.view') OR patient_id = public.current_patient_id()
);
CREATE POLICY patient_files_insert ON public.patient_files FOR INSERT WITH CHECK (
  public.has_permission('patients.edit')
);

-- Catalog (Global) & Packages (Global view for patient across branches)
CREATE POLICY catalog_select ON public.catalog_items FOR SELECT USING (
  is_active = true OR public.has_permission('catalog.view')
);
CREATE POLICY catalog_manage ON public.catalog_items FOR ALL USING (
  public.has_permission('catalog.create') OR public.has_permission('catalog.edit')
);

CREATE POLICY patient_packages_select ON public.patient_packages FOR SELECT USING (
  public.has_permission('patients.view') OR public.has_permission('billing.view') OR patient_id = public.current_patient_id()
);
CREATE POLICY patient_packages_manage ON public.patient_packages FOR ALL USING (
  public.has_permission('billing.create')
);

-- Branch-Scoped Scheduling
CREATE POLICY rooms_select ON public.rooms FOR SELECT USING (
  public.has_branch_access(branch_id) OR public.has_permission('branches.view')
);
CREATE POLICY rooms_manage ON public.rooms FOR ALL USING (public.has_permission('branches.edit'));

CREATE POLICY appointments_select ON public.appointments FOR SELECT USING (
  (public.has_permission('appointments.view') AND public.has_branch_access(branch_id))
  OR patient_id = public.current_patient_id()
);
CREATE POLICY appointments_insert ON public.appointments FOR INSERT WITH CHECK (
  (public.has_permission('appointments.create') AND public.has_branch_access(branch_id))
  OR patient_id = public.current_patient_id()
);
CREATE POLICY appointments_update ON public.appointments FOR UPDATE USING (
  (public.has_permission('appointments.edit') AND public.has_branch_access(branch_id))
  OR patient_id = public.current_patient_id()
);

-- Clinical Workspace & Docs (Branch-Scoped for staff; locked PDFs visible to patient)
CREATE POLICY doc_templates_select ON public.doc_templates FOR SELECT USING (public.is_active_staff());
CREATE POLICY doc_templates_manage ON public.doc_templates FOR ALL USING (public.has_permission('consult.edit'));

CREATE POLICY consultations_select ON public.consultations FOR SELECT USING (
  public.has_permission('consult.view') AND public.has_branch_access(branch_id)
);
CREATE POLICY consultations_insert ON public.consultations FOR INSERT WITH CHECK (
  public.has_permission('consult.create') AND public.has_branch_access(branch_id)
);
CREATE POLICY consultations_update ON public.consultations FOR UPDATE USING (
  public.has_permission('consult.edit') AND public.has_branch_access(branch_id)
);

CREATE POLICY treatment_plans_select ON public.treatment_plans FOR SELECT USING (
  public.has_permission('plans.view') OR patient_id = public.current_patient_id()
);
CREATE POLICY treatment_plans_manage ON public.treatment_plans FOR ALL USING (
  public.has_permission('plans.create') OR public.has_permission('plans.edit')
);

CREATE POLICY treatment_plan_sessions_select ON public.treatment_plan_sessions FOR SELECT USING (
  public.has_permission('plans.view') OR EXISTS (
    SELECT 1 FROM public.treatment_plans tp
    WHERE tp.id = treatment_plan_id AND tp.patient_id = public.current_patient_id()
  )
);
CREATE POLICY treatment_plan_sessions_manage ON public.treatment_plan_sessions FOR ALL USING (
  public.has_permission('plans.edit')
);

CREATE POLICY treatment_docs_select ON public.treatment_documents FOR SELECT USING (
  (public.has_permission('consult.view') AND public.has_branch_access(branch_id))
  OR (is_locked = true AND patient_id = public.current_patient_id())
);
CREATE POLICY treatment_docs_insert ON public.treatment_documents FOR INSERT WITH CHECK (
  public.has_permission('consult.create') AND public.has_branch_access(branch_id)
);
CREATE POLICY treatment_docs_update ON public.treatment_documents FOR UPDATE USING (
  public.has_permission('consult.edit') AND public.has_branch_access(branch_id)
);

-- Branch-Scoped Billing & Payments
CREATE POLICY invoices_select ON public.invoices FOR SELECT USING (
  (public.has_permission('billing.view') AND public.has_branch_access(branch_id))
  OR (is_finalized = true AND patient_id = public.current_patient_id())
);
CREATE POLICY invoices_insert ON public.invoices FOR INSERT WITH CHECK (
  public.has_permission('billing.create') AND public.has_branch_access(branch_id)
);
CREATE POLICY invoices_update ON public.invoices FOR UPDATE USING (
  public.has_permission('billing.edit') AND public.has_branch_access(branch_id)
);

CREATE POLICY invoice_items_select ON public.invoice_items FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.invoices i
    WHERE i.id = invoice_id AND (
      (public.has_permission('billing.view') AND public.has_branch_access(i.branch_id))
      OR (i.is_finalized = true AND i.patient_id = public.current_patient_id())
    )
  )
);
CREATE POLICY invoice_items_manage ON public.invoice_items FOR ALL USING (
  EXISTS (
    SELECT 1 FROM public.invoices i
    WHERE i.id = invoice_id AND i.is_finalized = false
      AND public.has_permission('billing.create') AND public.has_branch_access(i.branch_id)
  )
);

CREATE POLICY payments_select ON public.payments FOR SELECT USING (
  public.has_permission('billing.view') AND public.has_branch_access(branch_id)
);
CREATE POLICY payments_insert ON public.payments FOR INSERT WITH CHECK (
  public.has_permission('billing.create') AND public.has_branch_access(branch_id)
);

CREATE POLICY credit_notes_select ON public.credit_notes FOR SELECT USING (
  public.has_permission('billing.view') AND public.has_branch_access(branch_id)
);
CREATE POLICY credit_notes_insert ON public.credit_notes FOR INSERT WITH CHECK (
  public.has_permission('billing.refund') AND public.has_branch_access(branch_id)
);

-- Comms & Immutable Audit Logs
CREATE POLICY comm_triggers_select ON public.comm_triggers FOR SELECT USING (public.has_permission('comms.view'));
CREATE POLICY comm_triggers_update ON public.comm_triggers FOR UPDATE USING (public.has_permission('comms.edit'));

CREATE POLICY comm_logs_select ON public.comm_logs FOR SELECT USING (
  public.has_permission('comms.view') AND (branch_id IS NULL OR public.has_branch_access(branch_id))
);

CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT USING (
  public.has_permission('audit.view') AND (branch_id IS NULL OR public.has_branch_access(branch_id))
);
-- No INSERT/UPDATE/DELETE policies for users: populated strictly by SECURITY DEFINER triggers.

-- ----------------------------------------------------------------------------
-- 5. Private Storage Buckets (Served via short-lived signed URLs)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('brand-assets', 'brand-assets', false),
  ('signatures', 'signatures', false),
  ('patient-files', 'patient-files', false),
  ('treatment-pdfs', 'treatment-pdfs', false),
  ('invoice-pdfs', 'invoice-pdfs', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY storage_staff_read ON storage.objects FOR SELECT USING (
  public.is_active_staff() AND bucket_id IN ('brand-assets', 'signatures', 'patient-files', 'treatment-pdfs', 'invoice-pdfs')
);

CREATE POLICY storage_admin_write ON storage.objects FOR INSERT WITH CHECK (
  (bucket_id IN ('brand-assets', 'signatures') AND (public.has_permission('branches.edit') OR public.has_permission('staff.edit')))
  OR (bucket_id = 'patient-files' AND public.has_permission('patients.edit'))
  OR (bucket_id = 'treatment-pdfs' AND public.has_permission('consult.finalize'))
  OR (bucket_id = 'invoice-pdfs' AND public.has_permission('billing.create'))
);
