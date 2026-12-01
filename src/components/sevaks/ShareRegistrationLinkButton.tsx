"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  Clock,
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
  isExpired?: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  createdBy: string;
  lastUsedAt: string | null;
  createdAt: string | null;
  path: string;
}

export function formatInviteExpiry(
  expiresAt: string | null,
  nowMs: number
): { label: string; expired: boolean } {
  if (!expiresAt) return { label: "No expiry", expired: false };
  const targetMs = new Date(expiresAt).getTime();
  if (Number.isNaN(targetMs)) return { label: "No expiry", expired: false };
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { label: "Expired · Auto-disabled", expired: true };
  }
  const totalMins = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  const remaining =
    days > 0
      ? `${days}d ${hours}h left`
      : hours > 0
      ? `${hours}h ${mins}m left`
      : `${mins}m left`;
  return {
    label: `Auto-disables in ${remaining}`,
    expired: false,
  };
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
  const [durationValue, setDurationValue] = useState("");
  const [durationUnit, setDurationUnit] = useState<"minutes" | "hours" | "days">("hours");
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [open]);

  const loadLinks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = activeBatch ? `?batch=${encodeURIComponent(activeBatch)}` : "";
      const res = await fetch(`/api/registration-links${qs}`);
      if (!res.ok) return;
      const data = (await res.json()) as { invites?: RegistrationInviteRow[] };
      setNowMs(Date.now());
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
      const parsedDuration = Number(durationValue);
      const res = await fetch("/api/registration-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          talimBatch: activeBatch,
          label: customLabel.trim() || `Batch ${activeBatch} Self Registration`,
          durationValue:
            durationValue.trim() && !Number.isNaN(parsedDuration) && parsedDuration > 0
              ? parsedDuration
              : null,
          durationUnit,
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
      setDurationValue("");
      setNowMs(Date.now());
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
        <DialogContent className="!max-w-[95vw] sm:!max-w-xl md:!max-w-2xl rounded-2xl p-4 sm:p-6 overflow-x-hidden">
          <DialogHeader className="pr-8">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-zinc-100">
              Self-Registration Links
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Share these secure links with Sevaks so they can fill out the Registration Form for{" "}
              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                Batch {activeBatch}
              </span>{" "}
              without admin portal access.
            </DialogDescription>
          </DialogHeader>

          {/* -- Create new link form -- */}
          <div className="space-y-2 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Label (optional)"
                className="sm:col-span-5 w-full h-9 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] px-3 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
              />
              <div className="sm:col-span-7 flex flex-wrap sm:flex-nowrap items-center gap-1.5 min-w-0">
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={durationValue}
                  onChange={(e) => setDurationValue(e.target.value)}
                  placeholder="Duration"
                  title="Auto-disable after this duration (leave empty for no expiry)"
                  className="flex-1 min-w-[74px] sm:w-20 h-9 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] px-2.5 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                />
                <select
                  value={durationUnit}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDurationUnit(
                      v === "minutes" || v === "days" ? v : "hours"
                    );
                  }}
                  aria-label="Duration unit"
                  className="h-9 shrink-0 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] px-2 text-xs text-slate-900 dark:text-zinc-100 cursor-pointer"
                >
                  <option value="minutes">Minutes</option>
                  <option value="hours">Hours</option>
                  <option value="days">Days</option>
                </select>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleCreateNew()}
                  disabled={creating}
                  className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0 inline-flex items-center gap-1 shadow-xs"
                >
                  {creating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>{creating ? "Adding..." : "Add Link"}</span>
                </Button>
              </div>
            </div>
            <p className="text-[10px] text-slate-400 dark:text-zinc-500">
              Leave duration empty for a permanent link, or set minutes/hours/days to auto-disable.
            </p>
          </div>

          {/* -- Links list -- */}
          {loading ? (
            <div className="py-8 flex items-center justify-center text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading links…
            </div>
          ) : invites.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No links yet. Click <strong>Add Link</strong> above to generate one.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto overflow-x-hidden -mx-1 px-1 min-w-0">
              {invites.map((inv) => {
                const origin =
                  typeof window !== "undefined" ? window.location.origin : "";
                const fullUrl = `${origin}${inv.path}`;
                const expInfo = formatInviteExpiry(inv.expiresAt, nowMs);
                const effectivelyActive = inv.isActive && !expInfo.expired;
                return (
                  <div
                    key={inv._id}
                    className={`rounded-lg border p-2.5 space-y-1.5 transition-colors ${
                      effectivelyActive
                        ? "border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/40"
                        : "border-slate-200/60 dark:border-zinc-800/60 bg-slate-100/40 dark:bg-zinc-900/20 opacity-70"
                    }`}
                  >
                    {/* Top row: label + status badge */}
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate leading-snug">
                          {inv.label}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 text-[10px] text-slate-500 dark:text-zinc-400">
                          <span>{inv.usedCount} submission{inv.usedCount !== 1 ? "s" : ""}</span>
                          <span className="text-slate-300 dark:text-zinc-600">·</span>
                          <span
                            className={`inline-flex items-center gap-0.5 ${
                              expInfo.expired
                                ? "text-rose-600 dark:text-rose-400 font-medium"
                                : inv.expiresAt
                                ? "text-amber-600 dark:text-amber-400 font-medium"
                                : ""
                            }`}
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {expInfo.label}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleActive(inv)}
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer shrink-0 transition-colors ${
                          effectivelyActive
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20"
                            : "bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 border-slate-300 dark:border-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-700"
                        }`}
                      >
                        {effectivelyActive ? "Active" : expInfo.expired ? "Expired" : "Disabled"}
                      </button>
                    </div>

                    {/* URL row */}
                    <div className="flex items-center gap-1 min-w-0">
                      <input
                        type="text"
                        readOnly
                        value={fullUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="flex-1 min-w-0 h-7 rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d0d] px-2 text-[10px] font-mono text-slate-600 dark:text-zinc-400 select-all"
                      />
                      <button
                        type="button"
                        onClick={() => void copyFullUrl(inv)}
                        title="Copy link"
                        aria-label="Copy link"
                        className="h-7 w-7 rounded-md bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center justify-center cursor-pointer shrink-0 transition"
                      >
                        {copiedId === inv._id ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      <a
                        href={inv.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open form in new tab"
                        className="h-7 w-7 rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d0d] inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0 transition"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-zinc-500 pt-0.5">
            <span>Manage or revoke links in Settings.</span>
            <button
              type="button"
              onClick={() => void loadLinks()}
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" /> Refresh
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
