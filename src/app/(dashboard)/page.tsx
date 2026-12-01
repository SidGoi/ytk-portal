import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { connectDB } from "@/lib/db";
import BatchStore from "@/models/BatchStore";
import Sevak from "@/models/Sevak";
import Room from "@/models/Room";
import { RoomAllocation } from "@/models/RoomAllocation";
import ClassroomLayout from "@/models/Classroom";
import GroupSession from "@/models/GroupSession";
import { ExamSchedule } from "@/models/Exam";
import MasterItem from "@/models/MasterItem";
import { sortBatchesLatestFirst } from "@/lib/batchUtils";
import { DashboardSkeleton } from "@/components/ui/PageSkeletons";
import {
  RegisteredSevakPieChart,
  type PieSlice,
} from "@/components/dashboard/RegisteredSevakPieChart";
import { ensureBatchesSyncedToMasters } from "@/lib/batchSync";
import { getLiveTaskActor } from "@/lib/taskHelpers";
import {
  ArrowUpRight,
  BedDouble,
  CalendarCheck,
  CheckSquare,
  ClipboardList,
  FileSpreadsheet,
  Grid3X3,
  MapPin,
  Network,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";

const BATCH_COLORS = ["#2563eb", "#10b981", "#6366f1", "#f59e0b", "#ec4899", "#06b6d4"];

interface RecentSevakRow {
  _id: unknown;
  rollNumber?: number;
  ytkId?: string;
  status?: string;
  talimBatch?: string;
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
  };
  addresses?: {
    current?: {
      cityVillage?: string | { name?: string };
    };
  };
}

interface RecentExamRow {
  _id: unknown;
  examName: string;
  examDate: Date;
  status: string;
  totalMarks: number;
  summary?: {
    appearedCount?: number;
    passedCount?: number;
    passPercentage?: number;
    averageMarks?: number;
  };
}

function getCityLabel(cityVillage?: string | { name?: string }): string {
  if (!cityVillage) return "Unspecified";
  if (typeof cityVillage === "string") return cityVillage.trim() || "Unspecified";
  return (cityVillage.name || "").trim() || "Unspecified";
}

async function DashboardMetrics() {
  await connection();
  const dbPromise = connectDB();
  const [cookieStore, taskActor, store] = await Promise.all([
    cookies(),
    getLiveTaskActor(),
    dbPromise.then(() =>
      BatchStore.findOne({ key: "YTK_BATCHES" }).select("items").lean()
    ),
  ]);

  const savedBatchCode = cookieStore.get("ytk_active_batch")?.value || "";
  if (!(store as { items?: unknown[] } | null)?.items?.length) {
    await ensureBatchesSyncedToMasters();
  }
  const sortedBatches = sortBatchesLatestFirst(
    (store as { items?: Array<{ code: string; year: number; term: "F" | "S" }> } | null)?.items ||
      []
  );

  const activeBatch =
    savedBatchCode === "ALL"
      ? ""
      : savedBatchCode && sortedBatches.some((b) => b.code === savedBatchCode)
      ? savedBatchCode
      : sortedBatches[0]?.code || "";

  const batchMatch = activeBatch ? { talimBatch: activeBatch } : {};

  const [
    sevakBreakdown,
    roomAgg,
    allocatedCount,
    masterAgg,
    classroomAgg,
    groupSessionAgg,
    recentExams,
    cityBreakdown,
    recentSevaks,
  ] = await Promise.all([
    Sevak.aggregate<{ _id: { batch: string | null; status: string | null }; count: number }>([
      ...(activeBatch ? [{ $match: batchMatch }] : []),
      {
        $group: {
          _id: { batch: "$talimBatch", status: "$status" },
          count: { $sum: 1 },
        },
      },
    ]),
    Room.aggregate<{
      activeRooms: number;
      totalCapacity: number;
      bedCount: number;
      beddingCount: number;
    }>([
      { $match: { isActive: true } },
      {
        $group: {
          _id: null,
          activeRooms: { $sum: 1 },
          totalCapacity: { $sum: "$totalSleepingCapacity" },
          bedCount: { $sum: "$bedCount" },
          beddingCount: { $sum: "$beddingCount" },
        },
      },
    ]),
    RoomAllocation.countDocuments(batchMatch),
    MasterItem.aggregate<{ total: number }>([
      { $unwind: "$items" },
      { $match: { "items.isActive": { $ne: false } } },
      { $count: "total" },
    ]),
    ClassroomLayout.aggregate<{
      totalLayouts: number;
      totalSeats: number;
      assignedSeats: number;
    }>([
      ...(activeBatch ? [{ $match: batchMatch }] : []),
      {
        $project: {
          totalSeats: {
            $size: {
              $filter: {
                input: { $ifNull: ["$seats", []] },
                as: "s",
                cond: { $ne: ["$$s.status", "Blocked"] },
              },
            },
          },
          assignedSeats: {
            $size: {
              $filter: {
                input: { $ifNull: ["$seats", []] },
                as: "s",
                cond: { $ne: ["$$s.assignedRollNo", null] },
              },
            },
          },
        },
      },
      {
        $group: {
          _id: null,
          totalLayouts: { $sum: 1 },
          totalSeats: { $sum: "$totalSeats" },
          assignedSeats: { $sum: "$assignedSeats" },
        },
      },
    ]),
    GroupSession.aggregate<{ totalSessions: number; totalGroups: number }>([
      ...(activeBatch ? [{ $match: batchMatch }] : []),
      {
        $group: {
          _id: null,
          totalSessions: { $sum: 1 },
          totalGroups: { $sum: { $size: { $ifNull: ["$groups", []] } } },
        },
      },
    ]),
    ExamSchedule.find(batchMatch)
      .select("examName examDate status totalMarks summary")
      .sort({ examDate: -1 })
      .limit(4)
      .lean<RecentExamRow[]>(),
    Sevak.aggregate<{ _id: string; count: number }>([
      ...(activeBatch ? [{ $match: batchMatch }] : []),
      {
        $project: {
          cityName: {
            $cond: [
              { $eq: [{ $type: "$addresses.current.cityVillage" }, "object"] },
              { $ifNull: ["$addresses.current.cityVillage.name", "Unspecified"] },
              { $ifNull: ["$addresses.current.cityVillage", "Unspecified"] },
            ],
          },
        },
      },
      {
        $group: {
          _id: {
            $cond: [{ $eq: ["$cityName", ""] }, "Unspecified", "$cityName"],
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 6 },
    ]),
    Sevak.find(batchMatch)
      .select("rollNumber ytkId status talimBatch personal addresses.current.cityVillage")
      .sort({ createdAt: -1 })
      .limit(6)
      .lean<RecentSevakRow[]>(),
  ]);

  let totalSevaks = 0;
  let arrivedSevaks = 0;
  let notArrivedSevaks = 0;
  let incompleteSevaks = 0;
  const batchCountMap = new Map<string, number>();

  for (const row of sevakBreakdown) {
    totalSevaks += row.count;
    if (row._id.status === "Arrived") arrivedSevaks += row.count;
    else if (row._id.status === "Not Arrived") notArrivedSevaks += row.count;
    else if (row._id.status === "Not Complete") incompleteSevaks += row.count;

    const batchKey = row._id.batch || "";
    batchCountMap.set(batchKey, (batchCountMap.get(batchKey) || 0) + row.count);
  }

  const batchCounts = Array.from(batchCountMap.entries())
    .map(([_id, count]) => ({ _id: _id || null, count }))
    .sort((a, b) => b.count - a.count);

  const totalMasters = masterAgg[0]?.total ?? 0;
  const roomSummary = roomAgg[0] || {
    activeRooms: 0,
    totalCapacity: 0,
    bedCount: 0,
    beddingCount: 0,
  };
  const seatingSummary = classroomAgg[0] || {
    totalLayouts: 0,
    totalSeats: 0,
    assignedSeats: 0,
  };
  const groupSummary = groupSessionAgg[0] || {
    totalSessions: 0,
    totalGroups: 0,
  };

  const occupancyPct =
    roomSummary.totalCapacity > 0
      ? Math.min(100, Math.round((allocatedCount / roomSummary.totalCapacity) * 100))
      : 0;
  const seatingPct =
    seatingSummary.totalSeats > 0
      ? Math.min(100, Math.round((seatingSummary.assignedSeats / seatingSummary.totalSeats) * 100))
      : 0;

  const completedExams = recentExams.filter((ex) => ex.status === "Completed");
  const avgPassRate =
    completedExams.length > 0
      ? Math.round(
          completedExams.reduce((acc, ex) => acc + (ex.summary?.passPercentage ?? 0), 0) /
            completedExams.length
        )
      : 0;

  const otherStatusCount = Math.max(
    0,
    totalSevaks - arrivedSevaks - notArrivedSevaks - incompleteSevaks
  );

  const statusSlices: PieSlice[] = [
    { label: "Arrived", count: arrivedSevaks, color: "#10b981" },
    { label: "Not Arrived", count: notArrivedSevaks, color: "#2563eb" },
    { label: "Not Complete", count: incompleteSevaks, color: "#f59e0b" },
    ...(otherStatusCount > 0
      ? [{ label: "Other", count: otherStatusCount, color: "#64748b" }]
      : []),
  ];

  const batchSlices: PieSlice[] = batchCounts.map((item, idx) => ({
    label: item._id ? `Batch ${item._id}` : "Unassigned Batch",
    count: item.count,
    color: BATCH_COLORS[idx % BATCH_COLORS.length],
  }));

  const cards = [
    {
      label: "Total Registered Sevaks",
      value: String(totalSevaks),
      sub: `${notArrivedSevaks} pending arrival · ${incompleteSevaks} incomplete`,
      icon: Users,
      color: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50",
    },
    {
      label: "Arrived Sevaks",
      value: String(arrivedSevaks),
      sub:
        totalSevaks > 0
          ? `${Math.round((arrivedSevaks / totalSevaks) * 100)}% of batch strength`
          : "No registrations yet",
      icon: UserCheck,
      color: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50",
    },
    {
      label: "Room Occupancy",
      value: `${allocatedCount}/${roomSummary.totalCapacity}`,
      sub: `${roomSummary.activeRooms} active rooms (${occupancyPct}% occupied)`,
      icon: BedDouble,
      color: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50",
    },
    {
      label: "Exams & Pass Rate",
      value: completedExams.length > 0 ? `${avgPassRate}%` : String(recentExams.length),
      sub:
        completedExams.length > 0
          ? `${completedExams.length} completed · ${recentExams.length} recent`
          : `${recentExams.length} scheduled exam(s)`,
      icon: FileSpreadsheet,
      color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50",
    },
  ];

  const quickActions = [
    ...(taskActor?.canViewTasks ? [{ label: "My Task", href: "/tasks", icon: CheckSquare }] : []),
    ...(taskActor?.canAssignTasks
      ? [{ label: "Assign Task", href: "/tasks/assign", icon: ClipboardList }]
      : []),
    { label: "Register Sevak", href: "/sevaks/register", icon: UserPlus },
    { label: "Allocate Rooms", href: "/rooms/allocate", icon: BedDouble },
    { label: "Seating Blueprint", href: "/seating", icon: Grid3X3 },
    { label: "Attendance Feed", href: "/attendance", icon: CalendarCheck },
  ];

  const maxCityCount = Math.max(1, ...cityBreakdown.map((c) => c.count));

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-semibold text-slate-900 dark:text-zinc-100">
              Satra Executive Overview
            </h1>
            <span className="rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/60 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
              {activeBatch ? `Batch ${activeBatch}` : "All Batches"}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Real-time Sevak strength, accommodation, seating, exam analytics, and master catalog ({totalMasters} active master records).
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-brand" />
                {action.label}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-[#111] p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs flex items-start gap-4"
            >
              <div className={`w-11 h-11 rounded-xl shrink-0 flex items-center justify-center ${card.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-zinc-400">{card.label}</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mt-0.5">
                  {card.value}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-500 mt-1 truncate">
                  {card.sub}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pie Breakdown */}
      <RegisteredSevakPieChart
        totalSevaks={totalSevaks}
        statusSlices={statusSlices}
        batchSlices={batchSlices}
      />

      {/* Operational Coverage Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Accommodation Card */}
        <div className="bg-white dark:bg-[#111] p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BedDouble className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Accommodation Utilization
              </h2>
            </div>
            <Link
              href="/rooms/allocate"
              className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-0.5"
            >
              Manage <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-slate-500 dark:text-zinc-400">
                {allocatedCount} Sevaks allotted of {roomSummary.totalCapacity} sleeping capacity
              </span>
              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                {occupancyPct}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-zinc-900 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all"
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            <div className="rounded-xl bg-slate-50 dark:bg-[#171717] p-2.5 border border-slate-100 dark:border-zinc-800/80">
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Rooms</p>
              <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                {roomSummary.activeRooms}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#171717] p-2.5 border border-slate-100 dark:border-zinc-800/80">
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Beds</p>
              <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                {roomSummary.bedCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#171717] p-2.5 border border-slate-100 dark:border-zinc-800/80">
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Vacant</p>
              <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {Math.max(0, roomSummary.totalCapacity - allocatedCount)}
              </p>
            </div>
          </div>
        </div>

        {/* Seating & Groups Card */}
        <div className="bg-white dark:bg-[#111] p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Grid3X3 className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Seating & Study Groups
              </h2>
            </div>
            <Link
              href="/seating"
              className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-0.5"
            >
              Blueprints <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-slate-500 dark:text-zinc-400">
                {seatingSummary.assignedSeats} seats assigned across {seatingSummary.totalLayouts} hall(s)
              </span>
              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                {seatingPct}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-zinc-900 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${seatingPct}%` }}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Link
              href="/seating"
              className="rounded-xl bg-slate-50 dark:bg-[#171717] p-3 border border-slate-100 dark:border-zinc-800/80 hover:border-brand/40 transition-colors"
            >
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Available Seats</p>
              <p className="text-base font-bold text-slate-900 dark:text-zinc-100 mt-0.5">
                {seatingSummary.totalSeats}
              </p>
            </Link>
            <Link
              href="/groups"
              className="rounded-xl bg-slate-50 dark:bg-[#171717] p-3 border border-slate-100 dark:border-zinc-800/80 hover:border-brand/40 transition-colors"
            >
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                <Network className="w-3 h-3" /> Active Groups
              </div>
              <p className="text-base font-bold text-slate-900 dark:text-zinc-100 mt-0.5">
                {groupSummary.totalGroups}{" "}
                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400">
                  ({groupSummary.totalSessions} sessions)
                </span>
              </p>
            </Link>
          </div>
        </div>

        {/* Recent Exams Summary */}
        <div className="bg-white dark:bg-[#111] p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Recent Exams
              </h2>
            </div>
            <Link
              href="/exams"
              className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-0.5"
            >
              All Exams <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {recentExams.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-zinc-400">
              No exams scheduled yet for {activeBatch || "this workspace"}.
            </div>
          ) : (
            <div className="space-y-2">
              {recentExams.map((ex) => (
                <div
                  key={String(ex._id)}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#171717] px-3 py-2 border border-slate-100 dark:border-zinc-800/80"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {ex.examName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {new Date(ex.examDate).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      · Max {ex.totalMarks}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        ex.status === "Completed"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                      }`}
                    >
                      {ex.status === "Completed"
                        ? `${ex.summary?.passPercentage ?? 0}% Pass`
                        : "Scheduled"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* City Distribution & Recent Registrations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Cities */}
        <div className="bg-white dark:bg-[#111] p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-brand" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Top Cities / Villages
              </h2>
            </div>
            <Link
              href="/sevaks"
              className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-0.5"
            >
              Directory <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {cityBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400 py-4 text-center">
              No city distribution data available.
            </p>
          ) : (
            <div className="space-y-3">
              {cityBreakdown.map((city) => {
                const widthPct = Math.round((city.count / maxCityCount) * 100);
                return (
                  <div key={city._id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-zinc-200 truncate">
                        {city._id}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {city.count}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand/80"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Sevak Registrations */}
        <div className="bg-white dark:bg-[#111] p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-brand" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Recent Registrations
              </h2>
            </div>
            <Link
              href="/sevaks"
              className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-0.5"
            >
              View All <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {recentSevaks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400 py-4 text-center">
              No Sevaks registered yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {recentSevaks.map((sv) => {
                const fullName = [
                  sv.personal?.firstName,
                  sv.personal?.middleName,
                  sv.personal?.lastName,
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <div
                    key={String(sv._id)}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                        {sv.rollNumber ? `#${sv.rollNumber} · ` : ""}
                        {fullName || "Unnamed Sevak"}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {sv.ytkId || "No ID"} · {getCityLabel(sv.addresses?.current?.cityVillage)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        sv.status === "Arrived"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : sv.status === "Not Complete"
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                      }`}
                    >
                      {sv.status || "Pending"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function DashboardHome() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardMetrics />
    </Suspense>
  );
}
