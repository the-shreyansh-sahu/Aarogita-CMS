/**
 * Generated-shape Database Types mirroring supabase/migrations/0001_core_schema.sql.
 * Regenerate anytime with: npx supabase gen types typescript --local > packages/db/src/database.types.ts
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type CatalogItemType = "standalone" | "package";
export type AppointmentSource = "scheduled" | "walk_in" | "self_booked";
export type AppointmentStatus =
  | "booked"
  | "checked_in"
  | "in_consultation"
  | "completed"
  | "no_show"
  | "cancelled";
export type PackageStatus = "active" | "exhausted" | "expired" | "cancelled";
export type InvoiceStatus = "draft" | "finalized" | "partially_paid" | "paid" | "refunded";
export type PaymentMode = "upi" | "card" | "cash" | "online";
export type CommChannel = "whatsapp" | "sms" | "email";
export type CommStatus = "queued" | "sent" | "delivered" | "read" | "failed";
export type PatientGender = "male" | "female" | "other" | "prefer_not_to_say";

export interface BranchRow {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string | null;
  gstin: string;
  invoice_prefix: string;
  next_invoice_serial: number;
  slot_duration_mins: number;
  buffer_mins: number;
  operating_hours: Json;
  logo_url: string | null;
  default_signature_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RoleRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export interface PermissionRow {
  key: string;
  module: string;
  action: string;
  label: string;
  description: string | null;
  created_at: string;
}

export interface RolePermissionRow {
  role_id: string;
  permission_key: string;
  created_at: string;
}

export interface StaffProfileRow {
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  title: string | null;
  role_id: string;
  all_branches: boolean;
  is_practitioner: boolean;
  signature_url: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RoomRow {
  id: string;
  branch_id: string;
  name: string;
  floor_or_suite: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuditLogRow {
  id: string;
  actor_id: string | null;
  branch_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: "INSERT" | "UPDATE" | "DELETE";
  old_data: Json | null;
  new_data: Json | null;
  recorded_at: string;
}

export interface Database {
  public: {
    Tables: {
      branches: { Row: BranchRow; Insert: Partial<BranchRow> & Pick<BranchRow, "code" | "name" | "address" | "city" | "state" | "pincode" | "phone" | "gstin" | "invoice_prefix">; Update: Partial<BranchRow> };
      roles: { Row: RoleRow; Insert: Partial<RoleRow> & Pick<RoleRow, "name" | "slug">; Update: Partial<RoleRow> };
      permissions: { Row: PermissionRow; Insert: PermissionRow; Update: Partial<PermissionRow> };
      role_permissions: { Row: RolePermissionRow; Insert: Omit<RolePermissionRow, "created_at">; Update: Partial<RolePermissionRow> };
      staff_profiles: { Row: StaffProfileRow; Insert: Partial<StaffProfileRow> & Pick<StaffProfileRow, "user_id" | "full_name" | "email" | "role_id">; Update: Partial<StaffProfileRow> };
      rooms: { Row: RoomRow; Insert: Partial<RoomRow> & Pick<RoomRow, "branch_id" | "name">; Update: Partial<RoomRow> };
      audit_logs: { Row: AuditLogRow; Insert: never; Update: never };
    };
  };
}
