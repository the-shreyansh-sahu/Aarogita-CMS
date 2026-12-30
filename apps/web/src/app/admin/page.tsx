"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Check, Plus, ShieldCheck, Users } from "lucide-react";
import { formatInvoiceNumber } from "@aarogita/shared";
import { AppShell } from "@/components/AppShell";
import { TableSkeleton } from "@/components/ui/Skeleton";
import {
  createBranchAction,
  createCustomRoleAction,
  createRoomAction,
  getAdminBootstrapData,
  inviteStaffMemberAction,
  toggleRolePermissionAction,
} from "@/app/actions/admin";

type AdminTab = "roles" | "branches" | "staff";

interface BranchRow {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  invoice_prefix: string;
  next_invoice_serial: number;
  slot_duration_mins: number;
  buffer_mins: number;
}

interface RoomRow {
  id: string;
  branch_id: string;
  name: string;
  floor_or_suite: string | null;
}

interface RoleRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_system: boolean;
}

interface PermissionRow {
  key: string;
  module: string;
  action: string;
  label: string;
}

interface RolePermissionRow {
  role_id: string;
  permission_key: string;
}

interface StaffRow {
  user_id: string;
  full_name: string;
  email: string;
  title: string | null;
  role_id: string;
  all_branches: boolean;
  is_practitioner: boolean;
  is_active: boolean;
}

interface StaffBranchRow {
  staff_user_id: string;
  branch_id: string;
}

export default function AdminRbacPage() {
  const [tab, setTab] = useState<AdminTab>("roles");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [rolePerms, setRolePerms] = useState<RolePermissionRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [staffBranches, setStaffBranches] = useState<StaffBranchRow[]>([]);

  const [showAddRole, setShowAddRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");

  const [showAddBranch, setShowAddBranch] = useState(false);
  const [newRoomByBranch, setNewRoomByBranch] = useState<Record<string, string>>({});
  const [branchForm, setBranchForm] = useState({
    code: "",
    name: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    phone: "",
    email: "",
    gstin: "",
    invoice_prefix: "BR3/26-27/",
    slot_duration_mins: 30,
    buffer_mins: 5,
  });

  const [showInviteStaff, setShowInviteStaff] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    fullName: "",
    email: "",
    password: "",
    title: "",
    roleId: "",
    allBranches: false,
    branchIds: [] as string[],
    isPractitioner: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminBootstrapData();
      setBranches(data.branches as BranchRow[]);
      setRooms(data.rooms as RoomRow[]);
      setRoles(data.roles as RoleRow[]);
      setPermissions(data.permissions as PermissionRow[]);
      setRolePerms(data.rolePermissions as RolePermissionRow[]);
      setStaff(data.staff as StaffRow[]);
      setStaffBranches(data.staffBranches as StaffBranchRow[]);
      if (data.roles.length > 0) {
        setInviteForm((f) => ({ ...f, roleId: f.roleId || (data.roles[0] as RoleRow).id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const modules = useMemo(() => {
    const map = new Map<string, PermissionRow[]>();
    for (const perm of permissions) {
      const list = map.get(perm.module) ?? [];
      list.push(perm);
      map.set(perm.module, list);
    }
    return Array.from(map.entries());
  }, [permissions]);

  const hasPerm = (roleId: string, key: string) =>
    rolePerms.some((rp) => rp.role_id === roleId && rp.permission_key === key);

  const handleTogglePerm = async (roleId: string, key: string) => {
    setError(null);
    const currentlyGranted = hasPerm(roleId, key);
    const nextGrant = !currentlyGranted;

    // Optimistic update
    setRolePerms((prev) =>
      nextGrant
        ? [...prev, { role_id: roleId, permission_key: key }]
        : prev.filter((rp) => !(rp.role_id === roleId && rp.permission_key === key))
    );

    const res = await toggleRolePermissionAction(roleId, key, nextGrant);
    if (!res.ok) {
      setError(res.error);
      await loadData();
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await createCustomRoleAction(newRoleName);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNewRoleName("");
    setShowAddRole(false);
    setStatusMsg("Custom role created.");
    await loadData();
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await createBranchAction(branchForm);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setShowAddBranch(false);
    setBranchForm({
      code: "",
      name: "",
      address: "",
      city: "",
      state: "",
      pincode: "",
      phone: "",
      email: "",
      gstin: "",
      invoice_prefix: "BR3/26-27/",
      slot_duration_mins: 30,
      buffer_mins: 5,
    });
    setStatusMsg("Branch added.");
    await loadData();
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await inviteStaffMemberAction(inviteForm);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setShowInviteStaff(false);
    setInviteForm({
      fullName: "",
      email: "",
      password: "",
      title: "",
      roleId: roles[0]?.id ?? "",
      allBranches: false,
      branchIds: [],
      isPractitioner: false,
    });
    setStatusMsg("Staff account created.");
    await loadData();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[32px] font-normal leading-none tracking-tight text-charcoal-ink">
              Branches, Staff & Access
            </h1>
            <p className="mt-1 text-[13px] text-slate-gray">
              Manage clinic branches, GSTINs, invoice numbering, staff accounts, and access
              permissions.
            </p>
          </div>
          {tab === "roles" && (
            <button
              type="button"
              onClick={() => setShowAddRole((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-botanical-teal px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover"
            >
              <Plus className="h-4 w-4" />
              New Custom Role
            </button>
          )}
          {tab === "branches" && (
            <button
              type="button"
              onClick={() => setShowAddBranch((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-botanical-teal px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover"
            >
              <Plus className="h-4 w-4" />
              Add Branch
            </button>
          )}
          {tab === "staff" && (
            <button
              type="button"
              onClick={() => setShowInviteStaff((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-botanical-teal px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-botanical-teal-hover"
            >
              <Plus className="h-4 w-4" />
              Add Staff Login
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-error/20 bg-error-container px-4 py-2.5 text-[13px] font-medium text-error-ink">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-lg bg-success-container px-4 py-2.5 text-[13px] font-medium text-success-ink">
            {statusMsg}
          </div>
        )}

        <div className="flex items-center gap-6 border-b border-hairline-border">
          {[
            { id: "roles" as const, label: "Roles & Permissions", icon: ShieldCheck },
            { id: "branches" as const, label: `Branches (${branches.length})`, icon: Building2 },
            { id: "staff" as const, label: `Staff Members (${staff.length})`, icon: Users },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 pb-3 text-[13px] font-semibold transition-colors ${
                tab === id
                  ? "border-botanical-teal text-botanical-teal"
                  : "border-transparent text-slate-gray hover:text-charcoal-ink"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : (
          <>
            {tab === "roles" && (
              <div className="space-y-4">
                {showAddRole && (
                  <form
                    onSubmit={handleCreateRole}
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-hairline-border bg-white p-4"
                  >
                    <input
                      value={newRoleName}
                      onChange={(e) => setNewRoleName(e.target.value)}
                      placeholder="e.g., Front Desk Lead"
                      className="w-64 rounded-lg border border-hairline-border px-3 py-2 text-[13px]"
                      required
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-botanical-teal px-4 py-2 text-[13px] font-semibold text-white"
                    >
                      Save Role
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto rounded-xl border border-hairline-border bg-white">
                  <table className="w-full min-w-[780px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-hairline-border bg-warm-alabaster/70">
                        <th className="px-4 py-3 text-[12px] font-semibold text-slate-gray">
                          Module / Permission
                        </th>
                        {roles.map((role) => (
                          <th
                            key={role.id}
                            className="px-3 py-3 text-center text-[12px] font-semibold text-charcoal-ink"
                          >
                            <div>{role.name}</div>
                            <div className="font-mono text-[10px] font-normal text-muted-gray">
                              {rolePerms.filter((rp) => rp.role_id === role.id).length} perms
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline-border">
                      {modules.map(([moduleName, perms]) =>
                        perms.map((perm, idx) => (
                          <tr key={perm.key} className="hover:bg-warm-alabaster/50">
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                {idx === 0 ? (
                                  <span className="rounded bg-soft-sage px-1.5 py-0.5 text-[10px] font-semibold text-botanical-teal">
                                    {moduleName}
                                  </span>
                                ) : (
                                  <span className="w-2" />
                                )}
                                <span className="text-[13px] font-medium text-charcoal-ink">
                                  {perm.label}
                                </span>
                                <code className="font-mono text-[11px] text-muted-gray">
                                  {perm.key}
                                </code>
                              </div>
                            </td>
                            {roles.map((role) => {
                              const checked = hasPerm(role.id, perm.key);
                              return (
                                <td key={role.id} className="px-3 py-2.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePerm(role.id, perm.key)}
                                    className={`inline-flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                                      checked
                                        ? "border-botanical-teal bg-botanical-teal text-white"
                                        : "border-hairline-border bg-white text-transparent hover:border-botanical-teal"
                                    }`}
                                  >
                                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "branches" && (
              <div className="space-y-4">
                {showAddBranch && (
                  <form
                    onSubmit={handleCreateBranch}
                    className="grid gap-3 rounded-xl border border-hairline-border bg-white p-5 text-[13px] sm:grid-cols-3"
                  >
                    <input required placeholder="Code (e.g. MUM1)" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <input required placeholder="Branch Name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <input required placeholder="15-char GSTIN" value={branchForm.gstin} onChange={(e) => setBranchForm({ ...branchForm, gstin: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2 font-mono" />
                    <input required placeholder="Address" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2 sm:col-span-2" />
                    <input required placeholder="Invoice Prefix (BR3/26-27/)" value={branchForm.invoice_prefix} onChange={(e) => setBranchForm({ ...branchForm, invoice_prefix: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2 font-mono" />
                    <input required placeholder="City" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <input required placeholder="State" value={branchForm.state} onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <input required placeholder="6-digit Pincode" value={branchForm.pincode} onChange={(e) => setBranchForm({ ...branchForm, pincode: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <input required placeholder="Phone (+91...)" value={branchForm.phone} onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2 font-mono" />
                    <input placeholder="Email (optional)" value={branchForm.email} onChange={(e) => setBranchForm({ ...branchForm, email: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <button type="submit" className="rounded-lg bg-botanical-teal px-4 py-2 font-semibold text-white">
                      Create Branch
                    </button>
                  </form>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  {branches.map((branch) => {
                    const branchRooms = rooms.filter((r) => r.branch_id === branch.id);
                    return (
                      <div
                        key={branch.id}
                        className="rounded-xl border border-hairline-border bg-white p-5"
                      >
                        <span className="rounded bg-soft-sage px-2 py-0.5 font-mono text-[11px] font-semibold text-botanical-teal">
                          {branch.code}
                        </span>
                        <h2 className="mt-2 font-display text-lg font-semibold text-charcoal-ink">
                          {branch.name}
                        </h2>
                        <p className="mt-0.5 text-[13px] text-slate-gray">
                          {branch.address}, {branch.city}, {branch.state} — {branch.pincode}
                        </p>
                        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-warm-alabaster p-3 text-[12px]">
                          <div>
                            <dt className="text-muted-gray">GSTIN</dt>
                            <dd className="mt-0.5 font-mono font-semibold text-charcoal-ink">
                              {branch.gstin}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-muted-gray">Next Invoice No.</dt>
                            <dd className="mt-0.5 font-mono font-semibold text-botanical-teal">
                              {formatInvoiceNumber(branch.invoice_prefix, branch.next_invoice_serial)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-muted-gray">Slot / Buffer</dt>
                            <dd className="mt-0.5 font-medium text-charcoal-ink">
                              {branch.slot_duration_mins}m / {branch.buffer_mins}m buffer
                            </dd>
                          </div>
                          <div>
                            <dt className="text-muted-gray">Rooms</dt>
                            <dd className="mt-0.5 font-medium text-charcoal-ink">
                              {branchRooms.length} active
                            </dd>
                          </div>
                        </dl>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {branchRooms.map((room) => (
                            <span
                              key={room.id}
                              className="rounded-md border border-hairline-border bg-white px-2.5 py-1 text-[11px] font-medium text-slate-gray"
                            >
                              {room.name}
                              {room.floor_or_suite ? ` · ${room.floor_or_suite}` : ""}
                            </span>
                          ))}
                        </div>
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const rName = (newRoomByBranch[branch.id] ?? "").trim();
                            if (!rName) return;
                            const res = await createRoomAction({ branchId: branch.id, name: rName });
                            if (!res.ok) {
                              setError(res.error);
                              return;
                            }
                            setNewRoomByBranch((prev) => ({ ...prev, [branch.id]: "" }));
                            setStatusMsg(`Room "${rName}" added.`);
                            await loadData();
                          }}
                          className="mt-3 flex gap-2 border-t border-hairline-border pt-3"
                        >
                          <input
                            placeholder="Add room (e.g. Suite 101)"
                            value={newRoomByBranch[branch.id] ?? ""}
                            onChange={(e) =>
                              setNewRoomByBranch((prev) => ({ ...prev, [branch.id]: e.target.value }))
                            }
                            className="flex-1 rounded-lg border border-hairline-border px-2.5 py-1.5 text-[12px]"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-soft-sage px-3 py-1.5 text-[12px] font-semibold text-botanical-teal hover:bg-soft-sage-strong"
                          >
                            Add Room
                          </button>
                        </form>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === "staff" && (
              <div className="space-y-4">
                {showInviteStaff && (
                  <form
                    onSubmit={handleInviteStaff}
                    className="grid gap-3 rounded-xl border border-hairline-border bg-white p-5 text-[13px] sm:grid-cols-3"
                  >
                    <input required placeholder="Full Name" value={inviteForm.fullName} onChange={(e) => setInviteForm({ ...inviteForm, fullName: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <input required type="email" placeholder="Work Email" value={inviteForm.email} onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <input required type="password" minLength={8} placeholder="Temp Password (8+ chars)" value={inviteForm.password} onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <input placeholder="Title (e.g. Receptionist)" value={inviteForm.title} onChange={(e) => setInviteForm({ ...inviteForm, title: e.target.value })} className="rounded-lg border border-hairline-border px-3 py-2" />
                    <select value={inviteForm.roleId} onChange={(e) => setInviteForm({ ...inviteForm, roleId: e.target.value })} className="rounded-lg border border-hairline-border bg-white px-3 py-2">
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-2 text-[12px]">
                        <input type="checkbox" checked={inviteForm.isPractitioner} onChange={(e) => setInviteForm({ ...inviteForm, isPractitioner: e.target.checked })} />
                        Practitioner
                      </label>
                      <label className="flex items-center gap-2 text-[12px]">
                        <input type="checkbox" checked={inviteForm.allBranches} onChange={(e) => setInviteForm({ ...inviteForm, allBranches: e.target.checked })} />
                        All Branches
                      </label>
                    </div>
                    {!inviteForm.allBranches && (
                      <div className="flex flex-wrap gap-3 sm:col-span-2">
                        {branches.map((b) => (
                          <label key={b.id} className="flex items-center gap-1.5 text-[12px]">
                            <input
                              type="checkbox"
                              checked={inviteForm.branchIds.includes(b.id)}
                              onChange={(e) =>
                                setInviteForm((f) => ({
                                  ...f,
                                  branchIds: e.target.checked
                                    ? [...f.branchIds, b.id]
                                    : f.branchIds.filter((id) => id !== b.id),
                                }))
                              }
                            />
                            {b.name}
                          </label>
                        ))}
                      </div>
                    )}
                    <button type="submit" className="rounded-lg bg-botanical-teal px-4 py-2 font-semibold text-white">
                      Create Staff User
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto rounded-xl border border-hairline-border bg-white">
                  <table className="w-full min-w-[680px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-hairline-border bg-warm-alabaster/70 text-[12px] font-semibold text-slate-gray">
                        <th className="px-4 py-3">Staff Member</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Branch Scope</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline-border text-[13px]">
                      {staff.map((member) => {
                        const role = roles.find((r) => r.id === member.role_id);
                        const assigned = staffBranches
                          .filter((sb) => sb.staff_user_id === member.user_id)
                          .map((sb) => branches.find((b) => b.id === sb.branch_id)?.code ?? sb.branch_id);
                        return (
                          <tr key={member.user_id} className="hover:bg-warm-alabaster/50">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-charcoal-ink">{member.full_name}</div>
                              <div className="text-[12px] text-muted-gray">
                                {member.title ?? "Staff"} · {member.email}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded-md bg-soft-sage px-2 py-0.5 text-[12px] font-semibold text-botanical-teal">
                                {role?.name ?? "—"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-gray">
                              {member.all_branches ? "All Branches" : assigned.join(", ") || "None"}
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded-full bg-success-container px-2.5 py-0.5 text-[11px] font-semibold text-success-ink">
                                {member.is_active ? "Active" : "Inactive"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {staff.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-muted-gray">
                            No staff profiles found yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
