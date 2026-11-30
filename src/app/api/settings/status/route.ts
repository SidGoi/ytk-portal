import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import BatchStore from "@/models/BatchStore";
import Sevak from "@/models/Sevak";
import Room from "@/models/Room";
import ClassroomLayout from "@/models/Classroom";
import GroupSession from "@/models/GroupSession";
import { ExamSchedule } from "@/models/Exam";
import { RoomAllocation } from "@/models/RoomAllocation";
import { syncMastersToBatchStore } from "@/lib/batchSync";
import { recordAuditLog } from "@/lib/auditLogger";

async function buildSystemStatus() {
  const db = mongoose.connection.db;
  const [
    store,
    sevaksCount,
    examsCount,
    classroomsCount,
    roomsCount,
    allocationsCount,
    groupsCount,
    collectionsInfo,
  ] = await Promise.all([
    BatchStore.findOne({ key: "YTK_BATCHES" })
      .select("items updatedAt")
      .lean<{ items?: Array<{ code: string }>; updatedAt?: Date } | null>(),
    Sevak.countDocuments(),
    ExamSchedule.countDocuments(),
    ClassroomLayout.countDocuments(),
    Room.countDocuments({ isActive: true }),
    RoomAllocation.countDocuments(),
    GroupSession.countDocuments(),
    db ? db.listCollections().toArray() : Promise.resolve([]),
  ]);

  const batchViews = collectionsInfo
    .filter((c) => c.type === "view" && c.name.startsWith("batch_"))
    .map((c) => c.name)
    .sort();

  const batches = (store?.items || []).map((b) => b.code);

  return {
    databaseConnected: mongoose.connection.readyState === 1,
    activeBatches: batches,
    batchViewsCount: batchViews.length,
    batchViews,
    attendanceApiConfigured: Boolean((process.env.ATTENDANCE_API_URL || "").trim()),
    counts: {
      sevaks: sevaksCount,
      exams: examsCount,
      classrooms: classroomsCount,
      rooms: roomsCount,
      allocations: allocationsCount,
      groups: groupsCount,
    },
  };
}

export async function GET() {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const status = await buildSystemStatus();
  return NextResponse.json({
    ...status,
    user: {
      name: session.user?.name || "",
      email: session.user?.email || "",
      role: (session.user as { role?: string } | undefined)?.role || "COORDINATOR",
    },
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = (session.user as { role?: string } | undefined)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json(
      { error: "Admin authorization required." },
      { status: 403 }
    );
  }

  await connectDB();
  await syncMastersToBatchStore();
  const status = await buildSystemStatus();

  await recordAuditLog({
    session,
    req,
    action: "UPDATE",
    module: "SETTINGS",
    targetLabel: "Batch & Master Registry Sync",
    description: "Manually triggered BatchStore <-> MasterItem synchronization from System Settings",
  });

  return NextResponse.json({
    success: true,
    ...status,
  });
}
