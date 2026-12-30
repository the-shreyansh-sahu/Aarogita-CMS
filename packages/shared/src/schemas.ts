import { z } from "zod";

/** Indian phone number normalized to 10 digits or +91XXXXXXXXXX */
export const indianPhoneSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s\-()]/g, ""))
  .refine(
    (val) => /^(?:\+91|91)?[6-9]\d{9}$/.test(val),
    "Enter a valid 10-digit Indian mobile number"
  )
  .transform((val) => {
    const digits = val.slice(-10);
    return `+91${digits}`;
  });

/** Indian GSTIN format (15 alphanumeric chars) */
export const gstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
    "Enter a valid 15-character Indian GSTIN"
  );

/** GST Rule 46 invoice prefix validation (leaves room for serial digits within 16 chars) */
export const invoicePrefixSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2)
  .max(12)
  .regex(/^[A-Z0-9/-]+$/, "Use only A-Z, 0-9, / or -");

export const operatingHoursDaySchema = z.object({
  open: z.string().regex(/^\d{2}:\d{2}$/),
  close: z.string().regex(/^\d{2}:\d{2}$/),
  closed: z.boolean().default(false),
});

export const operatingHoursSchema = z.record(
  z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]),
  operatingHoursDaySchema
);

export const branchSchema = z.object({
  id: z.string().uuid().optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(10)
    .regex(/^[A-Z0-9]+$/),
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(500),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  phone: indianPhoneSchema,
  email: z.string().trim().email().optional().or(z.literal("")),
  gstin: gstinSchema,
  invoice_prefix: invoicePrefixSchema,
  next_invoice_serial: z.number().int().min(1).default(1),
  slot_duration_mins: z.number().int().min(10).max(180).default(30),
  buffer_mins: z.number().int().min(0).max(60).default(5),
  operating_hours: operatingHoursSchema.optional(),
  logo_url: z.string().nullable().optional(),
  default_signature_url: z.string().nullable().optional(),
  is_active: z.boolean().default(true),
});

export type BranchInput = z.infer<typeof branchSchema>;

export const roomSchema = z.object({
  id: z.string().uuid().optional(),
  branch_id: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  floor_or_suite: z.string().trim().max(80).optional().nullable(),
  is_active: z.boolean().default(true),
});

export type RoomInput = z.infer<typeof roomSchema>;

export const roleSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9_]+$/),
  description: z.string().trim().max(240).optional().nullable(),
  is_system: z.boolean().default(false),
});

export type RoleInput = z.infer<typeof roleSchema>;

export const rolePermissionToggleSchema = z.object({
  role_id: z.string().uuid(),
  permission_key: z.string().min(3).max(80),
  granted: z.boolean(),
});

export const staffProfileSchema = z.object({
  user_id: z.string().uuid(),
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: indianPhoneSchema.optional().nullable(),
  title: z.string().trim().max(80).optional().nullable(),
  role_id: z.string().uuid(),
  all_branches: z.boolean().default(false),
  branch_ids: z.array(z.string().uuid()).default([]),
  signature_url: z.string().nullable().optional(),
  is_practitioner: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export type StaffProfileInput = z.infer<typeof staffProfileSchema>;

/** Adults-only Patient CRM validation (Phase 2 ready) */
export const patientSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: indianPhoneSchema,
  email: z.string().trim().email().optional().or(z.literal("")),
  dob: z.string().date().refine((value) => {
    const birthDate = new Date(value);
    const today = new Date();
    const age =
      today.getFullYear() -
      birthDate.getFullYear() -
      (today < new Date(today.getFullYear(), birthDate.getMonth(), birthDate.getDate()) ? 1 : 0);
    return age >= 18;
  }, "Adults-only clinic: patient must be 18 years or older"),
  gender: z.enum(["male", "female", "other", "prefer_not_to_say"]),
  allergies: z.string().trim().max(500).optional().nullable(),
  intake_notes: z.string().trim().max(2000).optional().nullable(),
  baseline_vitals: z
    .object({
      bp: z.string().max(20).optional(),
      pulse: z.number().int().min(30).max(220).optional(),
      weight_kg: z.number().min(20).max(350).optional(),
      spo2: z.number().min(50).max(100).optional(),
      height_cm: z.number().min(100).max(250).optional(),
    })
    .optional(),
  clinical_care_consent: z.boolean(),
  whatsapp_comms_consent: z.boolean().default(false),
});

export type PatientInput = z.infer<typeof patientSchema>;

/** Catalog item with pre-calculated GST-inclusive pricing */
export const catalogItemSchema = z
  .object({
    name: z.string().trim().min(2).max(140),
    type: z.enum(["standalone", "package"]),
    sac_code: z.string().trim().min(4).max(12),
    base_price: z.number().min(0),
    gst_amount: z.number().min(0),
    total_price: z.number().min(0),
    total_sessions: z.number().int().min(1).default(1),
    validity_days: z.number().int().min(1).optional().nullable(),
    is_active: z.boolean().default(true),
  })
  .refine(
    (item) => Math.abs(item.base_price + item.gst_amount - item.total_price) < 0.01,
    "Total price must equal Base Price + GST Amount (no reverse-percentage math)"
  );

export type CatalogItemInput = z.infer<typeof catalogItemSchema>;

export const appointmentStatusSchema = z.enum([
  "booked",
  "checked_in",
  "in_consultation",
  "completed",
  "no_show",
  "cancelled",
]);

export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;

export const paymentModeSchema = z.enum(["upi", "card", "cash", "online"]);
export type PaymentMode = z.infer<typeof paymentModeSchema>;

export const loginCredentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid work email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  trustDevice: z.boolean().default(false),
});

export const otpVerifySchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export const auditFilterSchema = z.object({
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  branchId: z.string().uuid().optional().or(z.literal("all")),
  actorId: z.string().uuid().optional().or(z.literal("all")),
  entityType: z.string().optional().or(z.literal("all")),
  action: z.enum(["INSERT", "UPDATE", "DELETE", "all"]).optional(),
});

export type AuditFilter = z.infer<typeof auditFilterSchema>;
