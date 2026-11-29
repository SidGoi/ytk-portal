import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Room from "@/models/Room";
import Sevak from "@/models/Sevak";
import {
  RoomAllocation,
  RoomAllocationHistory,
  RoomLeaderHistory,
} from "@/models/RoomAllocation";
import {
  runAutoRoomAllocation,
  type AllocatableRoom,
  type AllocatableSevak,
  type PreviousHistoryEntry,
} from "@/lib/engines/roomAllocator";

interface SessionUser {
  name?: string | null;
  role?: string;
}

interface SevakDocLean extends AllocatableSevak {
  talimBatch?: string;
}

interface PopulatedAllocationLean {
  _id: { toString(): string };
  roomId?: { toString(): string } | null;
  talimBatch?: string;
  sleepingType: string;
  roomNumber: string;
  sevakId?: SevakDocLean | null;
}

interface HistoryLean {
  sevakId?: { toString(): string };
  talimBatch?: string;
  roomNumber: string;
  sleepingType: string;
  allocationDate?: Date;
  createdAt?: Date;
  startDate?: Date;
  endDate?: Date;
}

interface ManualAllocationItem {
  sevakId: string;
  sleepingType: "Bed" | "Bedding";
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export async function GET(req: Request) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const batch = (searchParams.get("batch") || "").trim();

    let query: Record<string, unknown> = {};
    if (batch) {
      const batchSevakIds = await Sevak.find({ talimBatch: batch }).distinct("_id");
      query = {
        $or: [{ talimBatch: batch }, { sevakId: { $in: batchSevakIds } }],
      };
    }

    const history = await RoomAllocationHistory.find(query)
      .sort({ allocationDate: -1, createdAt: -1 })
      .limit(150)
      .lean();
    return NextResponse.json(history);
  } catch (err: unknown) {
    console.error("GET /api/room/allocate error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to load allocation history.") },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as SessionUser | undefined)?.role;
    if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin authorization required" },
        { status: 403 }
      );
    }

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const adminName = session.user?.name || "Admin";

    // MODE 1: MANUAL MULTI-SEVAK ALLOCATION
    if (body.mode === "Manual") {
      const roomId = String(body.roomId || "").trim();
      if (!roomId) {
        return NextResponse.json({ error: "Please select a Room." }, { status: 400 });
      }

      // Normalize single or multi-sevak payload
      const rawItems: { sevakId?: unknown; sleepingType?: unknown }[] = Array.isArray(
        body.allocations
      )
        ? (body.allocations as { sevakId?: unknown; sleepingType?: unknown }[])
        : body.sevakId
        ? [{ sevakId: body.sevakId, sleepingType: body.sleepingType }]
        : [];

      const seenSevaks = new Set<string>();
      const items: ManualAllocationItem[] = [];
      for (const entry of rawItems) {
        const sid = String(entry?.sevakId || "").trim();
        const st = String(entry?.sleepingType || "");
        if (!sid) continue;
        if (st !== "Bed" && st !== "Bedding") {
          return NextResponse.json(
            { error: "Sleeping type must be Bed or Bedding for all selected Sevaks." },
            { status: 400 }
          );
        }
        if (!seenSevaks.has(sid)) {
          seenSevaks.add(sid);
          items.push({ sevakId: sid, sleepingType: st });
        }
      }

      if (items.length === 0) {
        return NextResponse.json(
          { error: "Please select at least one Sevak to allocate." },
          { status: 400 }
        );
      }

      const sevakIds = items.map((i) => i.sevakId);

      const [room, targetSevaks, existingAllocs, rawRoomOccupants] = await Promise.all([
        Room.findById(roomId),
        Sevak.find({ _id: { $in: sevakIds } }),
        RoomAllocation.find({ sevakId: { $in: sevakIds } }),
        RoomAllocation.find({ roomId, sevakId: { $nin: sevakIds } })
          .populate("sevakId", "talimBatch")
          .lean<PopulatedAllocationLean[]>(),
      ]);

      if (!room || !room.isActive) {
        return NextResponse.json({ error: "Selected Room is invalid or inactive." }, { status: 400 });
      }
      if (targetSevaks.length !== sevakIds.length) {
        return NextResponse.json(
          { error: "One or more selected Sevaks could not be found." },
          { status: 400 }
        );
      }

      const sevakMap = new Map(targetSevaks.map((s) => [s._id.toString(), s]));
      const existingAllocMap = new Map(
        existingAllocs.map((a) => [a.sevakId.toString(), a])
      );

      // Determine batch scope from selected batch or selected Sevaks
      const activeBatch =
        String(body.talimBatch || "").trim() ||
        String(targetSevaks[0]?.talimBatch || "").trim();

      const sameBatchOccupants = activeBatch
        ? rawRoomOccupants.filter(
            (o) =>
              Boolean(o.sevakId) &&
              (o.talimBatch === activeBatch || o.sevakId?.talimBatch === activeBatch)
          )
        : rawRoomOccupants.filter((o) => Boolean(o.sevakId));

      if (sameBatchOccupants.length + items.length > room.roomOccupancy) {
        return NextResponse.json(
          {
            error: `Room ${room.roomNumber} cannot fit ${items.length} Sevak(s). Available capacity: ${Math.max(
              0,
              room.roomOccupancy - sameBatchOccupants.length
            )} of ${room.roomOccupancy}.`,
          },
          { status: 400 }
        );
      }

      const usedBeds = sameBatchOccupants.filter((o) => o.sleepingType === "Bed").length;
      const usedBedding = sameBatchOccupants.filter(
        (o) => o.sleepingType === "Bedding"
      ).length;
      const newBeds = items.filter((i) => i.sleepingType === "Bed").length;
      const newBedding = items.filter((i) => i.sleepingType === "Bedding").length;

      if (usedBeds + newBeds > room.bedCount) {
        return NextResponse.json(
          {
            error: `Not enough Bed slots in Room ${room.roomNumber}. Requested ${newBeds}, available ${Math.max(
              0,
              room.bedCount - usedBeds
            )}.`,
          },
          { status: 400 }
        );
      }

      if (usedBedding + newBedding > room.beddingCount) {
        return NextResponse.json(
          {
            error: `Not enough Bedding slots in Room ${room.roomNumber}. Requested ${newBedding}, available ${Math.max(
              0,
              room.beddingCount - usedBedding
            )}.`,
          },
          { status: 400 }
        );
      }

      const now = new Date();
      for (const item of items) {
        const sevak = sevakMap.get(item.sevakId)!;
        const existingAlloc = existingAllocMap.get(item.sevakId);
        const sevakBatch = String(sevak.talimBatch || activeBatch || "");

        // If Sevak is leaving another room where they were active Room Leader, end that leadership
        if (existingAlloc && existingAlloc.roomId.toString() !== roomId) {
          await RoomLeaderHistory.updateMany(
            { roomId: existingAlloc.roomId, sevakId: item.sevakId, isActive: true },
            { $set: { isActive: false, endDate: now } }
          );
        }

        await RoomAllocation.findOneAndUpdate(
          { sevakId: item.sevakId },
          {
            sevakId: item.sevakId,
            talimBatch: sevakBatch,
            roomId,
            roomNumber: room.roomNumber,
            sleepingType: item.sleepingType,
            allocationType: "Manual",
            criteriaUsed: [],
            allocatedBy: adminName,
          },
          { upsert: true, new: true }
        );

        await RoomAllocationHistory.create({
          sevakId: item.sevakId,
          talimBatch: sevakBatch,
          sevakName: `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim(),
          sevakYtkId: sevak.ytkId,
          roomNumber: room.roomNumber,
          sleepingType: item.sleepingType,
          allocationType: "Manual",
          allocationDate: now,
          previousRoom: existingAlloc?.roomNumber || "",
          previousSleepingType: existingAlloc?.sleepingType || "",
          newRoom: room.roomNumber,
          newSleepingType: item.sleepingType,
          criteriaUsed: [],
          updatedBy: adminName,
        });
      }

      return NextResponse.json({ success: true, allocatedCount: items.length });
    }

    // MODE 2: AUTOMATIC CRITERIA-BASED ALLOCATION (NO DURATION)
    const selectedCriteria = Array.isArray(body.selectedCriteria)
      ? body.selectedCriteria.map(String)
      : [];
    const reshuffleAll = Boolean(body.reshuffleAll);
    const talimBatch = String(body.talimBatch || "").trim();

    const sevakQuery: Record<string, unknown> = { status: { $ne: "Not Complete" } };
    if (talimBatch) sevakQuery.talimBatch = talimBatch;

    const allSevaks = await Sevak.find(sevakQuery).lean<SevakDocLean[]>();
    const batchSevakIds = allSevaks.map((s) => s._id.toString());

    const historyQuery: Record<string, unknown> = talimBatch
      ? { $or: [{ talimBatch }, { sevakId: { $in: batchSevakIds } }] }
      : {};

    const [allRooms, pastHistories] = await Promise.all([
      Room.find({ isActive: true })
        .sort({ floor: 1, roomNumber: 1 })
        .lean<AllocatableRoom[]>(),
      RoomAllocationHistory.find(historyQuery)
        .sort({ allocationDate: -1, createdAt: -1 })
        .lean<HistoryLean[]>(),
    ]);

    if (allRooms.length === 0) {
      return NextResponse.json(
        { error: "No active rooms configured. Please add rooms first." },
        { status: 400 }
      );
    }
    if (allSevaks.length === 0) {
      return NextResponse.json(
        { error: "No eligible Sevaks found to allocate for this batch." },
        { status: 400 }
      );
    }

    const now = new Date();
    if (reshuffleAll) {
      if (talimBatch) {
        await Promise.all([
          RoomAllocation.deleteMany({ sevakId: { $in: batchSevakIds } }),
          RoomLeaderHistory.updateMany(
            { sevakId: { $in: batchSevakIds }, isActive: true },
            { $set: { isActive: false, endDate: now } }
          ),
        ]);
      } else {
        await Promise.all([
          RoomAllocation.deleteMany({}),
          RoomLeaderHistory.updateMany(
            { isActive: true },
            { $set: { isActive: false, endDate: now } }
          ),
        ]);
      }
    }

    const rawCurrentAllocations = await RoomAllocation.find()
      .populate("sevakId")
      .lean<PopulatedAllocationLean[]>();

    const currentAllocations = talimBatch
      ? rawCurrentAllocations.filter(
          (a) =>
            Boolean(a.sevakId) &&
            (a.talimBatch === talimBatch || a.sevakId?.talimBatch === talimBatch)
        )
      : rawCurrentAllocations.filter((a) => Boolean(a.sevakId));

    const allocatedIds = new Set(
      currentAllocations
        .map((a) => a.sevakId?._id?.toString())
        .filter((id): id is string => Boolean(id))
    );
    const unallocatedSevaks = allSevaks.filter(
      (s) => !allocatedIds.has(s._id.toString())
    );

    // Build history lookup per Sevak (matching roommates in the same room)
    const previousHistoryMap: Record<string, PreviousHistoryEntry> = {};
    const twelveHoursMs = 12 * 60 * 60 * 1000;

    for (const h of pastHistories) {
      const sid = h.sevakId?.toString();
      if (!sid) continue;
      if (!previousHistoryMap[sid]) {
        const rObj = allRooms.find((r) => r.roomNumber === h.roomNumber);
        previousHistoryMap[sid] = {
          lastRoom: h.roomNumber,
          lastFloor: rObj?.floor,
          lastSide: rObj?.side,
          lastSleepingType: h.sleepingType,
          pastRoommates: new Set<string>(),
        };
      }

      const hTime = new Date(h.allocationDate || h.createdAt || 0).getTime();
      const hStart = h.startDate ? new Date(h.startDate).getTime() : 0;
      const hEnd = h.endDate ? new Date(h.endDate).getTime() : 0;

      for (const other of pastHistories) {
        const osid = other.sevakId?.toString();
        if (!osid || osid === sid || other.roomNumber !== h.roomNumber) continue;

        if (hStart && hEnd && other.startDate && other.endDate) {
          const oStart = new Date(other.startDate).getTime();
          const oEnd = new Date(other.endDate).getTime();
          if (hStart <= oEnd && oStart <= hEnd) {
            previousHistoryMap[sid].pastRoommates.add(osid);
          }
        } else {
          const oTime = new Date(other.allocationDate || other.createdAt || 0).getTime();
          if (Math.abs(hTime - oTime) <= twelveHoursMs) {
            previousHistoryMap[sid].pastRoommates.add(osid);
          }
        }
      }
    }

    const plan = runAutoRoomAllocation({
      sevaks: unallocatedSevaks,
      rooms: allRooms,
      existingAllocations: currentAllocations.map((a) => ({
        roomId: a.roomId,
        sleepingType: a.sleepingType,
        sevak: a.sevakId,
      })),
      previousHistoryMap,
      selectedCriteria,
    });

    for (const item of plan) {
      const sevakWithBatch = item.sevak as SevakDocLean;
      const sevakBatch = String(sevakWithBatch.talimBatch || talimBatch || "");
      const sevakIdStr = item.sevak._id.toString();
      const roomIdStr = item.room._id.toString();

      await RoomAllocation.findOneAndUpdate(
        { sevakId: sevakIdStr },
        {
          sevakId: sevakIdStr,
          talimBatch: sevakBatch,
          roomId: roomIdStr,
          roomNumber: item.room.roomNumber,
          sleepingType: item.sleepingType,
          allocationType: "Automatic",
          criteriaUsed: selectedCriteria,
          allocatedBy: adminName,
        },
        { upsert: true, new: true }
      );

      await RoomAllocationHistory.create({
        sevakId: sevakIdStr,
        talimBatch: sevakBatch,
        sevakName: `${item.sevak.personal?.firstName || ""} ${item.sevak.personal?.lastName || ""}`.trim(),
        sevakYtkId: item.sevak.ytkId,
        roomNumber: item.room.roomNumber,
        sleepingType: item.sleepingType,
        allocationType: "Automatic",
        allocationDate: now,
        previousRoom: previousHistoryMap[item.sevak._id.toString()]?.lastRoom || "",
        previousSleepingType:
          previousHistoryMap[item.sevak._id.toString()]?.lastSleepingType || "",
        newRoom: item.room.roomNumber,
        newSleepingType: item.sleepingType,
        criteriaUsed: selectedCriteria,
        updatedBy: adminName,
      });
    }

    return NextResponse.json({ success: true, allocatedCount: plan.length });
  } catch (err: unknown) {
    console.error("POST /api/room/allocate error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to allocate rooms.") },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as SessionUser | undefined)?.role;
    if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const { searchParams } = new URL(req.url);
    const sevakId = searchParams.get("sevakId");
    if (!sevakId) {
      return NextResponse.json({ error: "Sevak ID is required." }, { status: 400 });
    }

    const removed = await RoomAllocation.findOneAndDelete({ sevakId });
    if (!removed) {
      return NextResponse.json({ error: "Allocation not found." }, { status: 404 });
    }

    await RoomLeaderHistory.updateMany(
      { roomId: removed.roomId, sevakId, isActive: true },
      { $set: { isActive: false, endDate: new Date() } }
    );

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("DELETE /api/room/allocate error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to remove allocation.") },
      { status: 500 }
    );
  }
<<<<<<< HEAD
}
=======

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
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
