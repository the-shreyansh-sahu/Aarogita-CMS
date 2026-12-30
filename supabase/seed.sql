-- ============================================================================
-- Aarogita Clinic OS — Repeatable Seed Script
-- 2 Sample Branches | Default RBAC Roles & Full Matrix | Sample Catalog
-- Safe to re-run (ON CONFLICT DO NOTHING / DO UPDATE)
-- ============================================================================

-- 1. Granular Permissions Catalog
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

-- 2. Default System Roles
INSERT INTO public.roles (name, slug, description, is_system) VALUES
  ('Super Admin', 'super_admin', 'Full cross-branch operational, clinical, financial, and RBAC control.', true),
  ('Branch Manager', 'branch_manager', 'Manages scheduling, billing, staff operations, and refunds for assigned branches.', true),
  ('Practitioner', 'practitioner', 'Conducts consultations, authors Treatment Suggested docs, and manages care plans.', true),
  ('Receptionist', 'receptionist', 'Handles patient registration, appointments, walk-ins, and invoice generation.', true),
  ('Accountant', 'accountant', 'Manages GST invoices, payments, credit notes, exports, and audit inspection.', true)
ON CONFLICT (slug) DO NOTHING;

-- 3. Default Role-Permission Matrix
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

-- 4. Two Sample Branches (Indian GSTIN + <= 16-char Rule 46 invoice prefix)
INSERT INTO public.branches (code, name, address, city, state, pincode, phone, email, gstin, invoice_prefix, next_invoice_serial, slot_duration_mins, buffer_mins, operating_hours)
VALUES
  (
    'GGN1',
    'Gurugram — DLF Phase 4',
    'Plot 42, Galleria Boulevard, DLF Phase 4',
    'Gurugram',
    'Haryana',
    '122009',
    '+911244001100',
    'gurugram@aarogita.in',
    '06AABCA4829L1Z5',
    'BR1/26-27/',
    1,
    30,
    5,
    '{"mon":{"open":"09:00","close":"19:00"},"tue":{"open":"09:00","close":"19:00"},"wed":{"open":"09:00","close":"19:00"},"thu":{"open":"09:00","close":"19:00"},"fri":{"open":"09:00","close":"19:00"},"sat":{"open":"09:30","close":"17:00"},"sun":{"open":"09:00","close":"13:00","closed":true}}'::jsonb
  ),
  (
    'BLR1',
    'Bengaluru — Indiranagar',
    '100 Feet Road, HAL 2nd Stage, Indiranagar',
    'Bengaluru',
    'Karnataka',
    '560038',
    '+918041223300',
    'bengaluru@aarogita.in',
    '29AABCA4829L1Z2',
    'BR2/26-27/',
    1,
    30,
    5,
    '{"mon":{"open":"09:00","close":"19:00"},"tue":{"open":"09:00","close":"19:00"},"wed":{"open":"09:00","close":"19:00"},"thu":{"open":"09:00","close":"19:00"},"fri":{"open":"09:00","close":"19:00"},"sat":{"open":"09:30","close":"17:00"},"sun":{"open":"09:00","close":"13:00","closed":true}}'::jsonb
  )
ON CONFLICT (code) DO NOTHING;

-- 5. Consultation Rooms
INSERT INTO public.rooms (branch_id, name, floor_or_suite)
SELECT b.id, r.name, r.suite
FROM public.branches b
JOIN (VALUES
  ('GGN1', 'Suite 101', 'Dermatology & Skin'),
  ('GGN1', 'Suite 102', 'Integrative Wellness'),
  ('GGN1', 'Suite 103', 'Clinical Nutrition'),
  ('BLR1', 'Suite 201', 'Longevity & Metabolic'),
  ('BLR1', 'Suite 202', 'Barrier & Skin Care')
) AS r(code, name, suite) ON b.code = r.code
ON CONFLICT (branch_id, name) DO NOTHING;

-- 6. Sample Catalog Items (Pre-calculated base_price + gst_amount = total_price)
INSERT INTO public.catalog_items (name, description, type, sac_code, base_price, gst_amount, total_price, total_sessions, validity_days)
SELECT * FROM (VALUES
  ('Integrative Skin Consultation', 'Initial 30-minute consultation with Treatment Suggested PDF.', 'standalone'::catalog_item_type, '999312', 2000.00, 360.00, 2360.00, 1, NULL::integer),
  ('Follow-Up Clinical Review', 'Progress review and protocol adjustment.', 'standalone'::catalog_item_type, '999312', 1500.00, 270.00, 1770.00, 1, NULL::integer),
  ('6-Session Laser & Barrier Protocol', 'Six structured clinic sessions redeemable across any branch.', 'package'::catalog_item_type, '999319', 18000.00, 3240.00, 21240.00, 6, 180),
  ('10-Session Metabolic Reset', 'Ten guided wellness and metabolic care sessions.', 'package'::catalog_item_type, '999319', 25000.00, 4500.00, 29500.00, 10, 365)
) AS v(name, description, type, sac_code, base_price, gst_amount, total_price, total_sessions, validity_days)
WHERE NOT EXISTS (SELECT 1 FROM public.catalog_items c WHERE c.name = v.name);

-- 7. Sample Automated Communication Triggers
INSERT INTO public.comm_triggers (key, name, description, channels, is_enabled) VALUES
  ('booking_confirmation', 'Booking Confirmation', 'Instant slot & branch directions after booking.', ARRAY['whatsapp','sms']::comm_channel[], true),
  ('reminder_24h', '24h Reminder', 'Automated reminder 24 hours prior to slot with reschedule link.', ARRAY['whatsapp']::comm_channel[], true),
  ('reminder_2h', '2h Reminder', 'Clinic arrival reminder 2 hours prior to slot.', ARRAY['whatsapp','sms']::comm_channel[], true),
  ('treatment_pdf_delivery', 'Post-Visit Treatment PDF', 'Auto-send finalized Treatment Suggested PDF.', ARRAY['whatsapp','email']::comm_channel[], true),
  ('invoice_pdf_delivery', 'Invoice Delivery', 'Auto-send finalized GST Tax Invoice PDF.', ARRAY['whatsapp','email']::comm_channel[], true),
  ('package_renewal_nudge', 'Package Renewal Nudge', 'Nudge patients when 2 or fewer credits remain.', ARRAY['whatsapp']::comm_channel[], false)
ON CONFLICT (key) DO NOTHING;

-- 8. Sample Reusable TipTap Slash Templates for "Treatment Suggested"
INSERT INTO public.doc_templates (name, slash_command, description, content_html) VALUES
  (
    'Metabolic Reset Protocol',
    '/metabolic-reset',
    'Standard structured lifestyle and follow-up suggestions for metabolic reset visits.',
    '<h3>Treatment Suggested</h3><ul><li>Follow structured meal timing and hydration goals daily.</li><li>Maintain sleep window consistently for 14 days.</li><li>Schedule next progress review in 2 weeks.</li></ul>'
  ),
  (
    'Barrier Repair Routine',
    '/barrier-repair',
    'Gentle skin barrier care checklist for clinic follow-ups.',
    '<h3>Barrier Repair Routine</h3><ul data-type="taskList"><li data-type="taskItem" data-checked="false">Apply barrier moisturizer twice daily</li><li data-type="taskItem" data-checked="false">Pause active exfoliants until next review</li><li data-type="taskItem" data-checked="false">Use broad-spectrum sunscreen every morning</li></ul>'
  )
ON CONFLICT (slash_command) DO NOTHING;
