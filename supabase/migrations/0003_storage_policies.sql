-- ============================================================================
-- Aarogita Clinic OS — Migration 0003: Storage UPDATE/DELETE & Patient Read RLS
-- Fixes orphaned signature/file deletes and allows patients to view own PDFs.
-- ============================================================================

CREATE POLICY storage_staff_update ON storage.objects FOR UPDATE USING (
  (bucket_id IN ('brand-assets', 'signatures') AND (public.has_permission('branches.edit') OR public.has_permission('staff.edit') OR name LIKE 'staff/' || auth.uid()::text || '/%'))
  OR (bucket_id = 'patient-files' AND public.has_permission('patients.edit'))
);

CREATE POLICY storage_staff_delete ON storage.objects FOR DELETE USING (
  (bucket_id IN ('brand-assets', 'signatures') AND (public.has_permission('branches.edit') OR public.has_permission('staff.edit') OR name LIKE 'staff/' || auth.uid()::text || '/%'))
  OR (bucket_id = 'patient-files' AND public.has_permission('patients.edit'))
);

-- Allow practitioners to upload their own signature even without staff.edit
CREATE POLICY storage_own_signature_insert ON storage.objects FOR INSERT WITH CHECK (
  bucket_id = 'signatures'
  AND public.is_active_staff()
  AND name LIKE 'staff/' || auth.uid()::text || '/%'
);
