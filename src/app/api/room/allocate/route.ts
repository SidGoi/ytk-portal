import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Room from "@/models/Room";
import Sevak from "@/models/Sevak";
import {
  RoomAllocation,
  RoomAllocationHistory,
} from "@/models/RoomAllocation";
import {
  pickNextVyavasthaNumber,
  runAutoRoomAllocation,
  type AllocatableRoom,
  type AllocatableSevak,
  type PreviousHistoryEntry,
} from "@/lib/engines/roomAllocator";
import { recordAuditLog } from "@/lib/auditLogger";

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
  vyavasthaNumber?: number | null;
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
  vyavasthaNumber: number | null;
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function getTotalSlots(room: {
  roomOccupancy: number;
  bedCount: number;
  beddingCount: number;
}): number {
  return Math.max(room.roomOccupancy, room.bedCount + room.beddingCount);
}

function getSleepingTypeForVyavastha(
  room: { bedCount: number },
  vyavasthaNumber: number
): "Bed" | "Bedding" {
  return vyavasthaNumber <= room.bedCount ? "Bed" : "Bedding";
}

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

      const rawItems: {
        sevakId?: unknown;
        sleepingType?: unknown;
        vyavasthaNumber?: unknown;
      }[] = Array.isArray(body.allocations)
        ? (body.allocations as {
            sevakId?: unknown;
            sleepingType?: unknown;
            vyavasthaNumber?: unknown;
          }[])
        : body.sevakId
        ? [
            {
              sevakId: body.sevakId,
              sleepingType: body.sleepingType,
              vyavasthaNumber: body.vyavasthaNumber,
            },
          ]
        : [];

      const seenSevaks = new Set<string>();
      const rawNormalized: {
        sevakId: string;
        sleepingType: string;
        vyavasthaNumber: number | null;
      }[] = [];

      for (const entry of rawItems) {
        const sid = String(entry?.sevakId || "").trim();
        if (!sid || seenSevaks.has(sid)) continue;
        seenSevaks.add(sid);
        const rawVyav = entry?.vyavasthaNumber;
        const parsedVyav =
          rawVyav !== undefined && rawVyav !== null && String(rawVyav).trim() !== ""
            ? Number(rawVyav)
            : null;
        if (parsedVyav !== null && (!Number.isInteger(parsedVyav) || parsedVyav < 1)) {
          return NextResponse.json(
            { error: "Vyavastha Number must be a positive whole number." },
            { status: 400 }
          );
        }
        rawNormalized.push({
          sevakId: sid,
          sleepingType: String(entry?.sleepingType || ""),
          vyavasthaNumber: parsedVyav,
        });
      }

      if (rawNormalized.length === 0) {
        return NextResponse.json(
          { error: "Please select at least one Sevak to allocate." },
          { status: 400 }
        );
      }

      const sevakIds = rawNormalized.map((i) => i.sevakId);

      const [room, targetSevaks, existingAllocs, rawRoomOccupants] = await Promise.all([
        Room.findById(roomId),
        Sevak.find({ _id: { $in: sevakIds } }),
        RoomAllocation.find({ sevakId: { $in: sevakIds } }),
        RoomAllocation.find({ roomId, sevakId: { $nin: sevakIds } })
          .populate("sevakId", "talimBatch")
          .lean<PopulatedAllocationLean[]>(),
      ]);

      if (!room || !room.isActive) {
        return NextResponse.json(
          { error: "Selected Room is invalid or inactive." },
          { status: 400 }
        );
      }
      if (targetSevaks.length !== sevakIds.length) {
        return NextResponse.json(
          { error: "One or more selected Sevaks could not be found." },
          { status: 400 }
        );
      }
      if (targetSevaks.some((s) => Boolean((s as { isPermanentlyInactive?: boolean }).isPermanentlyInactive))) {
        return NextResponse.json(
          { error: "Permanently Inactive Sevaks cannot be allocated a room." },
          { status: 400 }
        );
      }

      const totalSlots = getTotalSlots(room);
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

      const usedVyavastha = new Set<number>();
      for (const occ of sameBatchOccupants) {
        if (typeof occ.vyavasthaNumber === "number" && occ.vyavasthaNumber >= 1) {
          usedVyavastha.add(occ.vyavasthaNumber);
        }
      }

      // Resolve sleepingType & validate explicit vyavasthaNumbers
      const items: ManualAllocationItem[] = [];
      for (const entry of rawNormalized) {
        let sleepingType: "Bed" | "Bedding";
        if (entry.vyavasthaNumber !== null) {
          if (entry.vyavasthaNumber > totalSlots) {
            return NextResponse.json(
              {
                error: `Vyavastha #${entry.vyavasthaNumber} exceeds Room ${room.roomNumber} capacity (${totalSlots}).`,
              },
              { status: 400 }
            );
          }
          if (usedVyavastha.has(entry.vyavasthaNumber)) {
            return NextResponse.json(
              {
                error: `Vyavastha #${entry.vyavasthaNumber} in Room ${room.roomNumber} is already assigned or selected twice.`,
              },
              { status: 400 }
            );
          }
          usedVyavastha.add(entry.vyavasthaNumber);
          sleepingType = getSleepingTypeForVyavastha(room, entry.vyavasthaNumber);
        } else {
          if (entry.sleepingType !== "Bed" && entry.sleepingType !== "Bedding") {
            return NextResponse.json(
              { error: "Sleeping type must be Bed or Bedding for all selected Sevaks." },
              { status: 400 }
            );
          }
          sleepingType = entry.sleepingType;
        }
        items.push({
          sevakId: entry.sevakId,
          sleepingType,
          vyavasthaNumber: entry.vyavasthaNumber,
        });
      }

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

      const sevakMap = new Map(targetSevaks.map((s) => [s._id.toString(), s]));
      const existingAllocMap = new Map(
        existingAllocs.map((a) => [a.sevakId.toString(), a])
      );

      const now = new Date();
      for (const item of items) {
        const sevak = sevakMap.get(item.sevakId)!;
        const existingAlloc = existingAllocMap.get(item.sevakId);
        const sevakBatch = String(sevak.talimBatch || activeBatch || "");

        const assignedVyavastha =
          item.vyavasthaNumber !== null
            ? item.vyavasthaNumber
            : pickNextVyavasthaNumber(room, item.sleepingType, usedVyavastha);
        usedVyavastha.add(assignedVyavastha);

        const movedRoom = Boolean(
          existingAlloc && existingAlloc.roomId.toString() !== roomId
        );

        await RoomAllocation.findOneAndUpdate(
          { sevakId: item.sevakId },
          {
            sevakId: item.sevakId,
            talimBatch: sevakBatch,
            roomId,
            roomNumber: room.roomNumber,
            sleepingType: item.sleepingType,
            vyavasthaNumber: assignedVyavastha,
            ...(movedRoom ? { isLeader: false } : {}),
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
          previousVyavasthaNumber: existingAlloc?.vyavasthaNumber ?? null,
          newVyavasthaNumber: assignedVyavastha,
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

      await recordAuditLog({
        session,
        req,
        action: "CREATE",
        module: "ROOM_ALLOCATION",
        targetId: roomId,
        targetLabel: `Room ${room.roomNumber} (${items.length} Sevak${items.length === 1 ? "" : "s"})`,
        talimBatch: activeBatch || undefined,
        description: `Manually allocated ${items.length} Sevak(s) to Room ${room.roomNumber}`,
        metadata: { roomNumber: room.roomNumber, allocatedCount: items.length },
      });

      return NextResponse.json({ success: true, allocatedCount: items.length });
    }

    // MODE 2: AUTOMATIC CRITERIA-BASED ALLOCATION (NO DURATION)
    const selectedCriteria = Array.isArray(body.selectedCriteria)
      ? body.selectedCriteria.map(String)
      : [];
    const excludedRoomIds = new Set(
      Array.isArray(body.excludedRoomIds)
        ? body.excludedRoomIds.map((id) => String(id).trim()).filter(Boolean)
        : []
    );
    const reshuffleAll = Boolean(body.reshuffleAll);
    const talimBatch = String(body.talimBatch || "").trim();

    const sevakQuery: Record<string, unknown> = {
      status: { $ne: "Not Complete" },
      isPermanentlyInactive: { $ne: true },
    };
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
    const eligibleRooms = allRooms.filter(
      (r) => !excludedRoomIds.has(r._id.toString())
    );
    if (eligibleRooms.length === 0) {
      return NextResponse.json(
        {
          error:
            "All active rooms are excluded. Please keep at least one room available for auto allocation.",
        },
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
        await RoomAllocation.deleteMany({ sevakId: { $in: batchSevakIds } });
      } else {
        await RoomAllocation.deleteMany({});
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
      rooms: eligibleRooms,
      existingAllocations: currentAllocations.map((a) => ({
        roomId: a.roomId,
        sleepingType: a.sleepingType,
        vyavasthaNumber: a.vyavasthaNumber,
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
          vyavasthaNumber: item.vyavasthaNumber,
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
        previousVyavasthaNumber: null,
        newVyavasthaNumber: item.vyavasthaNumber,
        allocationType: "Automatic",
        allocationDate: now,
        previousRoom: previousHistoryMap[sevakIdStr]?.lastRoom || "",
        previousSleepingType:
          previousHistoryMap[sevakIdStr]?.lastSleepingType || "",
        newRoom: item.room.roomNumber,
        newSleepingType: item.sleepingType,
        criteriaUsed: selectedCriteria,
        updatedBy: adminName,
      });
    }

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "ROOM_ALLOCATION",
      targetLabel: `Auto-Allocation (${plan.length} Sevak${plan.length === 1 ? "" : "s"})`,
      talimBatch: talimBatch || undefined,
      description: `Ran automatic room allocation (${plan.length} Sevak(s) assigned${reshuffleAll ? ", full reshuffle" : ""})`,
      metadata: { allocatedCount: plan.length, criteria: selectedCriteria, reshuffleAll },
    });

    return NextResponse.json({ success: true, allocatedCount: plan.length });
  } catch (err: unknown) {
    console.error("POST /api/room/allocate error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to allocate rooms.") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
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
    const body = (await req.json()) as {
      sevakId?: string;
      roomId?: string;
      vyavasthaNumber?: number;
      talimBatch?: string;
    };
    const sevakId = String(body.sevakId || "").trim();
    const roomId = String(body.roomId || "").trim();
    const vyavasthaNumber = Number(body.vyavasthaNumber);
    const adminName = session.user?.name || "Admin";

    if (!sevakId || !roomId || !Number.isInteger(vyavasthaNumber) || vyavasthaNumber < 1) {
      return NextResponse.json(
        { error: "Valid Sevak, Room, and Vyavastha Number are required." },
        { status: 400 }
      );
    }

    const [room, currentAlloc, sevak] = await Promise.all([
      Room.findById(roomId),
      RoomAllocation.findOne({ sevakId, roomId }),
      Sevak.findById(sevakId),
    ]);

    if (!room || !room.isActive || !currentAlloc || !sevak) {
      return NextResponse.json(
        { error: "Room allocation record not found." },
        { status: 404 }
      );
    }

    const totalSlots = getTotalSlots(room);
    if (vyavasthaNumber > totalSlots) {
      return NextResponse.json(
        { error: `Vyavastha Number must be between 1 and ${totalSlots}.` },
        { status: 400 }
      );
    }

    if (currentAlloc.vyavasthaNumber === vyavasthaNumber) {
      return NextResponse.json({ success: true });
    }

    const activeBatch =
      String(body.talimBatch || "").trim() ||
      String(currentAlloc.talimBatch || sevak.talimBatch || "");

    const roomOccupants = await RoomAllocation.find({
      roomId,
      sevakId: { $ne: sevakId },
    })
      .populate("sevakId", "ytkId personal talimBatch")
      .lean<PopulatedAllocationLean[]>();

    const sameBatchOthers = activeBatch
      ? roomOccupants.filter(
          (o) =>
            Boolean(o.sevakId) &&
            (o.talimBatch === activeBatch || o.sevakId?.talimBatch === activeBatch)
        )
      : roomOccupants.filter((o) => Boolean(o.sevakId));

    const conflictOther = sameBatchOthers.find(
      (o) => o.vyavasthaNumber === vyavasthaNumber
    );

    const newSleepingType = getSleepingTypeForVyavastha(room, vyavasthaNumber);
    const oldVyavastha = currentAlloc.vyavasthaNumber ?? null;
    const oldSleepingType = currentAlloc.sleepingType;
    const now = new Date();

    if (conflictOther && conflictOther.sevakId) {
      // Determine target slot for the displaced occupant
      const usedSet = new Set<number>();
      for (const o of sameBatchOthers) {
        if (
          o._id.toString() !== conflictOther._id.toString() &&
          typeof o.vyavasthaNumber === "number"
        ) {
          usedSet.add(o.vyavasthaNumber);
        }
      }
      usedSet.add(vyavasthaNumber);

      let otherNewVyavastha: number;
      if (oldVyavastha !== null && !usedSet.has(oldVyavastha)) {
        otherNewVyavastha = oldVyavastha;
      } else {
        otherNewVyavastha = pickNextVyavasthaNumber(
          room,
          conflictOther.sleepingType === "Bed" ? "Bed" : "Bedding",
          usedSet
        );
      }

      const otherNewSleeping = getSleepingTypeForVyavastha(room, otherNewVyavastha);
      const otherOldSleeping = conflictOther.sleepingType;
      const otherOldVyavastha = conflictOther.vyavasthaNumber ?? null;

      await Promise.all([
        RoomAllocation.findByIdAndUpdate(currentAlloc._id, {
          $set: {
            vyavasthaNumber,
            sleepingType: newSleepingType,
            allocationType: "Manual",
            allocatedBy: adminName,
          },
        }),
        RoomAllocation.findByIdAndUpdate(conflictOther._id, {
          $set: {
            vyavasthaNumber: otherNewVyavastha,
            sleepingType: otherNewSleeping,
            allocationType: "Manual",
            allocatedBy: adminName,
          },
        }),
        RoomAllocationHistory.create({
          sevakId,
          talimBatch: activeBatch,
          sevakName: `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim(),
          sevakYtkId: sevak.ytkId,
          roomNumber: room.roomNumber,
          sleepingType: newSleepingType,
          previousVyavasthaNumber: oldVyavastha,
          newVyavasthaNumber: vyavasthaNumber,
          allocationType: "Manual",
          allocationDate: now,
          previousRoom: room.roomNumber,
          previousSleepingType: oldSleepingType,
          newRoom: room.roomNumber,
          newSleepingType,
          criteriaUsed: [],
          updatedBy: adminName,
        }),
        RoomAllocationHistory.create({
          sevakId: conflictOther.sevakId._id.toString(),
          talimBatch: activeBatch,
          sevakName: `${conflictOther.sevakId.personal?.firstName || ""} ${conflictOther.sevakId.personal?.lastName || ""}`.trim(),
          sevakYtkId: conflictOther.sevakId.ytkId,
          roomNumber: room.roomNumber,
          sleepingType: otherNewSleeping,
          previousVyavasthaNumber: otherOldVyavastha,
          newVyavasthaNumber: otherNewVyavastha,
          allocationType: "Manual",
          allocationDate: now,
          previousRoom: room.roomNumber,
          previousSleepingType: otherOldSleeping,
          newRoom: room.roomNumber,
          newSleepingType: otherNewSleeping,
          criteriaUsed: [],
          updatedBy: adminName,
        }),
      ]);

      return NextResponse.json({ success: true, swapped: true });
    }

    await Promise.all([
      RoomAllocation.findByIdAndUpdate(currentAlloc._id, {
        $set: {
          vyavasthaNumber,
          sleepingType: newSleepingType,
          allocationType: "Manual",
          allocatedBy: adminName,
        },
      }),
      RoomAllocationHistory.create({
        sevakId,
        talimBatch: activeBatch,
        sevakName: `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim(),
        sevakYtkId: sevak.ytkId,
        roomNumber: room.roomNumber,
        sleepingType: newSleepingType,
        previousVyavasthaNumber: oldVyavastha,
        newVyavasthaNumber: vyavasthaNumber,
        allocationType: "Manual",
        allocationDate: now,
        previousRoom: room.roomNumber,
        previousSleepingType: oldSleepingType,
        newRoom: room.roomNumber,
        newSleepingType,
        criteriaUsed: [],
        updatedBy: adminName,
      }),
    ]);

    return NextResponse.json({ success: true, swapped: false });
  } catch (err: unknown) {
    console.error("PATCH /api/room/allocate error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to update Vyavastha Number.") },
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

    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "ROOM_ALLOCATION",
      targetId: String(removed.roomId || ""),
      targetLabel: `Room ${removed.roomNumber || ""}`,
      talimBatch: typeof removed.talimBatch === "string" ? removed.talimBatch : undefined,
      description: `Removed Sevak allocation (${sevakId}) from Room ${removed.roomNumber || ""}`,
      severity: "WARNING",
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("DELETE /api/room/allocate error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to remove allocation.") },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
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
    const body = (await req.json()) as {
      talimBatch?: string;
      allocations?: {
        sevakId?: string;
        roomId?: string;
        vyavasthaNumber?: number | null;
        sleepingType?: string;
      }[];
    };

    const talimBatch = String(body.talimBatch || "").trim();
    const rawList = Array.isArray(body.allocations) ? body.allocations : [];
    const adminName = session.user?.name || "Admin";

    const desiredBySevak = new Map<
      string,
      { roomId: string; vyavasthaNumber: number | null; preferredType: string }
    >();
    for (const item of rawList) {
      const sid = String(item?.sevakId || "").trim();
      const rid = String(item?.roomId || "").trim();
      if (!sid || !rid) continue;
      const vyav =
        typeof item.vyavasthaNumber === "number" &&
        Number.isInteger(item.vyavasthaNumber) &&
        item.vyavasthaNumber >= 1
          ? item.vyavasthaNumber
          : null;
      desiredBySevak.set(sid, {
        roomId: rid,
        vyavasthaNumber: vyav,
        preferredType: String(item.sleepingType || ""),
      });
    }

    const sevakFilter: Record<string, unknown> = { isPermanentlyInactive: { $ne: true } };
    if (talimBatch) sevakFilter.talimBatch = talimBatch;

    const [allRooms, batchSevaks, rawExisting] = await Promise.all([
      Room.find({ isActive: true }).lean<
        {
          _id: { toString(): string };
          roomNumber: string;
          roomOccupancy: number;
          bedCount: number;
          beddingCount: number;
        }[]
      >(),
      Sevak.find(sevakFilter)
        .select("_id ytkId talimBatch personal")
        .lean<SevakDocLean[]>(),
      RoomAllocation.find()
        .populate("sevakId", "ytkId talimBatch personal")
        .lean<
          (PopulatedAllocationLean & {
            isLeader?: boolean;
            allocationType?: string;
          })[]
        >(),
    ]);

    const roomMap = new Map(allRooms.map((r) => [r._id.toString(), r]));
    const sevakMap = new Map(batchSevaks.map((s) => [s._id.toString(), s]));

    const existingForScope = talimBatch
      ? rawExisting.filter(
          (a) =>
            Boolean(a.sevakId) &&
            (a.talimBatch === talimBatch || a.sevakId?.talimBatch === talimBatch)
        )
      : rawExisting.filter((a) => Boolean(a.sevakId));

    const existingMap = new Map(
      existingForScope.map((a) => [a.sevakId!._id.toString(), a])
    );

    // Group desired allocations by room and validate capacities + resolve Vyavastha slots
    const byRoom = new Map<
      string,
      { sevakId: string; vyavasthaNumber: number | null; preferredType: string }[]
    >();
    for (const [sid, entry] of desiredBySevak.entries()) {
      if (!sevakMap.has(sid)) {
        return NextResponse.json(
          { error: "One or more Sevaks do not belong to the active batch." },
          { status: 400 }
        );
      }
      if (!roomMap.has(entry.roomId)) {
        return NextResponse.json(
          { error: "One or more selected rooms are invalid or inactive." },
          { status: 400 }
        );
      }
      const list = byRoom.get(entry.roomId) || [];
      list.push({
        sevakId: sid,
        vyavasthaNumber: entry.vyavasthaNumber,
        preferredType: entry.preferredType,
      });
      byRoom.set(entry.roomId, list);
    }

    const resolvedBySevak = new Map<
      string,
      {
        roomId: string;
        roomNumber: string;
        sleepingType: "Bed" | "Bedding";
        vyavasthaNumber: number;
      }
    >();

    for (const [rid, entries] of byRoom.entries()) {
      const room = roomMap.get(rid)!;
      if (entries.length > room.roomOccupancy) {
        return NextResponse.json(
          {
            error: `Room ${room.roomNumber} exceeds max occupancy (${entries.length}/${room.roomOccupancy}).`,
          },
          { status: 400 }
        );
      }

      const totalSlots = getTotalSlots(room);
      const usedVyavastha = new Set<number>();
      let bedsLeft = room.bedCount;
      let beddingLeft = room.beddingCount;

      // Pass 1: honor valid, unique explicit vyavasthaNumbers
      const pending: { sevakId: string; preferredType: string }[] = [];
      for (const entry of entries) {
        const v = entry.vyavasthaNumber;
        if (v !== null && v <= totalSlots && !usedVyavastha.has(v)) {
          const st = getSleepingTypeForVyavastha(room, v);
          if (st === "Bed" && bedsLeft > 0) {
            usedVyavastha.add(v);
            bedsLeft--;
            resolvedBySevak.set(entry.sevakId, {
              roomId: rid,
              roomNumber: room.roomNumber,
              sleepingType: st,
              vyavasthaNumber: v,
            });
            continue;
          }
          if (st === "Bedding" && beddingLeft > 0) {
            usedVyavastha.add(v);
            beddingLeft--;
            resolvedBySevak.set(entry.sevakId, {
              roomId: rid,
              roomNumber: room.roomNumber,
              sleepingType: st,
              vyavasthaNumber: v,
            });
            continue;
          }
        }
        pending.push({ sevakId: entry.sevakId, preferredType: entry.preferredType });
      }

      // Pass 2: assign free slots for remaining entries in this room
      for (const entry of pending) {
        let st: "Bed" | "Bedding";
        if (entry.preferredType === "Bed" && bedsLeft > 0) {
          st = "Bed";
        } else if (entry.preferredType === "Bedding" && beddingLeft > 0) {
          st = "Bedding";
        } else if (bedsLeft > 0) {
          st = "Bed";
        } else if (beddingLeft > 0) {
          st = "Bedding";
        } else {
          return NextResponse.json(
            {
              error: `Room ${room.roomNumber} does not have enough Bed/Bedding slots.`,
            },
            { status: 400 }
          );
        }

        const vyav = pickNextVyavasthaNumber(room, st, usedVyavastha);
        usedVyavastha.add(vyav);
        if (st === "Bed") bedsLeft--;
        else beddingLeft--;

        resolvedBySevak.set(entry.sevakId, {
          roomId: rid,
          roomNumber: room.roomNumber,
          sleepingType: st,
          vyavasthaNumber: vyav,
        });
      }
    }

    const now = new Date();
    let updatedCount = 0;
    let removedCount = 0;

    // Remove unallocated Sevaks
    for (const [sid, existing] of existingMap.entries()) {
      if (!resolvedBySevak.has(sid)) {
        await RoomAllocation.deleteOne({ sevakId: sid });
        removedCount++;
        const sevak = existing.sevakId;
        if (sevak) {
          await RoomAllocationHistory.create({
            sevakId: sid,
            talimBatch: String(existing.talimBatch || sevak.talimBatch || talimBatch || ""),
            sevakName: `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim(),
            sevakYtkId: sevak.ytkId,
            roomNumber: "Unassigned",
            sleepingType: existing.sleepingType === "Bedding" ? "Bedding" : "Bed",
            previousVyavasthaNumber: existing.vyavasthaNumber ?? null,
            newVyavasthaNumber: null,
            allocationType: "Manual",
            allocationDate: now,
            previousRoom: existing.roomNumber,
            previousSleepingType: existing.sleepingType,
            newRoom: "Unassigned",
            newSleepingType: "—",
            criteriaUsed: [],
            updatedBy: adminName,
          });
        }
      }
    }

    // Apply additions / moves / slot updates
    for (const [sid, next] of resolvedBySevak.entries()) {
      const existing = existingMap.get(sid);
      const sevak = sevakMap.get(sid)!;
      const sevakBatch = String(sevak.talimBatch || talimBatch || "");

      const unchanged =
        existing &&
        existing.roomId?.toString() === next.roomId &&
        existing.sleepingType === next.sleepingType &&
        (existing.vyavasthaNumber ?? null) === next.vyavasthaNumber;

      if (unchanged) continue;

      const movedRoom = Boolean(
        existing && existing.roomId?.toString() !== next.roomId
      );

      await RoomAllocation.findOneAndUpdate(
        { sevakId: sid },
        {
          sevakId: sid,
          talimBatch: sevakBatch,
          roomId: next.roomId,
          roomNumber: next.roomNumber,
          sleepingType: next.sleepingType,
          vyavasthaNumber: next.vyavasthaNumber,
          ...(movedRoom || !existing ? { isLeader: false } : {}),
          allocationType: "Manual",
          criteriaUsed: [],
          allocatedBy: adminName,
        },
        { upsert: true, new: true }
      );

      await RoomAllocationHistory.create({
        sevakId: sid,
        talimBatch: sevakBatch,
        sevakName: `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim(),
        sevakYtkId: sevak.ytkId,
        roomNumber: next.roomNumber,
        sleepingType: next.sleepingType,
        previousVyavasthaNumber: existing?.vyavasthaNumber ?? null,
        newVyavasthaNumber: next.vyavasthaNumber,
        allocationType: "Manual",
        allocationDate: now,
        previousRoom: existing?.roomNumber || "",
        previousSleepingType: existing?.sleepingType || "",
        newRoom: next.roomNumber,
        newSleepingType: next.sleepingType,
        criteriaUsed: [],
        updatedBy: adminName,
      });

      updatedCount++;
    }

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "ROOM_ALLOCATION",
      targetLabel: talimBatch ? `Batch ${talimBatch}` : "All Batches",
      talimBatch: talimBatch || undefined,
      description: `Saved interactive room board changes (${updatedCount} assigned/moved, ${removedCount} unallocated)`,
      metadata: { updatedCount, removedCount },
    });

    return NextResponse.json({
      success: true,
      updatedCount,
      removedCount,
    });
  } catch (err: unknown) {
    console.error("PUT /api/room/allocate error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to save room allocation changes.") },
      { status: 500 }
    );
  }
}
