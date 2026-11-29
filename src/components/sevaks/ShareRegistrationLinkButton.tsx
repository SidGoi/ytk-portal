"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useBatch } from "@/context/BatchContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface RegistrationInviteRow {
  _id: string;
  token: string;
  talimBatch: string;
  label: string;
  isActive: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  createdBy: string;
  lastUsedAt: string | null;
  createdAt: string | null;
  path: string;
}

export function ShareRegistrationLinkButton() {
  const { selectedBatch, batches } = useBatch();
  const activeBatch = selectedBatch || batches[0]?.code || "2027F";
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [invites, setInvites] = useState<RegistrationInviteRow[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customLabel, setCustomLabel] = useState("");

  const loadLinks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = activeBatch ? `?batch=${encodeURIComponent(activeBatch)}` : "";
      const res = await fetch(`/api/registration-links${qs}`);
      if (!res.ok) return;
      const data = (await res.json()) as { invites?: RegistrationInviteRow[] };
      const list = Array.isArray(data.invites) ? data.invites : [];
      if (list.length === 0 && activeBatch) {
        const createRes = await fetch("/api/registration-links", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            talimBatch: activeBatch,
            label: `Batch ${activeBatch} Self Registration`,
          }),
        });
        if (createRes.ok) {
          const created = (await createRes.json()) as {
            invite?: RegistrationInviteRow;
          };
          if (created.invite) {
            setInvites([created.invite]);
            return;
          }
        }
      }
      setInvites(list);
    } finally {
      setLoading(false);
    }
  }, [activeBatch]);

  const handleOpen = () => {
    setOpen(true);
    void loadLinks();
  };

  const handleCreateNew = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/registration-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          talimBatch: activeBatch,
          label: customLabel.trim() || `Batch ${activeBatch} Self Registration`,
        }),
      });
      const data = (await res.json()) as {
        invite?: RegistrationInviteRow;
        error?: string;
      };
      if (!res.ok || !data.invite) {
        toast.error(data.error || "Failed to create registration link");
        return;
      }
      setCustomLabel("");
      setInvites((prev) => [data.invite!, ...prev]);
      toast.success("New self-registration link created!");
    } finally {
      setCreating(false);
    }
  };

  const copyFullUrl = async (invite: RegistrationInviteRow) => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${invite.path}`
        : invite.path;
    await navigator.clipboard.writeText(fullUrl);
    setCopiedId(invite._id);
    toast.success("Self-registration link copied to clipboard!");
    setTimeout(() => setCopiedId((prev) => (prev === invite._id ? null : prev)), 2000);
  };

  const toggleActive = async (invite: RegistrationInviteRow) => {
    const res = await fetch("/api/registration-links", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: invite._id, isActive: !invite.isActive }),
    });
    const data = (await res.json()) as {
      invite?: RegistrationInviteRow;
      error?: string;
    };
    if (!res.ok || !data.invite) {
      toast.error(data.error || "Failed to update link");
      return;
    }
    setInvites((prev) => prev.map((x) => (x._id === invite._id ? data.invite! : x)));
    toast.success(data.invite.isActive ? "Link activated" : "Link disabled");
  };

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={handleOpen}>
        <Link2 className="w-4 h-4 mr-1.5" />
        Copy Self-Registration Link
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Shareable Sevak Self-Registration Link</DialogTitle>
            <DialogDescription>
              Send this secure link to Sevaks so they can fill out only the Registration Form for{" "}
              <span className="font-semibold">Batch {activeBatch}</span> without accessing the admin portal.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder={`Link label (optional, e.g. Batch ${activeBatch} WhatsApp Invite)`}
              className="flex-1 min-w-0 h-9 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] px-3 text-xs text-slate-900 dark:text-zinc-100"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCreateNew()}
              disabled={creating}
            >
              {creating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
              ) : (
                <Plus className="w-3.5 h-3.5 mr-1" />
              )}
              New Link
            </Button>
          </div>

          {loading ? (
            <div className="py-8 flex items-center justify-center text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading links...
            </div>
          ) : invites.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No links found yet. Click &quot;New Link&quot; above.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {invites.map((inv) => {
                const origin =
                  typeof window !== "undefined" ? window.location.origin : "";
                const fullUrl = `${origin}${inv.path}`;
                return (
                  <div
                    key={inv._id}
                    className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#141414] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                          {inv.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Batch {inv.talimBatch} · {inv.usedCount} submission(s)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleActive(inv)}
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer ${
                          inv.isActive
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                            : "bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-300 dark:border-zinc-700"
                        }`}
                      >
                        {inv.isActive ? "Active" : "Disabled"}
                      </button>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                      <input
                        type="text"
                        readOnly
                        value={fullUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="flex-1 min-w-0 w-full sm:w-auto h-8 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d0d] px-2.5 text-[11px] font-mono text-slate-600 dark:text-zinc-300"
                      />
                      <button
                        type="button"
                        onClick={() => void copyFullUrl(inv)}
                        className="h-8 px-2.5 rounded-lg bg-brand text-white text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer shrink-0"
                      >
                        {copiedId === inv._id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === inv._id ? "Copied" : "Copy"}
                      </button>
                      <a
                        href={inv.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open Public Form"
                        className="h-8 w-8 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d0d] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-brand shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
            <span>Manage or revoke all links anytime in Settings.</span>
            <button
              type="button"
              onClick={() => void loadLinks()}
              className="inline-flex items-center gap-1 text-brand hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
