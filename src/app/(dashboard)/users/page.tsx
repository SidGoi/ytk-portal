"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Shield,
  UserPlus,
  Trash2,
  Loader2,
  Pencil,
  Lock,
  Check,
} from "lucide-react";
import {
  PERMISSION_MODULES,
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

function PermissionMatrix({
  permissions,
  disabled = false,
  onChange,
  onPresetRole,
  activeRole,
}: {
  permissions: UserPermissionsMap;
  disabled?: boolean;
  onChange: (next: UserPermissionsMap) => void;
  onPresetRole?: (role: PortalRole) => void;
  activeRole?: PortalRole;
}) {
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
    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-700">
          Feature Access &amp; CRUD Permissions
        </span>
        {!disabled && (
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setAll(true)}
              className="text-blue-600 hover:underline font-medium cursor-pointer"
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
                  Reset to {activeRole} Default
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
      <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
        <div className="grid grid-cols-12 px-3 py-1.5 bg-slate-50/50 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sticky top-0">
          <div className="col-span-6">Feature / Module</div>
          <div className="col-span-2 text-center">View / Show</div>
          <div className="col-span-2 text-center">Edit / Add</div>
          <div className="col-span-2 text-center">Delete</div>
        </div>
        {PERMISSION_MODULES.map((m) => {
          const perm = permissions[m.key] || { view: false, edit: false, delete: false };
          return (
            <div
              key={m.key}
              className="grid grid-cols-12 items-center px-3 py-2 text-xs hover:bg-slate-50/70"
            >
              <div className="col-span-6 font-medium text-slate-800 pr-2 truncate">
                {m.label}
              </div>
              {(["view", "edit", "delete"] as const).map((action) => (
                <div key={action} className="col-span-2 flex justify-center">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={Boolean(perm[action])}
                    onChange={(e) => toggleCell(m.key, action, e.target.checked)}
                    aria-label={`${m.label} ${action} permission`}
                    className="rounded border-slate-300 text-blue-600 cursor-pointer disabled:opacity-50"
                  />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function UsersRolesPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedTick, setLoadedTick] = useState(-1);
  const loading = loadedTick !== refreshTick;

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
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
      toast.success(
        `${user.name} ${data.isActive ? "activated" : "deactivated"}.`
      );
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

  const countVisibleModules = (u: UserRow) => {
    const p = u.permissions || getDefaultPermissions(u.role);
    return PERMISSION_MODULES.filter((m) => p[m.key]?.view).length;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          Users &amp; Role Access Control
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Create and edit portal users with granular View, Edit, and Delete access per feature.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCreate}
          className="xl:col-span-5 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3"
        >
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-600" />
            Add Portal User
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Input
              required
              placeholder="Full Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="h-9 text-xs"
            />
            <Input
              type="email"
              required
              placeholder="Email Address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="h-9 text-xs"
            />
            <Input
              type="password"
              required
              minLength={8}
              placeholder="Password (min 8 chars)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="h-9 text-xs"
            />
            <select
              value={form.role}
              onChange={(e) => {
                const nextRole = e.target.value as PortalRole;
                setForm({ ...form, role: nextRole });
                setCreatePermissions(getDefaultPermissions(nextRole));
              }}
              className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700 cursor-pointer"
            >
              <option value="ADMIN">ADMIN</option>
              <option value="OPERATOR">OPERATOR</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </select>
          </div>

          <PermissionMatrix
            permissions={createPermissions}
            onChange={setCreatePermissions}
            activeRole={form.role}
            onPresetRole={(r) => setCreatePermissions(getDefaultPermissions(r))}
          />

          <Button
            type="submit"
            disabled={creating}
            className="w-full h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer"
          >
            {creating && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            Create Account
          </Button>
        </form>

        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Access</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Loading portal accounts...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const active = u.isActive !== false;
                    const visibleCount = countVisibleModules(u);
                    return (
                      <tr key={u._id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 font-medium text-slate-900">
                            <span>{u.name}</span>
                            {u.isPermanent && (
                              <span
                                title="Permanent Master Account"
                                className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-700"
                              >
                                <Lock className="w-2.5 h-2.5" />
                                Permanent
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">
                            <Shield className="w-3 h-3 text-blue-600 shrink-0" />
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-[11px] text-slate-600 font-medium">
                            {u.isPermanent
                              ? "Full System Access"
                              : `${visibleCount} / ${PERMISSION_MODULES.length} features`}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {u.isPermanent ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                              <Check className="w-3 h-3" />
                              Always Active
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                                active
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {active ? "Active" : "Disabled"}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              title="Edit User & Permissions"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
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

      {/* Edit User & Permissions Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open && !savingEdit) setEditTarget(null);
        }}
      >
        <DialogContent className="!max-w-xl rounded-2xl p-6">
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
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600">
                  Role
                </label>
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
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs">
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
                disabled={savingEdit}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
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
