/**
 * Granular RBAC Permission Keys
 * Matches `permissions.key` in PostgreSQL schema and RLS helper functions.
 */
export const PERMISSION_KEYS = {
  // Patients (Global CRM)
  PATIENTS_VIEW: "patients.view",
  PATIENTS_CREATE: "patients.create",
  PATIENTS_EDIT: "patients.edit",
  PATIENTS_DELETE: "patients.delete",
  PATIENTS_EXPORT: "patients.export",

  // Appointments & Queue (Branch-scoped)
  APPOINTMENTS_VIEW: "appointments.view",
  APPOINTMENTS_CREATE: "appointments.create",
  APPOINTMENTS_EDIT: "appointments.edit",
  APPOINTMENTS_DELETE: "appointments.delete",

  // Consultations & Treatment Suggested PDFs
  CONSULT_VIEW: "consult.view",
  CONSULT_CREATE: "consult.create",
  CONSULT_EDIT: "consult.edit",
  CONSULT_FINALIZE: "consult.finalize",

  // Treatment Plans
  PLANS_VIEW: "plans.view",
  PLANS_CREATE: "plans.create",
  PLANS_EDIT: "plans.edit",

  // Catalog & Packages
  CATALOG_VIEW: "catalog.view",
  CATALOG_CREATE: "catalog.create",
  CATALOG_EDIT: "catalog.edit",
  CATALOG_DELETE: "catalog.delete",

  // Billing, Payments & Credit Notes
  BILLING_VIEW: "billing.view",
  BILLING_CREATE: "billing.create",
  BILLING_EDIT: "billing.edit",
  BILLING_REFUND: "billing.refund",
  BILLING_EXPORT: "billing.export",

  // Automated Communications
  COMMS_VIEW: "comms.view",
  COMMS_EDIT: "comms.edit",

  // Admin, Branches, Staff & Roles
  BRANCHES_VIEW: "branches.view",
  BRANCHES_CREATE: "branches.create",
  BRANCHES_EDIT: "branches.edit",
  STAFF_VIEW: "staff.view",
  STAFF_CREATE: "staff.create",
  STAFF_EDIT: "staff.edit",
  ROLES_MANAGE: "roles.manage",

  // Immutable Audit Logs
  AUDIT_VIEW: "audit.view",
  AUDIT_EXPORT: "audit.export",

  // Executive Dashboard (Phase 7)
  ANALYTICS_VIEW: "analytics.view",
  ANALYTICS_EXPORT: "analytics.export",
} as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[keyof typeof PERMISSION_KEYS];

export interface PermissionMeta {
  key: PermissionKey;
  module: string;
  action: string;
  label: string;
  description: string;
}

export const PERMISSION_CATALOG: PermissionMeta[] = [
  { key: "patients.view", module: "Patients", action: "view", label: "View Patients", description: "Search and view global adult patient profiles." },
  { key: "patients.create", module: "Patients", action: "create", label: "Register Patients", description: "Create new global patient profiles with DPDP consents." },
  { key: "patients.edit", module: "Patients", action: "edit", label: "Edit Patients", description: "Update demographics, allergies, vitals, and consents." },
  { key: "patients.delete", module: "Patients", action: "delete", label: "Archive Patients", description: "Soft-delete or archive patient records." },
  { key: "patients.export", module: "Patients", action: "export", label: "Export Patients", description: "Export patient lists and records." },

  { key: "appointments.view", module: "Appointments", action: "view", label: "View Appointments", description: "View branch calendars and live queues." },
  { key: "appointments.create", module: "Appointments", action: "create", label: "Book Appointments", description: "Create scheduled or walk-in appointments." },
  { key: "appointments.edit", module: "Appointments", action: "edit", label: "Manage Status & Reschedule", description: "Update appointment statuses and reschedule slots." },
  { key: "appointments.delete", module: "Appointments", action: "delete", label: "Cancel Appointments", description: "Cancel appointments with reason tracking." },

  { key: "consult.view", module: "Consultations", action: "view", label: "View Consultations", description: "View clinical notes and Treatment Suggested PDFs." },
  { key: "consult.create", module: "Consultations", action: "create", label: "Start Consultation", description: "Create new consultation drafts." },
  { key: "consult.edit", module: "Consultations", action: "edit", label: "Edit Consultation Draft", description: "Chart vitals, diagnosis, private notes, and TipTap docs." },
  { key: "consult.finalize", module: "Consultations", action: "finalize", label: "Finalize & Generate PDF", description: "Lock document and generate signed PDF." },

  { key: "plans.view", module: "Treatment Plans", action: "view", label: "View Care Plans", description: "View multi-session treatment protocols." },
  { key: "plans.create", module: "Treatment Plans", action: "create", label: "Create Care Plans", description: "Author new multi-session treatment plans." },
  { key: "plans.edit", module: "Treatment Plans", action: "edit", label: "Update Progress", description: "Add session milestones and progress observations." },

  { key: "catalog.view", module: "Catalog", action: "view", label: "View Catalog", description: "Browse standalone services and packages." },
  { key: "catalog.create", module: "Catalog", action: "create", label: "Add Catalog Items", description: "Create new services or packages with GST pricing." },
  { key: "catalog.edit", module: "Catalog", action: "edit", label: "Edit Catalog Items", description: "Update pricing, SAC codes, or validity." },
  { key: "catalog.delete", module: "Catalog", action: "delete", label: "Deactivate Items", description: "Deactivate catalog items." },

  { key: "billing.view", module: "Billing", action: "view", label: "View Invoices", description: "View branch invoices, payments, and dues." },
  { key: "billing.create", module: "Billing", action: "create", label: "Create GST Invoices", description: "Generate sequential GST invoices and record payments." },
  { key: "billing.edit", module: "Billing", action: "edit", label: "Record Payments", description: "Add split or partial payments to open invoices." },
  { key: "billing.refund", module: "Billing", action: "refund", label: "Issue Credit Notes", description: "Issue formal refunds/credit notes for finalized invoices." },
  { key: "billing.export", module: "Billing", action: "export", label: "Export GST Reports", description: "Export invoices and GST summaries." },

  { key: "comms.view", module: "Communications", action: "view", label: "View Message Logs", description: "Inspect WhatsApp, SMS, and email logs." },
  { key: "comms.edit", module: "Communications", action: "edit", label: "Manage Triggers", description: "Toggle automated communication templates." },

  { key: "branches.view", module: "Admin & Branches", action: "view", label: "View Branches", description: "View branch details, rooms, and GSTINs." },
  { key: "branches.create", module: "Admin & Branches", action: "create", label: "Create Branches", description: "Add new physical clinic branches." },
  { key: "branches.edit", module: "Admin & Branches", action: "edit", label: "Edit Branch Settings", description: "Update GSTINs, invoice prefixes, logos, and rooms." },

  { key: "staff.view", module: "Staff & RBAC", action: "view", label: "View Staff", description: "View staff directory and branch assignments." },
  { key: "staff.create", module: "Staff & RBAC", action: "create", label: "Invite Staff", description: "Create individual staff logins and assign roles." },
  { key: "staff.edit", module: "Staff & RBAC", action: "edit", label: "Edit Staff", description: "Update staff roles, branch scope, and signatures." },
  { key: "roles.manage", module: "Staff & RBAC", action: "manage", label: "Manage Role Matrix", description: "Create custom roles and toggle permissions." },

  { key: "audit.view", module: "Audit Logs", action: "view", label: "View Audit Trails", description: "Inspect immutable before/after JSON diffs." },
  { key: "audit.export", module: "Audit Logs", action: "export", label: "Export Audit Logs", description: "Export audit logs for compliance reviews." },

  { key: "analytics.view", module: "Executive Dashboard", action: "view", label: "View Analytics", description: "Access branch-comparable KPIs and revenue trends." },
  { key: "analytics.export", module: "Executive Dashboard", action: "export", label: "Export Analytics", description: "Export executive reports." },
];

export const DEFAULT_ROLE_SLUGS = {
  SUPER_ADMIN: "super_admin",
  BRANCH_MANAGER: "branch_manager",
  PRACTITIONER: "practitioner",
  RECEPTIONIST: "receptionist",
  ACCOUNTANT: "accountant",
} as const;
