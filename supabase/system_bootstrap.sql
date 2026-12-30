-- ============================================================================
-- Aarogita Clinic OS — System Config Only (ZERO dummy/sample data)
-- Safe to re-run (ON CONFLICT DO NOTHING)
-- ============================================================================

INSERT INTO public.permissions (key, module, action, label, description) VALUES
  ('patients.view', 'Patients', 'view', 'View Patients', 'Search and view global adult patient profiles.'),
  ('patients.create', 'Patients', 'create', 'Register Patients', 'Create new global patient profiles with DPDP consents.'),
  ('patients.edit', 'Patients', 'edit', 'Edit Patients', 'Update demographics, allergies, vitals, and consents.'),
  ('patients.delete', 'Patients', 'delete', 'Archive Patients', 'Soft-delete or archive patient records.'),
  ('patients.export', 'Patients', 'export', 'Export Patients', 'Export patient lists and records.'),
  ('appointments.view', 'Appointments', 'view', 'View Appointments', 'View branch calendars and live queues.'),
  ('appointments.create', 'Appointments', 'create', 'Book Appointments', 'Create scheduled or walk-in appointments.'),
  ('appointments.edit', 'Appointments', 'edit', 'Manage Status & Reschedule', 'Update appointment statuses and reschedule slots.'),
  ('appointments.delete', 'Appointments', 'delete', 'Cancel Appointments', 'Cancel appointments with reason tracking.'),
  ('consult.view', 'Consultations', 'view', 'View Consultations', 'View clinical notes and Treatment Suggested PDFs.'),
  ('consult.create', 'Consultations', 'create', 'Start Consultation', 'Create new consultation drafts.'),
  ('consult.edit', 'Consultations', 'edit', 'Edit Consultation Draft', 'Chart vitals, diagnosis, private notes, and TipTap docs.'),
  ('consult.finalize', 'Consultations', 'finalize', 'Finalize & Generate PDF', 'Lock document and generate signed PDF.'),
  ('plans.view', 'Treatment Plans', 'view', 'View Care Plans', 'View multi-session treatment protocols.'),
  ('plans.create', 'Treatment Plans', 'create', 'Create Care Plans', 'Author new multi-session treatment plans.'),
  ('plans.edit', 'Treatment Plans', 'edit', 'Update Progress', 'Add session milestones and progress observations.'),
  ('catalog.view', 'Catalog', 'view', 'View Catalog', 'Browse standalone services and packages.'),
  ('catalog.create', 'Catalog', 'create', 'Add Catalog Items', 'Create new services or packages with GST pricing.'),
  ('catalog.edit', 'Catalog', 'edit', 'Edit Catalog Items', 'Update pricing, SAC codes, or validity.'),
  ('catalog.delete', 'Catalog', 'delete', 'Deactivate Items', 'Deactivate catalog items.'),
  ('billing.view', 'Billing', 'view', 'View Invoices', 'View branch invoices, payments, and dues.'),
  ('billing.create', 'Billing', 'create', 'Create GST Invoices', 'Generate sequential GST invoices and record payments.'),
  ('billing.edit', 'Billing', 'edit', 'Record Payments', 'Add split or partial payments to open invoices.'),
  ('billing.refund', 'Billing', 'refund', 'Issue Credit Notes', 'Issue formal refunds/credit notes for finalized invoices.'),
  ('billing.export', 'Billing', 'export', 'Export GST Reports', 'Export invoices and GST summaries.'),
  ('comms.view', 'Communications', 'view', 'View Message Logs', 'Inspect WhatsApp, SMS, and email logs.'),
  ('comms.edit', 'Communications', 'edit', 'Manage Triggers', 'Toggle automated communication templates.'),
  ('branches.view', 'Admin & Branches', 'view', 'View Branches', 'View branch details, rooms, and GSTINs.'),
  ('branches.create', 'Admin & Branches', 'create', 'Create Branches', 'Add new physical clinic branches.'),
  ('branches.edit', 'Admin & Branches', 'edit', 'Edit Branch Settings', 'Update GSTINs, invoice prefixes, logos, and rooms.'),
  ('staff.view', 'Staff & RBAC', 'view', 'View Staff', 'View staff directory and branch assignments.'),
  ('staff.create', 'Staff & RBAC', 'create', 'Invite Staff', 'Create individual staff logins and assign roles.'),
  ('staff.edit', 'Staff & RBAC', 'edit', 'Edit Staff', 'Update staff roles, branch scope, and signatures.'),
  ('roles.manage', 'Staff & RBAC', 'manage', 'Manage Role Matrix', 'Create custom roles and toggle permissions.'),
  ('audit.view', 'Audit Logs', 'view', 'View Audit Trails', 'Inspect immutable before/after JSON diffs.'),
  ('audit.export', 'Audit Logs', 'export', 'Export Audit Logs', 'Export audit logs for compliance reviews.'),
  ('analytics.view', 'Executive Dashboard', 'view', 'View Analytics', 'Access branch-comparable KPIs and revenue trends.'),
  ('analytics.export', 'Executive Dashboard', 'export', 'Export Analytics', 'Export executive reports.')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.roles (name, slug, description, is_system) VALUES
  ('Super Admin', 'super_admin', 'Full cross-branch operational, clinical, financial, and RBAC control.', true),
  ('Branch Manager', 'branch_manager', 'Manages scheduling, billing, staff operations, and refunds for assigned branches.', true),
  ('Practitioner', 'practitioner', 'Conducts consultations, authors Treatment Suggested docs, and manages care plans.', true),
  ('Receptionist', 'receptionist', 'Handles patient registration, appointments, walk-ins, and invoice generation.', true),
  ('Accountant', 'accountant', 'Manages GST invoices, payments, credit notes, exports, and audit inspection.', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM public.roles r CROSS JOIN public.permissions p WHERE r.slug = 'super_admin'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM public.roles r JOIN public.permissions p ON p.key IN (
  'patients.view','patients.create','patients.edit',
  'appointments.view','appointments.create','appointments.edit','appointments.delete',
  'consult.view','plans.view','catalog.view',
  'billing.view','billing.create','billing.edit','billing.refund','billing.export',
  'comms.view','branches.view','staff.view','analytics.view'
) WHERE r.slug = 'branch_manager'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM public.roles r JOIN public.permissions p ON p.key IN (
  'patients.view','patients.edit',
  'appointments.view','appointments.edit',
  'consult.view','consult.create','consult.edit','consult.finalize',
  'plans.view','plans.create','plans.edit',
  'catalog.view','branches.view'
) WHERE r.slug = 'practitioner'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM public.roles r JOIN public.permissions p ON p.key IN (
  'patients.view','patients.create','patients.edit',
  'appointments.view','appointments.create','appointments.edit','appointments.delete',
  'catalog.view','billing.view','billing.create','billing.edit',
  'comms.view','branches.view'
) WHERE r.slug = 'receptionist'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM public.roles r JOIN public.permissions p ON p.key IN (
  'catalog.view','billing.view','billing.create','billing.edit','billing.refund','billing.export',
  'audit.view','audit.export','branches.view','analytics.view','analytics.export'
) WHERE r.slug = 'accountant'
ON CONFLICT DO NOTHING;

INSERT INTO public.comm_triggers (key, name, description, channels, is_enabled) VALUES
  ('booking_confirmation', 'Booking Confirmation', 'Instant slot & branch directions after booking.', ARRAY['whatsapp','sms']::comm_channel[], true),
  ('reminder_24h', '24h Reminder', 'Automated reminder 24 hours prior to slot with reschedule link.', ARRAY['whatsapp']::comm_channel[], true),
  ('reminder_2h', '2h Reminder', 'Clinic arrival reminder 2 hours prior to slot.', ARRAY['whatsapp','sms']::comm_channel[], true),
  ('treatment_pdf_delivery', 'Post-Visit Treatment PDF', 'Auto-send finalized Treatment Suggested PDF.', ARRAY['whatsapp','email']::comm_channel[], true),
  ('invoice_pdf_delivery', 'Invoice Delivery', 'Auto-send finalized GST Tax Invoice PDF.', ARRAY['whatsapp','email']::comm_channel[], true),
  ('package_renewal_nudge', 'Package Renewal Nudge', 'Nudge patients when 2 or fewer credits remain.', ARRAY['whatsapp']::comm_channel[], false)
ON CONFLICT (key) DO NOTHING;

-- Attach super_admin profile if mail@shreyanshsahu.com exists in auth.users
INSERT INTO public.staff_profiles (user_id, full_name, email, title, role_id, all_branches, is_practitioner, is_active)
SELECT u.id, 'Shreyansh Sahu', u.email, 'Super Admin', r.id, true, true, true
FROM auth.users u
CROSS JOIN public.roles r
WHERE lower(u.email) = 'mail@shreyanshsahu.com' AND r.slug = 'super_admin'
ON CONFLICT (user_id) DO UPDATE SET role_id = EXCLUDED.role_id, all_branches = true, is_practitioner = true, is_active = true;
