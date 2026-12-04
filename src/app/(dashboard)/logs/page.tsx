"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ScrollText,
  Search,
  RefreshCw,
  Download,
  FileSpreadsheet,
  Trash2,
  Eye,
  AlertTriangle,
  ShieldAlert,
  LogIn,
  Activity,
  Lock,
  FilterX,
  CheckSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AppSelect } from "@/components/ui/AppSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { TableRowsSkeleton } from "@/components/ui/PageSkeletons";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  downloadFormattedExcel,
  downloadFormattedPdfTable,
} from "@/lib/exportUtils";

interface AuditLogEntry {
  _id: string;
  actorId?: string;
  actorName: string;
  actorEmail?: string;
  actorRole: string;
  action: "LOGIN" | "LOGIN_FAILED" | "LOGOUT" | "CREATE" | "UPDATE" | "DELETE" | "SECURITY";
  module: string;
  targetId?: string;
  targetLabel?: string;
  talimBatch?: string;
  description: string;
  status: "SUCCESS" | "FAILED" | "DENIED";
  severity: "INFO" | "WARNING" | "CRITICAL";
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

interface AuditSummary {
  totalLogs: number;
  logins24h: number;
  failedLogins24h: number;
  crud24h: number;
  criticalCount: number;
}

type DeleteConfirmState =
  | { type: "single"; log: AuditLogEntry }
  | { type: "bulk"; ids: string[] }
  | { type: "clear_old"; days: number }
  | { type: "clear_all" }
  | null;

const ACTION_OPTIONS = [
  { value: "ALL", label: "All Actions" },
  { value: "LOGIN", label: "Login" },
  { value: "LOGIN_FAILED", label: "Failed Login" },
  { value: "LOGOUT", label: "Logout" },
  { value: "CREATE", label: "Create (CRUD)" },
  { value: "UPDATE", label: "Update (CRUD)" },
  { value: "DELETE", label: "Delete (CRUD)" },
  { value: "SECURITY", label: "Security Event" },
];

const MODULE_OPTIONS = [
  { value: "ALL", label: "All Modules" },
  { value: "AUTH", label: "Authentication" },
  { value: "SEVAKS", label: "Sevaks" },
  { value: "BULK_PHOTOS", label: "Bulk Photos" },
  { value: "ROOMS", label: "Rooms" },
  { value: "ROOM_ALLOCATION", label: "Room Allocation" },
  { value: "SEATING", label: "Seating Arrangement" },
  { value: "EXAMS", label: "Exams & Marks" },
  { value: "GROUPS", label: "Group Allocation" },
  { value: "GROTH", label: "Groth (Evaluation)" },
  { value: "MASTERS", label: "Master Data" },
  { value: "BATCHES", label: "Talim Batches" },
  { value: "USERS", label: "Users & Roles" },
  { value: "REGISTRATION_LINKS", label: "Registration Links" },
  { value: "SETTINGS", label: "Settings" },
  { value: "AUDIT_LOGS", label: "Audit Logs" },
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "All Statuses" },
  { value: "SUCCESS", label: "Success" },
  { value: "FAILED", label: "Failed" },
  { value: "DENIED", label: "Denied" },
];

function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "—", time: "" };
  return {
    date: d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    time: d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }),
  };
}

function getActionBadgeClass(action: AuditLogEntry["action"]) {
  switch (action) {
    case "LOGIN":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "LOGOUT":
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700";
    case "LOGIN_FAILED":
      return "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800";
    case "CREATE":
      return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800";
    case "UPDATE":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    case "DELETE":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    case "SECURITY":
      return "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800";
  }
}

function getStatusBadgeClass(status: AuditLogEntry["status"]) {
  switch (status) {
    case "SUCCESS":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800";
    case "FAILED":
      return "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800";
    case "DENIED":
      return "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800";
  }
}

export default function AuditLogsPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<AuditSummary>({
    totalLogs: 0,
    logins24h: 0,
    failedLogins24h: 0,
    crud24h: 0,
    criticalCount: 0,
  });
  const [currentUserRole, setCurrentUserRole] = useState("");
  const [loadedKey, setLoadedKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectLog, setInspectLog] = useState<AuditLogEntry | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (actionFilter !== "ALL") params.set("action", actionFilter);
    if (moduleFilter !== "ALL") params.set("module", moduleFilter);
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    params.set("limit", "250");
    return params.toString();
  }, [actionFilter, moduleFilter, statusFilter, debouncedSearch, dateFrom, dateTo]);

  const requestKey = `${queryString}::${refreshNonce}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;
    const currentKey = requestKey;

    fetch(`/api/logs?${queryString}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          logs?: AuditLogEntry[];
          total?: number;
          summary?: AuditSummary;
          currentUserRole?: string;
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(data.error || "Failed to load audit logs.");
          setLogs([]);
          setLoadedKey(currentKey);
          return;
        }
        setErrorMsg("");
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        setTotal(Number(data.total || 0));
        if (data.summary) setSummary(data.summary);
        if (data.currentUserRole) setCurrentUserRole(data.currentUserRole);
        setSelectedIds([]);
        setLoadedKey(currentKey);
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg("Network error while loading audit logs.");
        setLoadedKey(currentKey);
      });

    return () => {
      active = false;
    };
  }, [queryString, requestKey]);

  const isSuperAdmin = currentUserRole === "SUPER_ADMIN";

  const visibleIds = useMemo(() => logs.map((l) => l._id), [logs]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleClearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setActionFilter("ALL");
    setModuleFilter("ALL");
    setStatusFilter("ALL");
    setDateFrom("");
    setDateTo("");
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm || !isSuperAdmin) return;
    setDeleting(true);
    try {
      let res: Response;
      if (deleteConfirm.type === "single") {
        res = await fetch(
          `/api/logs?id=${encodeURIComponent(deleteConfirm.log._id)}`,
          { method: "DELETE" }
        );
      } else if (deleteConfirm.type === "bulk") {
        res = await fetch("/api/logs", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: deleteConfirm.ids }),
        });
      } else if (deleteConfirm.type === "clear_old") {
        res = await fetch(
          `/api/logs?mode=all&olderThanDays=${deleteConfirm.days}`,
          { method: "DELETE" }
        );
      } else {
        res = await fetch("/api/logs?mode=all", { method: "DELETE" });
      }

      const data = (await res.json()) as {
        success?: boolean;
        deletedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || "Failed to delete audit logs.");
        return;
      }

      const count = Number(data.deletedCount ?? 0);
      toast.success(
        count > 0
          ? `Deleted ${count} audit log record${count === 1 ? "" : "s"}.`
          : "No matching audit log records needed deletion."
      );
      setDeleteConfirm(null);
      setSelectedIds([]);
      setRefreshNonce((n) => n + 1);
    } catch {
      toast.error("Failed to delete audit logs.");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (format: "excel" | "pdf") => {
    setExporting(true);
    try {
      const exportParams = new URLSearchParams(queryString);
      exportParams.set("export", "1");
      exportParams.set("limit", "5000");

      const res = await fetch(`/api/logs?${exportParams.toString()}`);
      const data = (await res.json()) as { logs?: AuditLogEntry[]; error?: string };
      if (!res.ok || !Array.isArray(data.logs)) {
        toast.error(data.error || "Could not export audit logs.");
        return;
      }

      const rows = data.logs.map((entry) => {
        const dt = formatDateTime(entry.createdAt);
        return [
          `${dt.date} ${dt.time}`,
          entry.actorName || "System",
          entry.actorEmail || "—",
          entry.actorRole || "SYSTEM",
          entry.action,
          entry.module,
          entry.status,
          entry.severity,
          entry.talimBatch || "—",
          entry.targetLabel || "—",
          entry.description,
          entry.ipAddress || "—",
        ];
      });

      const stamp = new Date().toISOString().slice(0, 10);

      if (format === "excel") {
        downloadFormattedExcel({
          fileName: `YTK_Audit_Logs_${stamp}`,
          sheetName: "Audit Logs",
          title: "Security & Activity Audit Trail",
          subtitle: `Action: ${actionFilter} · Module: ${moduleFilter} · Status: ${statusFilter}`,
          headers: [
            "Date & Time",
            "User Name",
            "User Email",
            "Role",
            "Action",
            "Module",
            "Status",
            "Severity",
            "Batch",
            "Target",
            "Description",
            "IP Address",
          ],
          rows,
        });
        toast.success(`Exported ${rows.length} audit log(s) to Excel.`);
      } else {
        downloadFormattedPdfTable({
          fileName: `YTK_Audit_Logs_${stamp}`,
          title: "Security & Activity Audit Trail",
          subtitle: `Filter: ${actionFilter} / ${moduleFilter} · Exported ${rows.length} record(s)`,
          orientation: "landscape",
          headers: [
            "Date & Time",
            "User",
            "Role",
            "Action",
            "Module",
            "Status",
            "Target",
            "Description",
            "IP",
          ],
          rows: data.logs.map((entry) => {
            const dt = formatDateTime(entry.createdAt);
            return [
              `${dt.date} ${dt.time}`,
              entry.actorEmail
                ? `${entry.actorName} (${entry.actorEmail})`
                : entry.actorName,
              entry.actorRole,
              entry.action,
              entry.module,
              entry.status,
              entry.targetLabel || "—",
              entry.description,
              entry.ipAddress || "—",
            ];
          }),
          summaryPills: [
            `Records: ${rows.length}`,
            `24h Logins: ${summary.logins24h}`,
            `24h DB Changes: ${summary.crud24h}`,
          ],
        });
        toast.success(`Exported ${rows.length} audit log(s) to PDF.`);
      }
    } catch {
      toast.error("Failed to export audit logs.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 flex items-center justify-center">
              <ScrollText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-100">
                Audit Logs & Security Trail
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
                Real-time immutable history of sign-ins, sign-outs, security alerts, and all database CRUD operations.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRefreshNonce((n) => n + 1)}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleExport("excel")}
            disabled={exporting || logs.length === 0}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
            Excel
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleExport("pdf")}
            disabled={exporting || logs.length === 0}
          >
            <Download className="w-3.5 h-3.5 mr-1.5 text-rose-600" />
            PDF
          </Button>

          {isSuperAdmin ? (
            <>
              {selectedIds.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    setDeleteConfirm({ type: "bulk", ids: selectedIds })
                  }
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                  Delete Selected ({selectedIds.length})
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/40"
                onClick={() => setDeleteConfirm({ type: "clear_old", days: 30 })}
                disabled={summary.totalLogs === 0}
              >
                Purge &gt;30d
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => setDeleteConfirm({ type: "clear_all" })}
                disabled={summary.totalLogs === 0}
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                Clear All Logs
              </Button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700">
              <Lock className="w-3.5 h-3.5" />
              Delete restricted to Super Admin
            </span>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Total Stored Logs</span>
            <ScrollText className="w-4 h-4 text-slate-400" />
          </div>
          {loading && total === 0 && logs.length === 0 ? (
            <Skeleton className="mt-2.5 h-7 w-16 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
          ) : (
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-zinc-100">
              {summary.totalLogs.toLocaleString()}
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Logins (24h)</span>
            <LogIn className="w-4 h-4 text-emerald-500" />
          </div>
          {loading && total === 0 && logs.length === 0 ? (
            <Skeleton className="mt-2.5 h-7 w-12 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
          ) : (
            <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {summary.logins24h.toLocaleString()}
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Failed Logins (24h)</span>
            <AlertTriangle className="w-4 h-4 text-red-500" />
          </div>
          {loading && total === 0 && logs.length === 0 ? (
            <Skeleton className="mt-2.5 h-7 w-12 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
          ) : (
            <p className="mt-2 text-2xl font-bold text-red-600 dark:text-red-400">
              {summary.failedLogins24h.toLocaleString()}
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>DB CRUD Actions (24h)</span>
            <Activity className="w-4 h-4 text-blue-500" />
          </div>
          {loading && total === 0 && logs.length === 0 ? (
            <Skeleton className="mt-2.5 h-7 w-14 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
          ) : (
            <p className="mt-2 text-2xl font-bold text-blue-600 dark:text-blue-400">
              {summary.crud24h.toLocaleString()}
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 rounded-xl p-4 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Critical / Denied (24h)</span>
            <ShieldAlert className="w-4 h-4 text-purple-500" />
          </div>
          {loading && total === 0 && logs.length === 0 ? (
            <Skeleton className="mt-2.5 h-7 w-12 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
          ) : (
            <p className="mt-2 text-2xl font-bold text-purple-600 dark:text-purple-400">
              {summary.criticalCount.toLocaleString()}
            </p>
          )}
        </div>
      </div>

      {/* Filters Panel */}
      <div className="bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, email, target, IP, or description..."
              className="pl-9 h-9 text-xs sm:text-sm"
            />
          </div>

          <AppSelect
            value={actionFilter}
            onValueChange={setActionFilter}
            aria-label="Filter by action"
            className="w-full h-9 rounded-md border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm"
            options={ACTION_OPTIONS}
          />

          <AppSelect
            value={moduleFilter}
            onValueChange={setModuleFilter}
            aria-label="Filter by module"
            className="w-full h-9 rounded-md border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm"
            options={MODULE_OPTIONS}
          />

          <AppSelect
            value={statusFilter}
            onValueChange={setStatusFilter}
            aria-label="Filter by status"
            className="w-full h-9 rounded-md border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm"
            options={STATUS_OPTIONS}
          />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClearFilters}
            className="h-9 text-xs text-slate-600 dark:text-zinc-400"
          >
            <FilterX className="w-3.5 h-3.5 mr-1.5" />
            Reset Filters
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-zinc-800/80">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-zinc-400">
            <span>Date Range:</span>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="From date"
            />
            <span>to</span>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="To date"
            />
          </div>

          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Showing <span className="font-semibold text-slate-800 dark:text-zinc-200">{logs.length}</span> of{" "}
            <span className="font-semibold text-slate-800 dark:text-zinc-200">{total.toLocaleString()}</span> matching records
          </p>
        </div>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Logs Table */}
      <div className="bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-900/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                {isSuperAdmin && (
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all visible logs"
                      className="h-4 w-4 rounded border-slate-300 accent-blue-600 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-3 px-3 whitespace-nowrap">Date &amp; Time</th>
                <th className="py-3 px-3">User / Actor</th>
                <th className="py-3 px-3">Action</th>
                <th className="py-3 px-3">Module</th>
                <th className="py-3 px-3">Target &amp; Details</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 whitespace-nowrap">IP Address</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
              {loading ? (
                <TableRowsSkeleton rows={8} cols={isSuperAdmin ? 9 : 8} />
              ) : logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={isSuperAdmin ? 9 : 8}
                    className="py-12 text-center text-slate-500 dark:text-zinc-400"
                  >
                    No audit logs match the selected filters.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => {
                  const dt = formatDateTime(entry.createdAt);
                  const checked = selectedIds.includes(entry._id);
                  return (
                    <tr
                      key={entry._id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-zinc-900/50 transition-colors ${
                        checked ? "bg-blue-50/40 dark:bg-blue-950/20" : ""
                      }`}
                    >
                      {isSuperAdmin && (
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectOne(entry._id)}
                            aria-label={`Select log ${entry.description}`}
                            className="h-4 w-4 rounded border-slate-300 accent-blue-600 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-800 dark:text-zinc-200">
                          {dt.date}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {dt.time}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100">
                          {entry.actorName || "System"}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {entry.actorEmail || entry.actorRole}
                          {entry.actorEmail && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300">
                              {entry.actorRole}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-semibold ${getActionBadgeClass(
                            entry.action
                          )}`}
                        >
                          {entry.action}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-mono text-[11px] text-slate-700 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded">
                          {entry.module}
                        </span>
                        {entry.talimBatch && (
                          <div className="text-[10px] text-blue-600 dark:text-blue-400 mt-0.5">
                            Batch {entry.talimBatch}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-md">
                        {entry.targetLabel && (
                          <div className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                            {entry.targetLabel}
                          </div>
                        )}
                        <div className="text-slate-600 dark:text-zinc-400 line-clamp-2">
                          {entry.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${getStatusBadgeClass(
                            entry.status
                          )}`}
                        >
                          {entry.status}
                        </Badge>
                        {entry.severity === "CRITICAL" && (
                          <span className="ml-1 inline-block text-[10px] font-bold text-rose-600 dark:text-rose-400">
                            CRIT
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                        {entry.ipAddress || "—"}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setInspectLog(entry)}
                            title="Inspect event details"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                          </Button>
                          {isSuperAdmin && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() =>
                                setDeleteConfirm({ type: "single", log: entry })
                              }
                              title="Delete this log entry"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                            </Button>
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

        {isSuperAdmin && logs.length > 0 && selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-200 dark:border-zinc-800 bg-blue-50/50 dark:bg-blue-950/20 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-blue-700 dark:text-blue-300">
              <CheckSquare className="w-4 h-4" />
              {selectedIds.length} audit log(s) selected
            </span>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => setDeleteConfirm({ type: "bulk", ids: selectedIds })}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Delete Selected
            </Button>
          </div>
        )}
      </div>

      {/* Inspect Details Dialog */}
      <Dialog
        open={Boolean(inspectLog)}
        onOpenChange={(open) => {
          if (!open) setInspectLog(null);
        }}
      >
        <DialogContent className="sm:max-w-xl bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-slate-900 dark:text-zinc-100">
              <ScrollText className="w-4 h-4 text-blue-600" />
              Audit Event Inspection
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-zinc-400">
              Complete security context and metadata captured for this operation.
            </DialogDescription>
          </DialogHeader>

          {inspectLog && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 dark:bg-zinc-900/70 p-3 border border-slate-200 dark:border-zinc-800">
                <div>
                  <p className="text-slate-400 dark:text-zinc-500">Timestamp</p>
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {formatDateTime(inspectLog.createdAt).date}{" "}
                    {formatDateTime(inspectLog.createdAt).time}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 dark:text-zinc-500">Actor &amp; Role</p>
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {inspectLog.actorName} ({inspectLog.actorRole})
                  </p>
                  {inspectLog.actorEmail && (
                    <p className="text-slate-500 dark:text-zinc-400">
                      {inspectLog.actorEmail}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-slate-400 dark:text-zinc-500">Action / Module</p>
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {inspectLog.action} · {inspectLog.module}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 dark:text-zinc-500">Status / Severity</p>
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {inspectLog.status} · {inspectLog.severity}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 dark:text-zinc-500">IP Address</p>
                  <p className="font-mono text-slate-900 dark:text-zinc-100">
                    {inspectLog.ipAddress || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 dark:text-zinc-500">Target / Batch</p>
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {inspectLog.targetLabel || "—"}
                    {inspectLog.talimBatch ? ` (Batch ${inspectLog.talimBatch})` : ""}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-slate-500 dark:text-zinc-400 font-medium mb-1">
                  Description
                </p>
                <p className="p-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-200">
                  {inspectLog.description}
                </p>
              </div>

              {inspectLog.userAgent && (
                <div>
                  <p className="text-slate-500 dark:text-zinc-400 font-medium mb-1">
                    Browser / Device User-Agent
                  </p>
                  <p className="p-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 font-mono text-[11px] break-all text-slate-600 dark:text-zinc-400">
                    {inspectLog.userAgent}
                  </p>
                </div>
              )}

              {Array.isArray(inspectLog.metadata?.changes) &&
                inspectLog.metadata.changes.length > 0 && (
                  <div>
                    <p className="text-slate-500 dark:text-zinc-400 font-medium mb-1.5">
                      Field-Level Changes (Before → After)
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 overflow-x-auto">
                      <table className="w-full min-w-[460px] text-[11px] text-left">
                        <thead className="bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400">
                          <tr>
                            <th className="py-1.5 px-2.5 font-semibold">Field</th>
                            <th className="py-1.5 px-2.5 font-semibold">Previous</th>
                            <th className="py-1.5 px-2.5 font-semibold">New</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800 bg-white dark:bg-[#111]">
                          {(
                            inspectLog.metadata.changes as Array<{
                              field?: string;
                              from?: unknown;
                              to?: unknown;
                            }>
                          ).map((chg, idx) => (
                            <tr key={`${chg.field || "f"}-${idx}`}>
                              <td className="py-1.5 px-2.5 font-mono font-medium text-slate-800 dark:text-zinc-200">
                                {chg.field || "—"}
                              </td>
                              <td className="py-1.5 px-2.5 text-rose-600 dark:text-rose-400 break-all">
                                {typeof chg.from === "object"
                                  ? JSON.stringify(chg.from)
                                  : String(chg.from ?? "—")}
                              </td>
                              <td className="py-1.5 px-2.5 text-emerald-600 dark:text-emerald-400 font-medium break-all">
                                {typeof chg.to === "object"
                                  ? JSON.stringify(chg.to)
                                  : String(chg.to ?? "—")}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              {inspectLog.metadata && Object.keys(inspectLog.metadata).length > 0 && (
                <div>
                  <p className="text-slate-500 dark:text-zinc-400 font-medium mb-1">
                    Captured Metadata
                  </p>
                  <pre className="p-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-48">
                    {JSON.stringify(inspectLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setInspectLog(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Super Admin Mandatory "Are You Sure?" Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteConfirm)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteConfirm(null);
        }}
      >
        <DialogContent className="sm:max-w-md bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800">
          <DialogHeader>
            <div className="w-11 h-11 rounded-full bg-rose-100 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 flex items-center justify-center mb-2">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            </div>
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-zinc-100">
              Are you sure?
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 pt-1">
              {deleteConfirm?.type === "single" && (
                <>
                  You are about to permanently delete this audit log entry by{" "}
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    {deleteConfirm.log.actorName}
                  </span>{" "}
                  ({deleteConfirm.log.action} · {deleteConfirm.log.module}). This action cannot be undone.
                </>
              )}
              {deleteConfirm?.type === "bulk" && (
                <>
                  You are about to permanently delete{" "}
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    {deleteConfirm.ids.length} selected audit log record(s)
                  </span>{" "}
                  from the database. This action cannot be undone.
                </>
              )}
              {deleteConfirm?.type === "clear_old" && (
                <>
                  You are about to purge all audit log entries older than{" "}
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    {deleteConfirm.days} days
                  </span>{" "}
                  from MongoDB. This action cannot be undone.
                </>
              )}
              {deleteConfirm?.type === "clear_all" && (
                <>
                  You are about to permanently erase{" "}
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    the entire audit log history
                  </span>{" "}
                  from MongoDB. An administrative purge event will be recorded. Are you sure you want to proceed?
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-2 mt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteConfirm(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Yes, Delete Permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
