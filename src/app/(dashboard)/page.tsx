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
import {
  DashboardStatusCards,
  type DashboardSevakQuickRow,
} from "@/components/dashboard/DashboardStatusCards";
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
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";

const BATCH_COLORS = ["#2563eb", "#10b981", "#6366f1", "#f59e0b", "#ec4899", "#06b6d4"];

interface RecentSevakRow {
  _id: unknown;
  rollNumber?: number;
  ytkId?: string;
  status?: string;
  isPermanentlyInactive?: boolean;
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

interface AvailabilitySevakLean {
  _id: unknown;
  rollNumber?: number;
  ytkId?: string;
  status?: string;
  availabilityStatus?: string;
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
    talimKshetra?: unknown;
  };
  contact?: {
    primary?: {
      mobileNo?: string;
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

function getSevakInitials(firstName?: string, lastName?: string): string {
  const f = (firstName || "").trim().charAt(0).toUpperCase();
  const l = (lastName || "").trim().charAt(0).toUpperCase();
  return `${f}${l}` || "S";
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
  const activeSevakMatch = { ...batchMatch, isPermanentlyInactive: { $ne: true } };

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
    sickAndUnavailableRaw,
    kshetraMasterDoc,
  ] = await Promise.all([
    Sevak.aggregate<{
      _id: { batch: string | null; status: string | null; inactive: boolean };
      count: number;
    }>([
      ...(activeBatch ? [{ $match: batchMatch }] : []),
      {
        $group: {
          _id: {
            batch: "$talimBatch",
            status: "$status",
            inactive: { $eq: ["$isPermanentlyInactive", true] },
          },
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
      { $match: activeSevakMatch },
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
      .select("rollNumber ytkId status isPermanentlyInactive talimBatch personal addresses.current.cityVillage")
      .sort({ createdAt: -1 })
      .limit(6)
      .lean<RecentSevakRow[]>(),
    Sevak.find({
      ...activeSevakMatch,
      availabilityStatus: { $in: ["Sick", "Unavailable"] },
    })
      .select(
        "rollNumber ytkId status availabilityStatus talimBatch personal.firstName personal.middleName personal.lastName addresses.current.cityVillage addresses.talimKshetra contact.primary.mobileNo"
      )
      .sort({ rollNumber: 1, createdAt: 1 })
      .lean<AvailabilitySevakLean[]>(),
    MasterItem.findOne({ $or: [{ categoryKey: "KSHETRA" }, { category: "KSHETRA" }] })
      .select("items")
      .lean<{ items?: Array<{ _id: unknown; name?: string }> } | null>(),
  ]);

  const flaggedIds = sickAndUnavailableRaw.map((s) => String(s._id));
  const flaggedAllocs =
    flaggedIds.length > 0
      ? await RoomAllocation.find({ sevakId: { $in: flaggedIds } })
          .select("sevakId roomNumber sleepingType")
          .lean<Array<{ sevakId: unknown; roomNumber?: string; sleepingType?: string }>>()
      : [];
  const flaggedAllocMap = new Map(
    flaggedAllocs.map((a) => [
      String(a.sevakId),
      { roomNumber: a.roomNumber || "", sleepingType: a.sleepingType || "" },
    ])
  );
  const kshetraMap = new Map<string, string>(
    (kshetraMasterDoc?.items || []).map((k) => [String(k._id), String(k.name || "")])
  );

  const toQuickRow = (sv: AvailabilitySevakLean): DashboardSevakQuickRow => {
    const id = String(sv._id);
    const fullName = [
      sv.personal?.firstName,
      sv.personal?.middleName,
      sv.personal?.lastName,
    ]
      .filter(Boolean)
      .join(" ");
    const kVal = sv.addresses?.talimKshetra;
    const kshetraName =
      typeof kVal === "object" && kVal !== null
        ? String((kVal as { name?: string }).name || "")
        : kshetraMap.get(String(kVal || "")) || String(kVal || "");
    const alloc = flaggedAllocMap.get(id);
    return {
      _id: id,
      rollNumber: typeof sv.rollNumber === "number" ? sv.rollNumber : null,
      ytkId: sv.ytkId || "",
      name: fullName || "Unnamed Sevak",
      city: getCityLabel(sv.addresses?.current?.cityVillage),
      kshetra: kshetraName,
      mobileNo: sv.contact?.primary?.mobileNo || "",
      roomNumber: alloc?.roomNumber || "",
      sleepingType: alloc?.sleepingType || "",
      status: sv.status || "Not Arrived",
      talimBatch: sv.talimBatch || "",
    };
  };

  const sickSevaks: DashboardSevakQuickRow[] = [];
  const unavailableSevaks: DashboardSevakQuickRow[] = [];
  for (const sv of sickAndUnavailableRaw) {
    if (sv.availabilityStatus === "Sick") {
      sickSevaks.push(toQuickRow(sv));
    } else if (sv.availabilityStatus === "Unavailable") {
      unavailableSevaks.push(toQuickRow(sv));
    }
  }

  let totalSevaks = 0;
  let totalActiveSevaks = 0;
  let inactiveSevaks = 0;
  let arrivedSevaks = 0;
  let notArrivedSevaks = 0;
  let incompleteSevaks = 0;
  const batchCountMap = new Map<string, number>();

  for (const row of sevakBreakdown) {
    totalSevaks += row.count;
    if (row._id.inactive) {
      inactiveSevaks += row.count;
    } else {
      totalActiveSevaks += row.count;
      if (row._id.status === "Arrived") arrivedSevaks += row.count;
      else if (row._id.status === "Not Arrived") notArrivedSevaks += row.count;
      else if (row._id.status === "Not Complete") incompleteSevaks += row.count;
    }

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
    totalActiveSevaks - arrivedSevaks - notArrivedSevaks - incompleteSevaks
  );

  const statusSlices: PieSlice[] = [
    { label: "Arrived", count: arrivedSevaks, color: "#10b981" },
    { label: "Not Arrived", count: notArrivedSevaks, color: "#2563eb" },
    { label: "Not Complete", count: incompleteSevaks, color: "#f59e0b" },
    ...(inactiveSevaks > 0
      ? [{ label: "Permanently Inactive", count: inactiveSevaks, color: "#e11d48" }]
      : []),
    ...(otherStatusCount > 0
      ? [{ label: "Other", count: otherStatusCount, color: "#64748b" }]
      : []),
  ];

  const batchSlices: PieSlice[] = batchCounts.map((item, idx) => ({
    label: item._id ? `Batch ${item._id}` : "Unassigned Batch",
    count: item.count,
    color: BATCH_COLORS[idx % BATCH_COLORS.length],
  }));

  const quickActions = [
    ...(taskActor?.canViewTasks ? [{ label: "My Task", href: "/tasks", icon: CheckSquare }] : []),
    ...(taskActor?.canAssignTasks
      ? [{ label: "Assign Task", href: "/tasks/assign", icon: ClipboardList }]
      : []),
    ...(taskActor?.canViewGroth ? [{ label: "Groth", href: "/groth", icon: Sparkles }] : []),
    { label: "Register Sevak", href: "/sevaks/register", icon: UserPlus },
    { label: "Allocate Rooms", href: "/rooms/allocate", icon: BedDouble },
    { label: "Seating Blueprint", href: "/seating", icon: Grid3X3 },
    { label: "Attendance Feed", href: "/attendance", icon: CalendarCheck },
  ];

  const maxCityCount = Math.max(1, ...cityBreakdown.map((c) => c.count));

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Executive Command Hero & Quick Actions */}
      <section className="relative overflow-hidden rounded-3xl bg-white/95 dark:bg-[#111216] border border-slate-200/75 dark:border-zinc-800/85 p-5 sm:p-6 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl dark:bg-blue-500/15"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
                Satra Executive Overview
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/60 px-3 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                {activeBatch ? `Batch ${activeBatch}` : "All Batches"}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              Real-time Sevak strength, availability, accommodation, seating, exam analytics, and master catalog (
              <span className="font-semibold text-slate-700 dark:text-zinc-200 tabular-nums">
                {totalMasters}
              </span>{" "}
              active records).
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.href}
                  href={action.href}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-slate-50/85 dark:bg-[#181a20] px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-[#1f222a] hover:border-slate-300 dark:hover:border-zinc-700 hover:shadow-xs transition-all"
                >
                  <Icon className="w-3.5 h-3.5 text-brand shrink-0" />
                  {action.label}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Primary Interactive 4 States: Total, Total Active, Sick, Unavailable */}
      <DashboardStatusCards
        activeBatch={activeBatch}
        totalCount={totalSevaks}
        totalActiveCount={totalActiveSevaks}
        arrivedCount={arrivedSevaks}
        notArrivedCount={notArrivedSevaks}
        incompleteCount={incompleteSevaks}
        inactiveCount={inactiveSevaks}
        sickSevaks={sickSevaks}
        unavailableSevaks={unavailableSevaks}
      />

      {/* Pie Breakdown */}
      <RegisteredSevakPieChart
        totalSevaks={totalSevaks}
        statusSlices={statusSlices}
        batchSlices={batchSlices}
      />

      {/* Operational Coverage Bento Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Accommodation Card */}
        <div className="bg-white/95 dark:bg-[#111216] p-5 sm:p-6 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <BedDouble className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate">
                Accommodation Utilization
              </h2>
            </div>
            <Link
              href="/rooms/allocate"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-slate-50/90 dark:bg-[#181a20] hover:bg-slate-100 dark:hover:bg-zinc-800 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 transition-colors shrink-0"
            >
              <ArrowUpRight className="w-3 h-3" /> Manage
            </Link>
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-xs gap-2">
              <span className="text-slate-500 dark:text-zinc-400">
                {allocatedCount} Sevaks allotted of {roomSummary.totalCapacity} capacity
              </span>
              <span className="font-bold text-slate-900 dark:text-zinc-100 tabular-nums shrink-0">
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
          <div className="grid grid-cols-3 gap-2.5 pt-1 text-center">
            <div className="rounded-2xl bg-slate-50/85 dark:bg-[#171920] p-3 border border-slate-200/60 dark:border-zinc-800/80">
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Rooms</p>
              <p className="text-sm font-bold text-slate-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                {roomSummary.activeRooms}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50/85 dark:bg-[#171920] p-3 border border-slate-200/60 dark:border-zinc-800/80">
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Beds</p>
              <p className="text-sm font-bold text-slate-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                {roomSummary.bedCount}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50/85 dark:bg-[#171920] p-3 border border-slate-200/60 dark:border-zinc-800/80">
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Vacant</p>
              <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                {Math.max(0, roomSummary.totalCapacity - allocatedCount)}
              </p>
            </div>
          </div>
        </div>

        {/* Seating & Groups Card */}
        <div className="bg-white/95 dark:bg-[#111216] p-5 sm:p-6 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Grid3X3 className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate">
                Seating &amp; Study Groups
              </h2>
            </div>
            <Link
              href="/seating"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-slate-50/90 dark:bg-[#181a20] hover:bg-slate-100 dark:hover:bg-zinc-800 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 transition-colors shrink-0"
            >
              <ArrowUpRight className="w-3 h-3" /> Blueprints
            </Link>
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-xs gap-2">
              <span className="text-slate-500 dark:text-zinc-400">
                {seatingSummary.assignedSeats} seats assigned across {seatingSummary.totalLayouts} hall(s)
              </span>
              <span className="font-bold text-slate-900 dark:text-zinc-100 tabular-nums shrink-0">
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
              className="rounded-2xl bg-slate-50/85 dark:bg-[#171920] p-3 border border-slate-200/60 dark:border-zinc-800/80 hover:bg-white dark:hover:bg-[#1d2028] hover:border-slate-300 dark:hover:border-zinc-700 transition-all"
            >
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">Available Seats</p>
              <p className="text-base font-bold text-slate-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                {seatingSummary.totalSeats}
              </p>
            </Link>
            <Link
              href="/groups"
              className="rounded-2xl bg-slate-50/85 dark:bg-[#171920] p-3 border border-slate-200/60 dark:border-zinc-800/80 hover:bg-white dark:hover:bg-[#1d2028] hover:border-slate-300 dark:hover:border-zinc-700 transition-all"
            >
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                <Network className="w-3 h-3" /> Active Groups
              </div>
              <p className="text-base font-bold text-slate-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                {groupSummary.totalGroups}{" "}
                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400">
                  ({groupSummary.totalSessions} sessions)
                </span>
              </p>
            </Link>
          </div>
        </div>

        {/* Recent Exams Summary */}
        <div className="bg-white/95 dark:bg-[#111216] p-5 sm:p-6 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate">
                  Recent Exams
                </h2>
                {completedExams.length > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Avg pass rate{" "}
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {avgPassRate}%
                    </span>
                  </p>
                )}
              </div>
            </div>
            <Link
              href="/exams"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-slate-50/90 dark:bg-[#181a20] hover:bg-slate-100 dark:hover:bg-zinc-800 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 transition-colors shrink-0"
            >
              <ArrowUpRight className="w-3 h-3" /> View all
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
                  className="flex items-center justify-between gap-2.5 rounded-2xl bg-slate-50/85 dark:bg-[#171920] px-3.5 py-2.5 border border-slate-200/60 dark:border-zinc-800/80"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {ex.examName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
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
                      className={`inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                        ex.status === "Completed"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "bg-blue-500/10 text-blue-700 dark:text-blue-300"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          ex.status === "Completed" ? "bg-emerald-500" : "bg-blue-500"
                        }`}
                      />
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
        <div className="bg-white/95 dark:bg-[#111216] p-5 sm:p-6 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate">
                Top Cities / Villages
              </h2>
            </div>
            <Link
              href="/sevaks"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-slate-50/90 dark:bg-[#181a20] hover:bg-slate-100 dark:hover:bg-zinc-800 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 transition-colors shrink-0"
            >
              <ArrowUpRight className="w-3 h-3" /> Directory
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
                  <div
                    key={city._id}
                    className="rounded-2xl bg-slate-50/75 dark:bg-[#171920] px-3.5 py-2.5 border border-slate-200/50 dark:border-zinc-800/70 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-700 dark:text-zinc-200 truncate">
                        {city._id}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-white dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800 px-2 py-0.5 text-[11px] font-bold text-slate-800 dark:text-zinc-100 tabular-nums">
                        {city.count}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200/70 dark:bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand/85 transition-all"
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
        <div className="bg-white/95 dark:bg-[#111216] p-5 sm:p-6 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate">
                Recent Registrations
              </h2>
            </div>
            <Link
              href="/sevaks"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-slate-50/90 dark:bg-[#181a20] hover:bg-slate-100 dark:hover:bg-zinc-800 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 transition-colors shrink-0"
            >
              <ArrowUpRight className="w-3 h-3" /> View all
            </Link>
          </div>
          {recentSevaks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400 py-4 text-center">
              No Sevaks registered yet.
            </p>
          ) : (
            <div className="space-y-2">
              {recentSevaks.map((sv) => {
                const fullName = [
                  sv.personal?.firstName,
                  sv.personal?.middleName,
                  sv.personal?.lastName,
                ]
                  .filter(Boolean)
                  .join(" ");
                const initials = getSevakInitials(
                  sv.personal?.firstName,
                  sv.personal?.lastName
                );
                return (
                  <div
                    key={String(sv._id)}
                    className="rounded-2xl bg-slate-50/80 dark:bg-[#171920] px-3.5 py-2.5 border border-slate-200/55 dark:border-zinc-800/80 flex items-center justify-between gap-3 hover:bg-white dark:hover:bg-[#1d2028] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/50 text-xs font-bold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {sv.rollNumber ? `#${sv.rollNumber} · ` : ""}
                          {fullName || "Unnamed Sevak"}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {sv.ytkId || "No ID"} · {getCityLabel(sv.addresses?.current?.cityVillage)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        sv.isPermanentlyInactive
                          ? "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
                          : sv.status === "Arrived"
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                          : sv.status === "Not Complete"
                          ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300"
                          : "bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-300"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          sv.isPermanentlyInactive
                            ? "bg-rose-500"
                            : sv.status === "Arrived"
                            ? "bg-emerald-500"
                            : sv.status === "Not Complete"
                            ? "bg-amber-500"
                            : "bg-blue-500"
                        }`}
                      />
                      {sv.isPermanentlyInactive ? "Inactive" : sv.status || "Pending"}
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
