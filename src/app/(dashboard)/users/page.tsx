"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Shield, UserPlus, Trash2, Loader2 } from "lucide-react";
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

interface UserRow {
  _id: string;
  name: string;
  email: string;
  role: "SUPER_ADMIN" | "ADMIN" | "OPERATOR";
  isActive?: boolean;
  createdAt?: string;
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
    role: "ADMIN" as "SUPER_ADMIN" | "ADMIN" | "OPERATOR",
  });
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/user", { signal: controller.signal })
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
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to create user.");
        return;
      }
      toast.success(`Account created for ${data.name}.`);
      setForm({ name: "", email: "", password: "", role: "ADMIN" });
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (user: UserRow) => {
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

  const handleRoleChange = async (user: UserRow, nextRole: UserRow["role"]) => {
    if (user.role === nextRole) return;
    try {
      const res = await fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user._id, role: nextRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to update role.");
        return;
      }
      toast.success(`Updated ${user.name}'s role to ${nextRole}.`);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to update role.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          Users &amp; Role Access Control
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage Super Admin, Admin, and Operator accounts, roles, and active status.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleCreate}
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3 h-fit"
        >
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-600" />
            Add Portal User
          </h2>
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
            onChange={(e) =>
              setForm({
                ...form,
                role: e.target.value as "SUPER_ADMIN" | "ADMIN" | "OPERATOR",
              })
            }
            className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700 cursor-pointer"
          >
            <option value="ADMIN">ADMIN</option>
            <option value="OPERATOR">OPERATOR</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
          </select>
          <Button
            type="submit"
            disabled={creating}
            className="w-full h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer"
          >
            {creating && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            Create Account
          </Button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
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
                    return (
                      <tr key={u._id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-medium text-slate-900">{u.name}</td>
                        <td className="py-3 px-4 text-slate-600">{u.email}</td>
                        <td className="py-3 px-4">
                          <div className="inline-flex items-center gap-1">
                            <Shield className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleRoleChange(
                                  u,
                                  e.target.value as UserRow["role"]
                                )
                              }
                              className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700 cursor-pointer"
                            >
                              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                              <option value="ADMIN">ADMIN</option>
                              <option value="OPERATOR">OPERATOR</option>
                            </select>
                          </div>
                        </td>
                        <td className="py-3 px-4">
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
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            title="Delete User"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
