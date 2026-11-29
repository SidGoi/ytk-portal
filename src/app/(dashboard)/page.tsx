import { Suspense } from "react";
import { connection } from "next/server";
import { connectDB } from "@/lib/db";
import Sevak from "@/models/Sevak";
import Room from "@/models/Room";
import MasterItem from "@/models/MasterItem";
import { DashboardSkeleton } from "@/components/ui/PageSkeletons";
import { RegisteredSevakPieChart, type PieSlice } from "@/components/dashboard/RegisteredSevakPieChart";
import { ensureBatchesSyncedToMasters } from "@/lib/batchSync";
import { Users, UserCheck, Clock, BedDouble } from "lucide-react";

const BATCH_COLORS = ["#2563eb", "#10b981", "#6366f1", "#f59e0b", "#ec4899", "#06b6d4"];

async function DashboardMetrics() {
  await connection();
  await connectDB();
  await ensureBatchesSyncedToMasters();

  const [
    totalSevaks,
    arrivedSevaks,
    notArrivedSevaks,
    incompleteSevaks,
    totalRooms,
    masterAgg,
    batchCounts,
  ] = await Promise.all([
    Sevak.countDocuments(),
    Sevak.countDocuments({ status: "Arrived" }),
    Sevak.countDocuments({ status: "Not Arrived" }),
    Sevak.countDocuments({ status: "Not Complete" }),
    Room.countDocuments({ isActive: true }),
    MasterItem.aggregate<{ total: number }>([
      { $unwind: "$items" },
      { $match: { "items.isActive": { $ne: false } } },
      { $count: "total" },
    ]),
    Sevak.aggregate<{ _id: string | null; count: number }>([
      { $group: { _id: "$talimBatch", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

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
        <h1 className="text-xl font-semibold text-slate-900">Satra Executive Overview</h1>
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