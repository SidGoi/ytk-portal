import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { connectDB } from "@/lib/db";
import BatchStore from "@/models/BatchStore";
import Sevak from "@/models/Sevak";
import Room from "@/models/Room";
import MasterItem from "@/models/MasterItem";
import { sortBatchesLatestFirst } from "@/lib/batchUtils";
import { DashboardSkeleton } from "@/components/ui/PageSkeletons";
import { RegisteredSevakPieChart, type PieSlice } from "@/components/dashboard/RegisteredSevakPieChart";
import { ensureBatchesSyncedToMasters } from "@/lib/batchSync";
import { Users, UserCheck, Clock, BedDouble } from "lucide-react";

const BATCH_COLORS = ["#2563eb", "#10b981", "#6366f1", "#f59e0b", "#ec4899", "#06b6d4"];

async function DashboardMetrics() {
  await connection();
  const [cookieStore] = await Promise.all([cookies(), connectDB()]);
  await ensureBatchesSyncedToMasters();

  const savedBatchCode = cookieStore.get("ytk_active_batch")?.value || "";
  const store = await BatchStore.findOne({ key: "YTK_BATCHES" }).select("items").lean();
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

  const [
    sevakBreakdown,
    totalRooms,
    masterAgg,
  ] = await Promise.all([
    Sevak.aggregate<{ _id: { batch: string | null; status: string | null }; count: number }>([
      ...(activeBatch ? [{ $match: { talimBatch: activeBatch } }] : []),
      {
        $group: {
          _id: { batch: "$talimBatch", status: "$status" },
          count: { $sum: 1 },
        },
      },
    ]),
    Room.countDocuments({ isActive: true }),
    MasterItem.aggregate<{ total: number }>([
      { $unwind: "$items" },
      { $match: { "items.isActive": { $ne: false } } },
      { $count: "total" },
    ]),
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
    { label: "Total Registered Sevaks", value: totalSevaks, icon: Users, color: "text-blue-600 bg-blue-50" },
    { label: "Arrived Sevaks", value: arrivedSevaks, icon: UserCheck, color: "text-emerald-600 bg-emerald-50" },
    { label: "Incomplete Profiles", value: incompleteSevaks, icon: Clock, color: "text-amber-600 bg-amber-50" },
    { label: "Active Rooms Configured", value: totalRooms, icon: BedDouble, color: "text-indigo-600 bg-indigo-50" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl font-semibold text-slate-900">Satra Executive Overview</h1>
          <span className="rounded-lg bg-blue-50 border border-blue-200/70 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            {activeBatch ? `Batch ${activeBatch}` : "All Batches"}
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-0.5">
          Real-time Sevak arrival status, room capacity, and system configuration ({totalMasters} active master records).
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4"
            >
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${card.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500">{card.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-0.5">{card.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      <RegisteredSevakPieChart
        totalSevaks={totalSevaks}
        statusSlices={statusSlices}
        batchSlices={batchSlices}
      />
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