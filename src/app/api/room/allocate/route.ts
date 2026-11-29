import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Room from "@/models/Room";
import Sevak from "@/models/Sevak";
import { RoomAllocation, RoomAllocationHistory } from "@/models/RoomAllocation";
import { runAutoRoomAllocation } from "@/lib/engines/roomAllocator";

export async function GET() {
  await connectDB();
  const history = await RoomAllocationHistory.find().sort({ createdAt: -1 }).limit(100).lean();
  return NextResponse.json(history);
}

export async function POST(req: Request) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Super Admin authorization required" }, { status: 403 });
  }

  await connectDB();
  const body = await req.json();
  const adminName = session?.user?.name || "Super Admin";

  // MODE 1: MANUAL ALLOCATION
  if (body.mode === "Manual") {
    const { sevakId, roomId, sleepingType, startDate, endDate, durationLabel } = body;
    const [room, sevak, existingAlloc, roomOccupants] = await Promise.all([
      Room.findById(roomId),
      Sevak.findById(sevakId),
      RoomAllocation.findOne({ sevakId }),
      RoomAllocation.find({ roomId, sevakId: { $ne: sevakId } }),
    ]);

    if (!room || !sevak) return NextResponse.json({ error: "Invalid Room or Sevak" }, { status: 400 });

    if (roomOccupants.length >= room.roomOccupancy) {
      return NextResponse.json({ error: `Room ${room.roomNumber} has reached max occupancy.` }, { status: 400 });
    }

    const usedOfType = roomOccupants.filter((o) => o.sleepingType === sleepingType).length;
    const maxOfType = sleepingType === "Bed" ? room.bedCount : room.beddingCount;
    if (usedOfType >= maxOfType) {
      return NextResponse.json(
        { error: `No ${sleepingType} slots available in Room ${room.roomNumber}.` },
        { status: 400 }
      );
    }

    await RoomAllocation.findOneAndUpdate(
      { sevakId },
      {
        sevakId,
        roomId,
        roomNumber: room.roomNumber,
        sleepingType,
        allocationType: "Manual",
        startDate,
        endDate,
        durationLabel,
        criteriaUsed: [],
        allocatedBy: adminName,
      },
      { upsert: true, new: true }
    );

    await RoomAllocationHistory.create({
      sevakId,
      sevakName: `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim(),
      sevakYtkId: sevak.ytkId,
      roomNumber: room.roomNumber,
      sleepingType,
      allocationType: "Manual",
      startDate,
      endDate,
      duration: durationLabel,
      previousRoom: existingAlloc?.roomNumber || "",
      previousSleepingType: existingAlloc?.sleepingType || "",
      newRoom: room.roomNumber,
      newSleepingType: sleepingType,
      criteriaUsed: [],
      updatedBy: adminName,
    });

    return NextResponse.json({ success: true });
  }

  // MODE 2: AUTOMATIC CRITERIA-BASED ALLOCATION
  const { selectedCriteria = [], startDate, endDate, durationLabel, reshuffleAll = false, talimBatch = "" } = body;
  const [allSevaks, allRooms, currentAllocations, pastHistories] = await Promise.all([
    Sevak.find({
      ...(talimBatch ? { talimBatch } : {}),
      status: { $ne: "Not Complete" },
    }).lean(),
    Room.find({ isActive: true }).lean(),
    reshuffleAll ? Promise.resolve([]) : RoomAllocation.find().populate("sevakId").lean(),
    RoomAllocationHistory.find().sort({ createdAt: -1 }).lean(),
  ]);

  if (reshuffleAll) {
    await RoomAllocation.deleteMany({});
  }

  const allocatedIds = new Set(currentAllocations.map((a: any) => a.sevakId?._id?.toString()));
  const unallocatedSevaks = allSevaks.filter((s: any) => !allocatedIds.has(s._id.toString()));

  // Build history lookup per Sevak for reshuffling criteria
  const previousHistoryMap: Record<string, any> = {};
  for (const h of pastHistories as any[]) {
    const sid = h.sevakId.toString();
    if (!previousHistoryMap[sid]) {
      const rObj: any = allRooms.find((r: any) => r.roomNumber === h.roomNumber);
      previousHistoryMap[sid] = {
        lastRoom: h.roomNumber,
        lastFloor: rObj?.floor,
        lastSide: rObj?.side,
        lastSleepingType: h.sleepingType,
        pastRoommates: new Set<string>(),
      };
    }
  }

  const plan = runAutoRoomAllocation({
    sevaks: unallocatedSevaks,
    rooms: allRooms,
    existingAllocations: currentAllocations.map((a: any) => ({ ...a, sevak: a.sevakId })),
    previousHistoryMap,
    selectedCriteria,
  });

  for (const item of plan) {
    await RoomAllocation.create({
      sevakId: item.sevak._id,
      roomId: item.room._id,
      roomNumber: item.room.roomNumber,
      sleepingType: item.sleepingType,
      allocationType: "Automatic",
      startDate,
      endDate,
      durationLabel,
      criteriaUsed: selectedCriteria,
      allocatedBy: adminName,
    });

    await RoomAllocationHistory.create({
      sevakId: item.sevak._id,
      sevakName: `${item.sevak.personal?.firstName || ""} ${item.sevak.personal?.lastName || ""}`.trim(),
      sevakYtkId: item.sevak.ytkId,
      roomNumber: item.room.roomNumber,
      sleepingType: item.sleepingType,
      allocationType: "Automatic",
      startDate,
      endDate,
      duration: durationLabel,
      previousRoom: previousHistoryMap[item.sevak._id.toString()]?.lastRoom || "",
      previousSleepingType: previousHistoryMap[item.sevak._id.toString()]?.lastSleepingType || "",
      newRoom: item.room.roomNumber,
      newSleepingType: item.sleepingType,
      criteriaUsed: selectedCriteria,
      updatedBy: adminName,
    });
  }

  return NextResponse.json({ success: true, allocatedCount: plan.length });
}