"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { useAccentTheme } from "@/components/providers/ThemeProvider";
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_COLOR,
  normalizeHexColor,
} from "@/lib/themeColors";
import { useBatch } from "@/context/BatchContext";
import {
  formatInviteExpiry,
  type RegistrationInviteRow,
} from "@/components/sevaks/ShareRegistrationLinkButton";
import { AppSelect } from "@/components/ui/AppSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { InviteLinksSkeleton } from "@/components/ui/PageSkeletons";
import {
  Sun,
  Moon,
  Monitor,
  Check,
  Clock,
  Palette,
  Link2,
  ShieldCheck,
  Database,
  CalendarCheck,
  SlidersHorizontal,
  Copy,
  Plus,
  RefreshCw,
  Trash2,
  ExternalLink,
  KeyRound,
  Loader2,
  RotateCw,
  Pipette,
  RotateCcw,
  Cloud,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
} from "lucide-react";

type ThemeChoice = "light" | "dark" | "system";

interface SystemStatusPayload {
  databaseConnected: boolean;
  activeBatches: string[];
  batchViewsCount: number;
  batchViews: string[];
  attendanceApiConfigured: boolean;
  counts: {
    sevaks: number;
    exams: number;
    classrooms: number;
    rooms: number;
    allocations: number;
    groups: number;
  };
  user?: {
    name: string;
    email: string;
    role: string;
  };
}

interface WorkspacePrefs {
  defaultPageSize: number;
  compactTables: boolean;
  confirmDestructiveActions: boolean;
}

interface CloudinaryStatusPayload {
  configured: boolean;
  source: "env" | "database" | "invalid_placeholder" | "missing";
  cloudName: string;
  maskedApiKey: string;
  hasSecret: boolean;
  issue: string | null;
  envStatus: "valid" | "placeholder" | "missing";
  placeholderVars: string[];
  missingVars: string[];
  dbConfigured: boolean;
  dbUpdatedAt: string | null;
  dbUpdatedBy: string | null;
}

const PREFS_STORAGE_KEY = "ytk_workspace_prefs";

const DEFAULT_PREFS: WorkspacePrefs = {
  defaultPageSize: 20,
  compactTables: false,
  confirmDestructiveActions: true,
};

const emptySubscribe = () => () => {};

function useIsMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const THEME_OPTIONS: {
  id: ThemeChoice;
  title: string;
  description: string;
  icon: typeof Sun;
}[] = [
  {
    id: "light",
    title: "Light",
    description: "Bright, crisp white surfaces for daytime clarity.",
    icon: Sun,
  },
  {
    id: "dark",
    title: "Dark",
    description: "Pure black and dark charcoal (#111/#222) surfaces to reduce eye strain.",
    icon: Moon,
  },
  {
    id: "system",
    title: "System",
    description: "Automatically follows your device appearance preference.",
    icon: Monitor,
  },
];

export default function SettingsPage() {
  const mounted = useIsMounted();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { accentColor, palette, setAccentColor, resetAccentColor } = useAccentTheme();
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const { selectedBatch, batches } = useBatch();
  const activeBatch = selectedBatch || batches[0]?.code || "2027F";

  // Registration Links State
  const [invites, setInvites] = useState<RegistrationInviteRow[]>([]);
  const [linksLoading, setLinksLoading] = useState(true);
  const [creatingLink, setCreatingLink] = useState(false);
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkMaxUses, setNewLinkMaxUses] = useState("");
  const [newLinkDuration, setNewLinkDuration] = useState("");
  const [newLinkDurationUnit, setNewLinkDurationUnit] = useState<"minutes" | "hours" | "days">("hours");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Security / Password State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // DB & System Status State
  const [systemStatus, setSystemStatus] = useState<SystemStatusPayload | null>(null);
  const [syncingViews, setSyncingViews] = useState(false);

  // Cloud Media Storage (Cloudinary) State
  const [cloudStatus, setCloudStatus] = useState<CloudinaryStatusPayload | null>(null);
  const [cloudNameInput, setCloudNameInput] = useState("");
  const [cloudApiKeyInput, setCloudApiKeyInput] = useState("");
  const [cloudApiSecretInput, setCloudApiSecretInput] = useState("");
  const [showCloudSecret, setShowCloudSecret] = useState(false);
  const [savingCloud, setSavingCloud] = useState(false);
  const [verifyingCloud, setVerifyingCloud] = useState(false);
  const [clearingCloud, setClearingCloud] = useState(false);
  const [confirmClearCloud, setConfirmClearCloud] = useState(false);

  // Local Preferences State
  const [prefs, setPrefs] = useState<WorkspacePrefs>(() => {
    if (typeof window === "undefined") return DEFAULT_PREFS;
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<WorkspacePrefs>) };
    } catch {
      // ignore invalid stored JSON
    }
    return DEFAULT_PREFS;
  });

  const currentTheme: ThemeChoice =
    mounted && (theme === "light" || theme === "dark" || theme === "system")
      ? theme
      : "system";

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/registration-links"),
      fetch("/api/settings/status"),
      fetch("/api/settings/cloudinary", { cache: "no-store" }),
    ])
      .then(async ([linksRes, statusRes, cloudRes]) => {
        if (!active) return;
        if (linksRes.ok) {
          const data = (await linksRes.json()) as {
            invites?: RegistrationInviteRow[];
          };
          setInvites(Array.isArray(data.invites) ? data.invites : []);
        }
        if (statusRes.ok) {
          const statusData = (await statusRes.json()) as SystemStatusPayload;
          setSystemStatus(statusData);
        }
        if (cloudRes.ok) {
          const cloudData = (await cloudRes.json()) as CloudinaryStatusPayload;
          setCloudStatus(cloudData);
          if (cloudData.cloudName) {
            setCloudNameInput(cloudData.cloudName);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLinksLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectTheme = (next: ThemeChoice) => {
    setTheme(next);
    const label =
      next === "system"
        ? "System default theme"
        : next === "dark"
        ? "Dark mode"
        : "Light mode";
    toast.success(`Switched to ${label}.`);
  };

  const activePreset = ACCENT_PRESETS.find(
    (p) => p.hex.toLowerCase() === accentColor.toLowerCase()
  );

  const handleSelectAccent = (hex: string, label?: string) => {
    setHexDraft(null);
    setAccentColor(hex);
    toast.success(
      label ? `Theme color changed to ${label}.` : `Theme color set to ${hex.toUpperCase()}.`
    );
  };

  const handleHexInputChange = (raw: string) => {
    setHexDraft(raw);
    const cleaned = raw.trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      const normalized = `#${cleaned.toLowerCase()}`;
      setAccentColor(normalized);
      setHexDraft(null);
    }
  };

  const handleHexInputBlur = () => {
    if (hexDraft === null) return;
    const normalized = normalizeHexColor(hexDraft);
    if (normalized) {
      setAccentColor(normalized);
      toast.success(`Theme color set to ${normalized.toUpperCase()}.`);
    }
    setHexDraft(null);
  };

  const handleResetAccent = () => {
    setHexDraft(null);
    resetAccentColor();
    toast.success("Theme color reset to Royal Blue.");
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingLink(true);
    try {
      const parsedMaxUses = Number(newLinkMaxUses);
      const parsedDuration = Number(newLinkDuration);
      const res = await fetch("/api/registration-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          talimBatch: activeBatch,
          label: newLinkLabel.trim() || `Batch ${activeBatch} Self Registration`,
          durationValue:
            newLinkDuration.trim() && !Number.isNaN(parsedDuration) && parsedDuration > 0
              ? parsedDuration
              : null,
          durationUnit: newLinkDurationUnit,
          maxUses:
            newLinkMaxUses.trim() && !Number.isNaN(parsedMaxUses) && parsedMaxUses > 0
              ? Math.floor(parsedMaxUses)
              : null,
        }),
      });
      const data = (await res.json()) as {
        invite?: RegistrationInviteRow;
        error?: string;
      };
      if (!res.ok || !data.invite) {
        toast.error(data.error || "Failed to generate link.");
        return;
      }
      setInvites((prev) => [data.invite!, ...prev]);
      setNewLinkLabel("");
      setNewLinkMaxUses("");
      setNewLinkDuration("");
      setNowMs(Date.now());
      toast.success("Self-registration invite link created!");
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCopyInvite = async (invite: RegistrationInviteRow) => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${invite.path}`
        : invite.path;
    await navigator.clipboard.writeText(fullUrl);
    setCopiedId(invite._id);
    toast.success("Registration link copied!");
    setTimeout(() => setCopiedId((curr) => (curr === invite._id ? null : curr)), 2000);
  };

  const handlePatchInvite = async (
    invite: RegistrationInviteRow,
    patch: { isActive?: boolean; regenerate?: boolean }
  ) => {
    const res = await fetch("/api/registration-links", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: invite._id, ...patch }),
    });
    const data = (await res.json()) as {
      invite?: RegistrationInviteRow;
      error?: string;
    };
    if (!res.ok || !data.invite) {
      toast.error(data.error || "Could not update registration link.");
      return;
    }
    setInvites((prev) => prev.map((x) => (x._id === invite._id ? data.invite! : x)));
    toast.success(
      patch.regenerate
        ? "Token rotated — previous link invalidated."
        : data.invite.isActive
        ? "Link enabled."
        : "Link disabled."
    );
  };

  const handleDeleteInvite = async (id: string) => {
    const res = await fetch(`/api/registration-links?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok) {
      toast.error(data.error || "Failed to delete invite link.");
      return;
    }
    setInvites((prev) => prev.filter((x) => x._id !== id));
    toast.success("Invite link deleted.");
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    setUpdatingPassword(true);
    try {
      const res = await fetch("/api/user/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok) {
        toast.error(data.error || "Failed to change password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated securely.");
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSyncBatchViews = async () => {
    setSyncingViews(true);
    try {
      const res = await fetch("/api/settings/status", { method: "POST" });
      const data = (await res.json()) as SystemStatusPayload & { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Failed to synchronize batch views.");
        return;
      }
      setSystemStatus((prev) => ({ ...prev, ...data }));
      toast.success("MongoDB batch separation views verified and synced.");
    } finally {
      setSyncingViews(false);
    }
  };

  const updatePref = <K extends keyof WorkspacePrefs>(
    key: K,
    value: WorkspacePrefs[K]
  ) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      }
      return next;
    });
    toast.success("Workspace preference saved.");
  };

  const handleVerifyCloudinary = async () => {
    setVerifyingCloud(true);
    try {
      const res = await fetch("/api/settings/cloudinary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify" }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        error?: string;
        status?: CloudinaryStatusPayload;
      };
      if (data.status) setCloudStatus(data.status);
      if (!res.ok || !data.verified) {
        toast.error(data.error || "Cloudinary connection verification failed.");
        return;
      }
      toast.success("Cloudinary credentials verified — uploads are ready.");
    } finally {
      setVerifyingCloud(false);
    }
  };

  const handleSaveCloudinary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !cloudNameInput.trim() ||
      !cloudApiKeyInput.trim() ||
      !cloudApiSecretInput.trim()
    ) {
      toast.error("Please enter Cloud Name, API Key, and API Secret.");
      return;
    }
    setSavingCloud(true);
    try {
      const res = await fetch("/api/settings/cloudinary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cloudName: cloudNameInput.trim(),
          apiKey: cloudApiKeyInput.trim(),
          apiSecret: cloudApiSecretInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        saved?: boolean;
        error?: string;
        status?: CloudinaryStatusPayload;
      };
      if (!res.ok || !data.saved) {
        toast.error(data.error || "Could not verify or save Cloudinary keys.");
        return;
      }
      if (data.status) setCloudStatus(data.status);
      setCloudApiKeyInput("");
      setCloudApiSecretInput("");
      setShowCloudSecret(false);
      toast.success("Cloudinary credentials verified and saved to portal database!");
    } finally {
      setSavingCloud(false);
    }
  };

  const handleClearDbCloudinary = async () => {
    setClearingCloud(true);
    try {
      const res = await fetch("/api/settings/cloudinary", { method: "DELETE" });
      const data = (await res.json()) as {
        deleted?: boolean;
        error?: string;
        status?: CloudinaryStatusPayload;
      };
      if (!res.ok) {
        toast.error(data.error || "Failed to remove database credentials.");
        return;
      }
      if (data.status) setCloudStatus(data.status);
      setConfirmClearCloud(false);
      toast.success("Saved database Cloudinary fallback removed.");
    } finally {
      setClearingCloud(false);
    }
  };

  const isSuperAdmin = systemStatus?.user?.role === "SUPER_ADMIN";
  const isAdmin =
    isSuperAdmin ||
    systemStatus?.user?.role === "ADMIN";

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-zinc-100">
          Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
          Manage appearance, self-registration invite links, account security, database organization, and portal preferences.
        </p>
      </div>

      {/* 1. Appearance / Theme Card */}
      <div className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Appearance &amp; Theme
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Choose how Yuva Talim Kendra Portal looks across all pages.
              </p>
            </div>
          </div>

          {mounted && (
            <span className="rounded-lg bg-slate-100 dark:bg-[#1a1a1a] border border-slate-200 dark:border-zinc-800 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
              Active:{" "}
              <span className="font-semibold text-slate-900 dark:text-zinc-100 capitalize">
                {currentTheme}
              </span>
              {currentTheme === "system" && resolvedTheme ? (
                <span className="text-slate-500 dark:text-zinc-400">
                  {" "}
                  ({resolvedTheme === "dark" ? "Dark" : "Light"})
                </span>
              ) : null}
            </span>
          )}
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = mounted && currentTheme === option.id;

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectTheme(option.id)}
                aria-pressed={isSelected}
                className={`group text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                  isSelected
                    ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 ring-2 ring-blue-500/20"
                    : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141414] hover:border-slate-300 dark:hover:border-zinc-700"
                }`}
              >
                <div className="mb-3.5 rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-800 h-24 flex">
                  {option.id === "light" && (
                    <div
                      className="w-full h-full p-2.5 flex gap-2"
                      style={{ backgroundColor: "#f8fafc" }}
                    >
                      <div
                        className="w-7 rounded-md p-1 space-y-1"
                        style={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}
                      >
                        <div
                          className="h-1.5 w-full rounded"
                          style={{ backgroundColor: mounted ? palette[500] : "#3b82f6" }}
                        />
                        <div className="h-1 w-4 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                        <div className="h-1 w-4 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                      </div>
                      <div
                        className="flex-1 rounded-md p-2 space-y-1.5"
                        style={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}
                      >
                        <div className="h-2 w-1/2 rounded" style={{ backgroundColor: "#334155" }} />
                        <div className="h-1.5 w-3/4 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                        <div className="h-5 w-full rounded mt-2" style={{ backgroundColor: "#f1f5f9" }} />
                      </div>
                    </div>
                  )}

                  {option.id === "dark" && (
                    <div
                      className="w-full h-full p-2.5 flex gap-2"
                      style={{ backgroundColor: "#000000" }}
                    >
                      <div
                        className="w-7 rounded-md p-1 space-y-1"
                        style={{ backgroundColor: "#111111", border: "1px solid #262626" }}
                      >
                        <div
                          className="h-1.5 w-full rounded"
                          style={{ backgroundColor: mounted ? palette[400] : "#e5e5e5" }}
                        />
                        <div className="h-1 w-4 rounded" style={{ backgroundColor: "#333333" }} />
                        <div className="h-1 w-4 rounded" style={{ backgroundColor: "#333333" }} />
                      </div>
                      <div
                        className="flex-1 rounded-md p-2 space-y-1.5"
                        style={{ backgroundColor: "#111111", border: "1px solid #262626" }}
                      >
                        <div className="h-2 w-1/2 rounded" style={{ backgroundColor: "#e5e5e5" }} />
                        <div className="h-1.5 w-3/4 rounded" style={{ backgroundColor: "#333333" }} />
                        <div className="h-5 w-full rounded mt-2" style={{ backgroundColor: "#222222" }} />
                      </div>
                    </div>
                  )}

                  {option.id === "system" && (
                    <div className="w-full h-full flex">
                      <div
                        className="w-1/2 h-full p-2 flex flex-col gap-1.5"
                        style={{ backgroundColor: "#f8fafc" }}
                      >
                        <div className="h-2 w-3/4 rounded" style={{ backgroundColor: "#334155" }} />
                        <div
                          className="flex-1 rounded p-1.5 space-y-1"
                          style={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}
                        >
                          <div
                            className="h-1.5 w-full rounded"
                            style={{ backgroundColor: mounted ? palette[500] : "#3b82f6" }}
                          />
                          <div className="h-1.5 w-2/3 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                        </div>
                      </div>
                      <div
                        className="w-1/2 h-full p-2 flex flex-col gap-1.5"
                        style={{ backgroundColor: "#000000" }}
                      >
                        <div className="h-2 w-3/4 rounded" style={{ backgroundColor: "#e5e5e5" }} />
                        <div
                          className="flex-1 rounded p-1.5 space-y-1"
                          style={{ backgroundColor: "#111111", border: "1px solid #262626" }}
                        >
                          <div
                            className="h-1.5 w-full rounded"
                            style={{ backgroundColor: mounted ? palette[400] : "#e5e5e5" }}
                          />
                          <div className="h-1.5 w-2/3 rounded" style={{ backgroundColor: "#222222" }} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                        isSelected
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      {option.title}
                    </span>
                  </div>

                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-2 leading-relaxed">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Accent Color Panel */}
        <div className="px-5 pb-5 pt-4 border-t border-slate-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Pipette className="w-3.5 h-3.5 text-blue-600" />
                UI Color Panel &amp; Accent Palette
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Pick a preset swatch or choose any custom color — buttons, active sidebar items, badges, tabs, and highlights update across the portal.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {mounted && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#1a1a1a] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-300">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/10"
                    style={{ backgroundColor: accentColor }}
                  />
                  {activePreset ? activePreset.name : "Custom"}{" "}
                  <span className="font-mono text-slate-500 dark:text-zinc-400">
                    {accentColor.toUpperCase()}
                  </span>
                </span>
              )}
              {mounted && accentColor.toLowerCase() !== DEFAULT_ACCENT_COLOR && (
                <button
                  type="button"
                  onClick={handleResetAccent}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-800 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Preset Swatches + Custom Picker */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#141414] p-4 space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2.5">
                  Preset Color Swatches
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {ACCENT_PRESETS.map((preset) => {
                    const selected =
                      mounted && accentColor.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectAccent(preset.hex, preset.name)}
                        title={`${preset.name} (${preset.hex})`}
                        aria-label={`Select ${preset.name} theme color`}
                        aria-pressed={selected}
                        className={`group relative flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                          selected
                            ? "border-blue-500 bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-xs ring-2 ring-blue-500/20"
                            : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-zinc-700"
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center ring-1 ring-black/15"
                          style={{ backgroundColor: preset.hex }}
                        >
                          {selected && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                        </span>
                        <span className="text-[11px]">{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Spectrum Picker & Hex Code */}
              <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="relative flex items-center gap-2.5 cursor-pointer">
                    <span
                      className="w-10 h-10 rounded-xl border-2 border-white dark:border-zinc-700 shadow-sm ring-1 ring-slate-300 dark:ring-zinc-700 block cursor-pointer"
                      style={{ backgroundColor: mounted ? accentColor : DEFAULT_ACCENT_COLOR }}
                    />
                    <input
                      type="color"
                      value={mounted ? accentColor : DEFAULT_ACCENT_COLOR}
                      onChange={(e) => setAccentColor(e.target.value)}
                      aria-label="Custom accent color picker"
                      className="sr-only"
                    />
                    <div>
                      <span className="block text-xs font-semibold text-slate-800 dark:text-zinc-200">
                        Custom Color Spectrum
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-zinc-400">
                        Click tile to pick any color
                      </span>
                    </div>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="accent-hex-input"
                    className="text-[11px] font-medium text-slate-500 dark:text-zinc-400"
                  >
                    Hex:
                  </label>
                  <input
                    id="accent-hex-input"
                    type="text"
                    maxLength={7}
                    value={mounted ? hexDraft ?? accentColor.toUpperCase() : "#2563EB"}
                    onChange={(e) => handleHexInputChange(e.target.value)}
                    onBlur={handleHexInputBlur}
                    placeholder="#2563EB"
                    className="w-24 h-8 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 font-mono text-xs text-slate-900 dark:text-zinc-100 uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Live UI Component Preview */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141414] p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2.5">
                  Live UI Preview
                </p>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 text-white px-3 py-1.5 text-xs font-semibold shadow-xs">
                      Primary Action
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                      Active Sidebar Tab
                    </span>
                    <span className="inline-flex items-center rounded-full bg-blue-100 dark:bg-blue-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                      Badge
                    </span>
                  </div>

                  <div className="rounded-lg border border-blue-500/40 bg-blue-50/40 dark:bg-blue-950/20 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-blue-800 dark:text-blue-300">
                        Active Focus &amp; Progress
                      </span>
                      <span className="font-semibold text-blue-600">72%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                      <div className="h-full w-[72%] rounded-full bg-blue-600 transition-all" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Generated 6-stop shade bar */}
              <div>
                <p className="text-[10px] text-slate-400 dark:text-zinc-500 mb-1">
                  Auto-generated UI shade scale
                </p>
                <div className="grid grid-cols-6 gap-1 h-4 rounded-md overflow-hidden border border-slate-200 dark:border-zinc-800">
                  {([50, 100, 300, 500, 600, 800] as const).map((stop) => (
                    <div
                      key={stop}
                      title={`Shade ${stop}: ${mounted ? palette[stop] : ""}`}
                      style={{ backgroundColor: mounted ? palette[stop] : undefined }}
                      className="h-full"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Self-Registration Invite Links */}
      <div className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Public Sevak Self-Registration Links
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Generate isolated registration-only URLs so Sevaks can submit details without accessing the admin portal.
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/60 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
            Target Batch: {activeBatch}
          </span>
        </div>

        <div className="p-5 space-y-4">
          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={newLinkLabel}
              onChange={(e) => setNewLinkLabel(e.target.value)}
              placeholder={`Label (e.g. Batch ${activeBatch} Sevak Form)`}
              className="sm:col-span-4 h-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-3 text-xs text-slate-900 dark:text-zinc-100"
            />
            <div className="sm:col-span-4 flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                step="any"
                value={newLinkDuration}
                onChange={(e) => setNewLinkDuration(e.target.value)}
                placeholder="Auto-disable (opt.)"
                title="Leave empty for permanent link, or enter minutes/hours/days"
                className="flex-1 min-w-0 h-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-3 text-xs text-slate-900 dark:text-zinc-100"
              />
              <AppSelect
                value={newLinkDurationUnit}
                onValueChange={(v) =>
                  setNewLinkDurationUnit(
                    v === "minutes" || v === "days" ? v : "hours"
                  )
                }
                aria-label="Link expiration unit"
                className="h-10 rounded-xl border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-2.5 text-xs"
                options={[
                  { value: "minutes", label: "Minutes" },
                  { value: "hours", label: "Hours" },
                  { value: "days", label: "Days" },
                ]}
              />
            </div>
            <input
              type="number"
              min={1}
              value={newLinkMaxUses}
              onChange={(e) => setNewLinkMaxUses(e.target.value)}
              placeholder="Max uses (opt.)"
              className="sm:col-span-2 h-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-3 text-xs text-slate-900 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={creatingLink}
              className="sm:col-span-2 h-10 rounded-xl bg-brand text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {creatingLink ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              Create Link
            </button>
          </form>

          {linksLoading ? (
            <InviteLinksSkeleton count={3} />
          ) : invites.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
              No invite links generated yet. Create one above to share with incoming Sevaks.
            </div>
          ) : (
            <div className="space-y-2.5">
              {invites.map((inv) => {
                const origin =
                  typeof window !== "undefined" ? window.location.origin : "";
                const fullUrl = `${origin}${inv.path}`;
                const expInfo = formatInviteExpiry(inv.expiresAt, nowMs);
                const effectivelyActive = inv.isActive && !expInfo.expired;
                return (
                  <div
                    key={inv._id}
                    className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#161616] p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                          {inv.label}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                          <span>
                            Batch {inv.talimBatch} · {inv.usedCount}
                            {inv.maxUses ? `/${inv.maxUses}` : ""} used · Created by {inv.createdBy || "Admin"}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 ${
                              expInfo.expired
                                ? "text-rose-600 dark:text-rose-400 font-medium"
                                : inv.expiresAt
                                ? "text-amber-600 dark:text-amber-400 font-medium"
                                : ""
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {expInfo.label}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void handlePatchInvite(inv, { isActive: !effectivelyActive })
                              }
                              className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer ${
                                effectivelyActive
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                  : "bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-300 dark:border-zinc-700"
                              }`}
                            >
                              {effectivelyActive ? "Active" : expInfo.expired ? "Expired" : "Disabled"}
                            </button>
                            <button
                              type="button"
                              title="Rotate token"
                              onClick={() =>
                                void handlePatchInvite(inv, { regenerate: true })
                              }
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] text-slate-600 dark:text-zinc-300 hover:text-brand cursor-pointer"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete invite link"
                              onClick={() => void handleDeleteInvite(inv._id)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={fullUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="flex-1 min-w-0 w-full sm:w-auto h-8 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] px-2.5 text-[11px] font-mono text-slate-600 dark:text-zinc-300"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite(inv)}
                        className="h-8 px-3 rounded-lg bg-brand text-white text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer shrink-0"
                      >
                        {copiedId === inv._id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === inv._id ? "Copied" : "Copy URL"}
                      </button>
                      <a
                        href={inv.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open Public Form"
                        className="h-8 w-8 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-brand shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 3. Account Security & Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Account Security */}
        <div className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Account Security
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {systemStatus?.user?.email
                    ? `${systemStatus.user.name} (${systemStatus.user.role})`
                    : "Update your login password"}
                </p>
              </div>
            </div>
            {systemStatus?.user?.role === "SUPER_ADMIN" && (
              <Link
                href="/users"
                className="text-xs font-medium text-brand hover:underline"
              >
                Users &amp; Roles
              </Link>
            )}
          </div>

          <form onSubmit={handleUpdatePassword} className="p-5 space-y-3">
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-3 text-xs text-slate-900 dark:text-zinc-100"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-3 text-xs text-slate-900 dark:text-zinc-100"
              />
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-3 text-xs text-slate-900 dark:text-zinc-100"
              />
            </div>
            <button
              type="submit"
              disabled={updatingPassword}
              className="h-9 px-4 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-black text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {updatingPassword ? "Updating..." : "Change Password"}
            </button>
          </form>
        </div>

        {/* Workspace Preferences + Attendance API */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-zinc-800 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Portal Preferences
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Saved locally for this browser session.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-zinc-100">
                    Default Directory Page Size
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Rows shown per page in Sevak Directory
                  </p>
                </div>
                <AppSelect
                  value={String(prefs.defaultPageSize)}
                  onValueChange={(v) => updatePref("defaultPageSize", Number(v))}
                  aria-label="Default directory page size"
                  className="h-9 rounded-lg border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-2.5 text-xs"
                  options={[
                    { value: "20", label: "20 rows" },
                    { value: "50", label: "50 rows" },
                    { value: "100", label: "100 rows" },
                  ]}
                />
              </div>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-zinc-100">
                    Compact Table Spacing
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Show denser rows on wide desktop screens
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.compactTables}
                  onChange={(e) => updatePref("compactTables", e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-600"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-zinc-100">
                    Confirm Destructive Actions
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Prompt before deleting records or revoking access
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.confirmDestructiveActions}
                  onChange={(e) =>
                    updatePref("confirmDestructiveActions", e.target.checked)
                  }
                  className="w-4 h-4 rounded accent-blue-600"
                />
              </label>
            </div>
          </div>

          {/* External Attendance Integration */}
          <div className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs p-5 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                <CalendarCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  External Attendance Integration
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  {systemStatus?.attendanceApiConfigured
                    ? "Connected via ATTENDANCE_API_URL environment variable."
                    : "Pending connection. Set ATTENDANCE_API_URL in .env.local when ready."}
                </p>
                <Link
                  href="/attendance"
                  className="inline-block text-xs font-medium text-brand hover:underline mt-1.5"
                >
                  Open Attendance Module →
                </Link>
              </div>
            </div>
            <span
              className={`shrink-0 text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
                systemStatus?.attendanceApiConfigured
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800"
              }`}
            >
              {systemStatus?.attendanceApiConfigured ? "Connected" : "Blank / Ready"}
            </span>
          </div>
        </div>
      </div>

      {/* 4. Database & Batch Organization Status */}
      <div className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Database &amp; Batch Separation
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Normalized batch indexing and live MongoDB per-batch views ({systemStatus?.activeBatches?.join(", ") || activeBatch}).
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleSyncBatchViews()}
              disabled={syncingViews}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncingViews ? "animate-spin" : ""}`}
              />
              Verify Batch Views
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Sevaks", val: systemStatus?.counts.sevaks ?? 0 },
              { label: "Rooms", val: systemStatus?.counts.rooms ?? 0 },
              { label: "Room Allotments", val: systemStatus?.counts.allocations ?? 0 },
              { label: "Exams", val: systemStatus?.counts.exams ?? 0 },
              { label: "Classrooms", val: systemStatus?.counts.classrooms ?? 0 },
              { label: "Group Sessions", val: systemStatus?.counts.groups ?? 0 },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-slate-50 dark:bg-[#161616] border border-slate-200/80 dark:border-zinc-800 p-3 text-center"
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {item.label}
                </p>
                {linksLoading && systemStatus === null ? (
                  <Skeleton className="h-6 w-10 mx-auto mt-1.5 rounded bg-slate-200/80 dark:bg-zinc-800" />
                ) : (
                  <p className="text-lg font-bold text-slate-900 dark:text-zinc-100 mt-0.5">
                    {item.val}
                  </p>
                )}
              </div>
            ))}
          </div>

          {systemStatus && systemStatus.batchViews.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2">
                Active MongoDB Batch Views ({systemStatus.batchViewsCount})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {systemStatus.batchViews.map((viewName) => (
                  <span
                    key={viewName}
                    className="rounded-lg bg-slate-100 dark:bg-[#181818] border border-slate-200 dark:border-zinc-800 px-2.5 py-1 text-[11px] font-mono text-slate-700 dark:text-zinc-300"
                  >
                    {viewName}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 5. Cloud Media Storage (Cloudinary) */}
      {isAdmin && (
        <div
          id="cloud-storage"
          className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs overflow-hidden scroll-mt-20"
        >
          <div className="p-5 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Cloud Media Storage (Cloudinary)
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Powers Sevak Registration photo uploads and Bulk Folder Photo Upload on local and Vercel deployments.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {linksLoading && cloudStatus === null ? (
                <Skeleton className="h-6 w-28 rounded-full bg-slate-200/80 dark:bg-zinc-800" />
              ) : cloudStatus && (
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                    cloudStatus.configured
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                      : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                  }`}
                >
                  {cloudStatus.configured ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {cloudStatus.source === "env"
                    ? "Active (Env)"
                    : cloudStatus.source === "database"
                    ? "Active (Portal DB)"
                    : cloudStatus.source === "invalid_placeholder"
                    ? "Placeholder Key Detected"
                    : "Not Configured"}
                </span>
              )}

              {isSuperAdmin && cloudStatus?.configured && (
                <button
                  type="button"
                  onClick={() => void handleVerifyCloudinary()}
                  disabled={verifyingCloud}
                  className="h-8 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {verifyingCloud ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Verify Connection
                </button>
              )}
            </div>
          </div>

          <div className="p-5 space-y-4">
            {cloudStatus?.issue && (
              <div
                className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                  cloudStatus.configured
                    ? "border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 text-amber-800 dark:text-amber-200"
                    : "border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200"
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {cloudStatus.configured
                      ? "Environment Warning (Database Fallback Active)"
                      : "Action Required to Enable Photo Uploads"}
                  </p>
                  <p className="text-[11px] leading-relaxed">{cloudStatus.issue}</p>
                </div>
              </div>
            )}

            {cloudStatus && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#161616] p-3">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Cloud Name
                  </p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 truncate">
                    {cloudStatus.cloudName || "Not set"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#161616] p-3">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    API Key
                  </p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 truncate">
                    {cloudStatus.maskedApiKey || "Not set / Invalid"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#161616] p-3">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    API Secret Status
                  </p>
                  <p className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                    {cloudStatus.hasSecret ? "Present (Hidden)" : "Missing / Invalid"}
                  </p>
                </div>
              </div>
            )}

            {isSuperAdmin ? (
              <form
                onSubmit={handleSaveCloudinary}
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-[#151515] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      Configure or Override Cloudinary Credentials
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Tested live against Cloudinary before saving into MongoDB fallback storage.
                    </p>
                  </div>
                  {cloudStatus?.dbConfigured && (
                    confirmClearCloud ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleClearDbCloudinary()}
                          disabled={clearingCloud}
                          className="h-7 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {clearingCloud ? "Removing..." : "Confirm Remove"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearCloud(false)}
                          className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-[11px] font-medium text-slate-600 dark:text-zinc-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearCloud(true)}
                        className="h-7 px-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Clear DB Fallback
                      </button>
                    )
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      Cloud Name
                    </label>
                    <input
                      type="text"
                      value={cloudNameInput}
                      onChange={(e) => setCloudNameInput(e.target.value)}
                      placeholder="e.g. dlm33mfxl"
                      autoComplete="off"
                      className="w-full h-9 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-3 text-xs font-mono text-slate-900 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      API Key
                    </label>
                    <input
                      type="text"
                      value={cloudApiKeyInput}
                      onChange={(e) => setCloudApiKeyInput(e.target.value)}
                      placeholder="Numeric Cloudinary API Key"
                      autoComplete="off"
                      className="w-full h-9 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] px-3 text-xs font-mono text-slate-900 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-300 mb-1">
                      API Secret
                    </label>
                    <div className="relative">
                      <input
                        type={showCloudSecret ? "text" : "password"}
                        value={cloudApiSecretInput}
                        onChange={(e) => setCloudApiSecretInput(e.target.value)}
                        placeholder="Cloudinary API Secret"
                        autoComplete="new-password"
                        className="w-full h-9 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#171717] pl-3 pr-9 text-xs font-mono text-slate-900 dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCloudSecret((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                        title={showCloudSecret ? "Hide secret" : "Show secret"}
                      >
                        {showCloudSecret ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Find these values in your Cloudinary Dashboard under Programmable Media → API Keys.
                  </p>
                  <button
                    type="submit"
                    disabled={savingCloud}
                    className="h-9 px-4 rounded-xl bg-brand text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {savingCloud ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Cloud className="w-3.5 h-3.5" />
                    )}
                    {savingCloud ? "Verifying & Saving..." : "Verify & Save Credentials"}
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Only Super Admin can update Cloud Media Storage credentials.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
