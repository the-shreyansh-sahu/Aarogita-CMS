-- ============================================================================
-- Aarogita Clinic OS — Migration 0004: Standardized Treatment Plan Templates
-- Allows defining reusable care protocols once, assigning them to patients,
-- linking them to catalog items for invoicing, and syncing consultations.
-- ============================================================================

CREATE TABLE public.plan_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  diagnosis_summary TEXT,
  total_sessions INTEGER NOT NULL CHECK (total_sessions >= 1),
  catalog_item_id UUID REFERENCES public.catalog_items(id) ON DELETE SET NULL,
  default_milestones JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_plan_templates_updated_at
  BEFORE UPDATE ON public.plan_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.treatment_plans
  ADD COLUMN IF NOT EXISTS plan_template_id UUID REFERENCES public.plan_templates(id) ON DELETE SET NULL;

ALTER TABLE public.treatment_plan_sessions
  ADD COLUMN IF NOT EXISTS consultation_id UUID REFERENCES public.consultations(id) ON DELETE SET NULL;

ALTER TABLE public.plan_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY plan_templates_select ON public.plan_templates
  FOR SELECT USING (public.is_active_staff());

CREATE POLICY plan_templates_manage ON public.plan_templates
  FOR ALL USING (public.has_permission('plans.create') OR public.has_permission('plans.edit'));
