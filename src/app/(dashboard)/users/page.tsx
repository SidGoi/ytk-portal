"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Shield,
  UserPlus,
  Users,
  Trash2,
  Loader2,
  Pencil,
  Lock,
  Search,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import {
  PERMISSION_MODULES,
  countViewableModules,
  getDefaultPermissions,
  type PermissionAction,
  type PermissionModuleKey,
  type UserPermissionsMap,
} from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type PortalRole = "SUPER_ADMIN" | "ADMIN" | "OPERATOR";

interface UserRow {
  _id: string;
  name: string;
  email: string;
  role: PortalRole;
  isActive?: boolean;
  isPermanent?: boolean;
  permissions?: UserPermissionsMap;
  createdAt?: string;
}

const ROLE_DESCRIPTIONS: Record<PortalRole, string> = {
  SUPER_ADMIN:
    "Full administrative access including Users & Roles and Assign Task management.",
  ADMIN:
    "Operational & reporting access across portal features (customizable per module).",
  OPERATOR:
    "Standard staff access with My Task checklist and assigned portal modules.",
};

function PermissionMatrix({
  permissions,
  disabled = false,
  onChange,
  onPresetRole,
  activeRole,
  compactHeight = false,
}: {
  permissions: UserPermissionsMap;
  disabled?: boolean;
  onChange: (next: UserPermissionsMap) => void;
  onPresetRole?: (role: PortalRole) => void;
  activeRole?: PortalRole;
  compactHeight?: boolean;
}) {
  const enabledCount = PERMISSION_MODULES.filter((m) => permissions[m.key]?.view).length;

  const toggleCell = (
    modKey: PermissionModuleKey,
    action: PermissionAction,
    checked: boolean
  ) => {
    if (disabled) return;
    const prev = permissions[modKey];
    let updated = { ...prev, [action]: checked };
    if ((action === "edit" || action === "delete") && checked) {
      updated.view = true;
    }
    if (action === "view" && !checked) {
      updated = { view: false, edit: false, delete: false };
    }
    onChange({ ...permissions, [modKey]: updated });
  };

  const setAll = (checked: boolean) => {
    if (disabled) return;
    const next = { ...permissions };
    for (const m of PERMISSION_MODULES) {
      next[m.key] = { view: checked, edit: checked, delete: checked };
    }
    onChange(next);
  };

  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-800">
              Feature Access &amp; Permissions
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                enabledCount === 0
                  ? "bg-rose-100 text-rose-700"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {enabledCount} / {PERMISSION_MODULES.length} enabled
            </span>
          </div>

          {!disabled && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setAll(true)}
                className="text-blue-600 hover:underline font-semibold cursor-pointer"
              >
                Grant All
              </button>
              <span className="text-slate-300">|</span>
              {onPresetRole && activeRole && (
                <>
                  <button
                    type="button"
                    onClick={() => onPresetRole(activeRole)}
                    className="text-slate-600 hover:underline font-medium cursor-pointer"
                  >
                    Use {activeRole} Default
                  </button>
                  <span className="text-slate-300">|</span>
                </>
              )}
              <button
                type="button"
                onClick={() => setAll(false)}
                className="text-rose-600 hover:underline font-medium cursor-pointer"
              >
                Clear All
              </button>
            </div>
          )}
        </div>

        <div
          className={`${
            compactHeight ? "max-h-72 overflow-y-auto" : ""
          } divide-y divide-slate-100`}
        >
          <div className="grid grid-cols-12 px-3.5 py-2 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sticky top-0 z-10">
            <div className="col-span-6">Module / Section</div>
            <div className="col-span-2 text-center">View</div>
            <div className="col-span-2 text-center">Add / Edit</div>
            <div className="col-span-2 text-center">Delete</div>
          </div>

          {PERMISSION_MODULES.map((m) => {
            const perm = permissions[m.key] || {
              view: false,
              edit: false,
              delete: false,
            };
            const rowActive = Boolean(perm.view);

            return (
              <div
                key={m.key}
                className={`grid grid-cols-12 items-center px-3.5 py-2.5 text-xs transition-colors ${
                  rowActive ? "bg-blue-50/20" : "hover:bg-slate-50/70"
                }`}
              >
                <div className="col-span-6 pr-2 flex items-center gap-2 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      rowActive ? "bg-blue-600" : "bg-slate-300"
                    }`}
                  />
                  <span
                    className={`truncate ${
                      rowActive
                        ? "font-semibold text-slate-900"
                        : "font-medium text-slate-600"
                    }`}
                  >
                    {m.label}
                  </span>
                </div>

                {(["view", "edit", "delete"] as const).map((action) => (
                  <div key={action} className="col-span-2 flex justify-center">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={Boolean(perm[action])}
                      onChange={(e) => toggleCell(m.key, action, e.target.checked)}
                      aria-label={`${m.label} ${action} permission`}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 cursor-pointer disabled:opacity-50"
                    />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {!disabled && enabledCount === 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>
            Select at least <strong>1 feature module</strong>. A user with 0 access cannot log into the portal.
          </span>
        </div>
      )}
    </div>
  );
}

export default function UsersRolesPage() {
  const [activeTab, setActiveTab] = useState<"directory" | "create">("directory");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedTick, setLoadedTick] = useState(-1);
  const loading = loadedTick !== refreshTick;

  // Directory filters
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | PortalRole>("ALL");

  // Create form
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "ADMIN" as PortalRole,
  });
  const [createPermissions, setCreatePermissions] = useState<UserPermissionsMap>(() =>
    getDefaultPermissions("ADMIN")
  );
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "ADMIN" as PortalRole,
    isActive: true,
  });
  const [editPermissions, setEditPermissions] = useState<UserPermissionsMap>(() =>
    getDefaultPermissions("ADMIN")
  );
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/user", { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load users.");
        setUsers(Array.isArray(data) ? data : []);
        setLoadedTick(refreshTick);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        toast.error(err instanceof Error ? err.message : "Failed to load users.");
        setLoadedTick(refreshTick);
      });
    return () => controller.abort();
  }, [refreshTick]);

  const createAccessCount = countViewableModules(createPermissions, form.role, false);
  const editAccessCount = editTarget?.isPermanent
    ? PERMISSION_MODULES.length
    : countViewableModules(editPermissions, editForm.role, false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;

    if (form.name.trim().length < 2) {
      toast.error("Full Name must be at least 2 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      toast.error("Please enter a valid Email Address.");
      return;
    }
    if (form.password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (createAccessCount === 0) {
      toast.error("Grant access to at least 1 feature module before creating a user.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          permissions: createPermissions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to create user.");
        return;
      }
      toast.success(`Account created for ${data.name}.`);
      setForm({ name: "", email: "", password: "", role: "ADMIN" });
      setCreatePermissions(getDefaultPermissions("ADMIN"));
      setRefreshTick((t) => t + 1);
      setActiveTab("directory");
    } catch {
      toast.error("Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (u: UserRow) => {
    setEditTarget(u);
    setEditForm({
      name: u.name,
      email: u.email,
      password: "",
      role: u.role,
      isActive: u.isActive !== false,
    });
    setEditPermissions(u.permissions || getDefaultPermissions(u.role));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || savingEdit) return;

    if (!editTarget.isPermanent && editAccessCount === 0) {
      toast.error("A user must retain access to at least 1 feature module.");
      return;
    }

    setSavingEdit(true);
    try {
      const payload: Record<string, unknown> = {
        id: editTarget._id,
        name: editForm.name,
        email: editForm.email,
      };
      if (editForm.password.trim()) {
        payload.password = editForm.password;
      }
      if (!editTarget.isPermanent) {
        payload.role = editForm.role;
        payload.isActive = editForm.isActive;
        payload.permissions = editPermissions;
      }

      const res = await fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to update user.");
        return;
      }
      toast.success(`Updated ${data.name}.`);
      setEditTarget(null);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to update user.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (user: UserRow) => {
    if (user.isPermanent) return;
    try {
      const res = await fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user._id, isActive: user.isActive === false }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to update account.");
        return;
      }
      toast.success(`${user.name} ${data.isActive ? "activated" : "deactivated"}.`);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to update account.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteTarget.isPermanent) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/user?id=${encodeURIComponent(deleteTarget._id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to delete account.");
        return;
      }
      toast.success(`${deleteTarget.name} removed.`);
      setDeleteTarget(null);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to delete account.");
    } finally {
      setDeleting(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
    if (
      q &&
      !u.name.toLowerCase().includes(q) &&
      !u.email.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header + Clear Workspace Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Users &amp; Role Access Control
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage portal user accounts and configure View, Edit, and Delete access per feature.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-xl bg-slate-100 p-1 gap-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("directory")}
            className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === "directory"
                ? "bg-white text-blue-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Users ({users.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("create")}
            className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === "create"
                ? "bg-white text-blue-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Create User</span>
          </button>
        </div>
      </div>

      {/* TAB 1: PORTAL USERS DIRECTORY */}
      {activeTab === "directory" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user by name or email..."
                className="h-9 pl-8 text-xs rounded-xl"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["ALL", "SUPER_ADMIN", "ADMIN", "OPERATOR"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                    roleFilter === r
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {r === "ALL" ? "All Roles" : r}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">User Details</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Assigned Features</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        Loading portal accounts...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        No users match your search filter.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const active = u.isActive !== false;
                      const p = u.permissions || getDefaultPermissions(u.role);
                      const enabledModules = PERMISSION_MODULES.filter((m) => p[m.key]?.view);

                      return (
                        <tr key={u._id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                              <span>{u.name}</span>
                              {u.isPermanent && (
                                <span
                                  title="Protected permanent Super Admin account"
                                  className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-700"
                                >
                                  <Lock className="w-2.5 h-2.5" />
                                  Permanent
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {u.email}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                              <Shield className="w-3 h-3 text-blue-600 shrink-0" />
                              {u.role}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            {u.isPermanent ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3 h-3" />
                                Full System Access
                              </span>
                            ) : enabledModules.length === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                                <AlertTriangle className="w-3 h-3" />
                                0 Access — Edit Required
                              </span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1">
                                {enabledModules.slice(0, 3).map((m) => (
                                  <span
                                    key={m.key}
                                    className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-medium"
                                  >
                                    {m.label}
                                  </span>
                                ))}
                                {enabledModules.length > 3 && (
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                    +{enabledModules.length - 3} more
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            {u.isPermanent ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                                Always Active
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(u)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                                  active
                                    ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                    : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                                }`}
                              >
                                {active ? "Active" : "Disabled"}
                              </button>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50 text-[11px] font-semibold cursor-pointer transition"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit Access
                              </button>
                              {!u.isPermanent && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(u)}
                                  title="Delete User"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CREATE NEW USER & ASSIGN ACCESS */}
      {activeTab === "create" && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Step 1: Account Details & Role */}
          <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                1. Account Credentials &amp; Role
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Enter login details and choose a starting role template.
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 block">
                  Full Name *
                </label>
                <Input
                  required
                  placeholder="Enter user full name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="h-9 text-xs rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 block">
                  Email Address *
                </label>
                <Input
                  type="email"
                  required
                  placeholder="Enter email address"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="h-9 text-xs rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 block">
                  Password (min 8 characters) *
                </label>
                <Input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Enter secure password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="h-9 text-xs rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 block">
                  Account Role Preset
                </label>
                <select
                  value={form.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as PortalRole;
                    setForm({ ...form, role: nextRole });
                    setCreatePermissions(getDefaultPermissions(nextRole));
                  }}
                  className="w-full h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 cursor-pointer"
                >
                  <option value="ADMIN">ADMIN (Management Preset)</option>
                  <option value="OPERATOR">OPERATOR (Staff Preset)</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN (Full Access)</option>
                </select>
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2 leading-relaxed">
                  {ROLE_DESCRIPTIONS[form.role]}
                </p>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2">
              <Button
                type="submit"
                disabled={creating || createAccessCount === 0}
                className="flex-1 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                Create Account ({createAccessCount} Modules)
              </Button>
            </div>
          </div>

          {/* Step 2: Clean Full-Height Permission Matrix */}
          <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                2. Assign Feature Access (Minimum 1 Required)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Toggle View, Add/Edit, and Delete per module. Enabling Edit or Delete automatically grants View.
              </p>
            </div>

            <PermissionMatrix
              permissions={createPermissions}
              onChange={setCreatePermissions}
              activeRole={form.role}
              onPresetRole={(r) => setCreatePermissions(getDefaultPermissions(r))}
            />
          </div>
        </form>
      )}

      {/* Edit User & Permissions Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open && !savingEdit) setEditTarget(null);
        }}
      >
        <DialogContent className="sm:!max-w-2xl rounded-2xl p-4 sm:p-6 max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Edit User{editTarget?.isPermanent ? " (Permanent Super Admin)" : ""}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Update account details, password, or feature-level permissions.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600">
                  Full Name
                </label>
                <Input
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600">
                  Email Address
                </label>
                <Input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600">
                  New Password (leave blank to keep)
                </label>
                <Input
                  type="password"
                  minLength={8}
                  placeholder="Min 8 characters (optional)"
                  value={editForm.password}
                  onChange={(e) =>
                    setEditForm({ ...editForm, password: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600">Role</label>
                <select
                  disabled={Boolean(editTarget?.isPermanent)}
                  value={editForm.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as PortalRole;
                    setEditForm({ ...editForm, role: nextRole });
                    setEditPermissions(getDefaultPermissions(nextRole));
                  }}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700 cursor-pointer disabled:bg-slate-100"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="OPERATOR">OPERATOR</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </div>
            </div>

            {!editTarget?.isPermanent && (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-slate-700">Account Active Status</span>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.isActive}
                    onChange={(e) =>
                      setEditForm({ ...editForm, isActive: e.target.checked })
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>{editForm.isActive ? "Active" : "Disabled"}</span>
                </label>
              </div>
            )}

            <PermissionMatrix
              permissions={editPermissions}
              disabled={Boolean(editTarget?.isPermanent)}
              onChange={setEditPermissions}
              activeRole={editForm.role}
              onPresetRole={(r) => setEditPermissions(getDefaultPermissions(r))}
              compactHeight
            />

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => setEditTarget(null)}
                className="rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  savingEdit || (!editTarget?.isPermanent && editAccessCount === 0)
                }
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer disabled:opacity-50"
              >
                {savingEdit && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                Save User Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Delete Portal User
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900">{deleteTarget?.name}</span> (
              {deleteTarget?.email})?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={deleting}
              onClick={confirmDelete}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Delete User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
