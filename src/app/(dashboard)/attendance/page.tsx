"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Clock,
  Link2,
  RefreshCw,
  Search,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { useBatch } from "@/context/BatchContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TableRowsSkeleton } from "@/components/ui/PageSkeletons";

interface AttendanceRecord {
  id: string;
  ytkId?: string;
  rollNumber?: number;
  sevakName?: string;
  date?: string;
  sessionName?: string;
  checkInTime?: string;
  status?: string;
  remarks?: string;
}

interface AttendanceResponse {
  configured: boolean;
  integrationStatus: string;
  summary: {
    total: number;
    present: number;
    absent: number;
    late: number;
    percentage: number;
  };
  records: AttendanceRecord[];
  syncedAt: string | null;
  message?: string;
  error?: string;
}

export default function AttendancePage() {
  const { selectedBatch, batches } = useBatch();
  const activeBatch = selectedBatch || batches[0]?.code || "";
  const [date, setDate] = useState("");
  const [search, setSearch] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const [data, setData] = useState<AttendanceResponse>({
    configured: false,
    integrationStatus: "PENDING_CONNECTION",
    summary: { total: 0, present: 0, absent: 0, late: 0, percentage: 0 },
    records: [],
    syncedAt: null,
  });

  const requestKey = `${activeBatch}::${date}::${search.trim()}::${refreshTick}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams();
    if (activeBatch) qs.set("batch", activeBatch);
    if (date) qs.set("date", date);
    if (search.trim()) qs.set("search", search.trim());

    fetch(`/api/attendance?${qs.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.ok) {
          const json = (await res.json()) as AttendanceResponse;
          setData(json);
        }
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setLoadedKey(requestKey);
      });

    return () => controller.abort();
  }, [activeBatch, date, search, requestKey]);

  const stats = [
    {
      label: "Tracked Sevaks",
      value: data.configured ? String(data.summary.total) : "—",
      icon: Users,
      tint: "text-brand bg-brand/10 border-brand/20",
    },
    {
      label: "Present",
      value: data.configured ? String(data.summary.present) : "—",
      icon: UserCheck,
      tint: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    },
    {
      label: "Absent / Leave",
      value: data.configured ? String(data.summary.absent) : "—",
      icon: UserX,
      tint: "text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20",
    },
    {
      label: "Attendance Rate",
      value: data.configured ? `${data.summary.percentage}%` : "—",
      icon: Clock,
      tint: "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20",
    },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
              Attendance
            </h1>
            {activeBatch && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20">
                Batch {activeBatch}
              </span>
            )}
            <span
              className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                data.configured
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800"
              }`}
            >
              {data.configured ? "External API Connected" : "API Ready · No External Source"}
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            External attendance feed synced via server API integration ({activeBatch || "Current Batch"}).
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          <Link href="/settings">
            <Button variant="secondary" size="sm" className="rounded-full px-4">
              <Link2 className="w-4 h-4 mr-1.5" />
              Integration Settings
            </Button>
          </Link>
          <Button
            variant="default"
            size="sm"
            className="rounded-full px-4"
            onClick={() => setRefreshTick((t) => t + 1)}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Sync Feed
          </Button>
        </div>
      </div>

      {/* KPI Shell */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="rounded-3xl p-4 sm:p-5 flex-row items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 truncate">
                  {stat.label}
                </p>
                {loading && data.records.length === 0 ? (
                  <Skeleton className="h-7 w-12 mt-1.5 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
                ) : (
                  <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mt-1 tabular-nums">
                    {stat.value}
                  </p>
                )}
              </div>
              <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${stat.tint}`}>
                <Icon className="w-5 h-5" />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Filter Bar */}
      <Card className="rounded-3xl p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by Sevak name, Roll No, or YTK ID..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Filter attendance date"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-brand/25"
          />
        </div>
      </Card>

      {/* Blank Data Table Shell */}
      <Card className="overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-brand" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Attendance Log
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Endpoint: <code className="font-mono">/api/attendance</code>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#141414]">
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Roll No
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  YTK ID
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Sevak Name
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Date
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Session
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Check-In
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableRowsSkeleton rows={5} cols={7} />
              ) : data.records.length > 0 ? (
                data.records.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-slate-100 dark:border-zinc-800/80 hover:bg-slate-50 dark:hover:bg-zinc-900/40 transition-colors"
                  >
                    <td className="py-3 px-4 text-sm font-mono text-slate-700 dark:text-zinc-300">
                      {row.rollNumber ?? "—"}
                    </td>
                    <td className="py-3 px-4 text-sm font-mono text-slate-600 dark:text-zinc-400">
                      {row.ytkId || "—"}
                    </td>
                    <td className="py-3 px-4 text-sm font-medium text-slate-900 dark:text-zinc-100">
                      {row.sevakName || "—"}
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-600 dark:text-zinc-400">
                      {row.date || "—"}
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-600 dark:text-zinc-400">
                      {row.sessionName || "—"}
                    </td>
                    <td className="py-3 px-4 text-sm font-mono text-slate-600 dark:text-zinc-400">
                      {row.checkInTime || "—"}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                        {row.status || "—"}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-14 px-6 text-center">
                    <div className="max-w-md mx-auto space-y-2">
                      <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center mx-auto text-slate-400 dark:text-zinc-500">
                        <CalendarCheck className="w-5 h-5" />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                        No Attendance Data Loaded
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                        {data.error ||
                          data.message ||
                          "This module intentionally starts with blank data and is ready to fetch records from your external Attendance System API."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
