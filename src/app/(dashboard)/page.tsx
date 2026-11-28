import { Suspense } from "react";
import { connection } from "next/server";
import { connectDB } from "@/lib/db";
import Sevak from "@/models/Sevak";
import Room from "@/models/Room";
import MasterItem from "@/models/MasterItem";
import { DashboardSkeleton } from "@/components/ui/PageSkeletons";
import { Users, UserCheck, Clock, BedDouble } from "lucide-react";

async function DashboardMetrics() {
  await connection();
  await connectDB();

  const [totalSevaks, arrivedSevaks, incompleteSevaks, totalRooms, totalMasters] = await Promise.all([
    Sevak.countDocuments(),
    Sevak.countDocuments({ status: "Arrived" }),
    Sevak.countDocuments({ status: "Not Complete" }),
    Room.countDocuments({ isActive: true }),
    MasterItem.countDocuments({ isActive: true }),
  ]);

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