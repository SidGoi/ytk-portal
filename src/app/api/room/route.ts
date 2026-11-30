import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Room from "@/models/Room";
import { RoomAllocation, RoomLeaderHistory } from "@/models/RoomAllocation";
import {
  computeFieldChanges,
  formatFieldChangesSummary,
  recordAuditLog,
} from "@/lib/auditLogger";

interface SessionUser {
  name?: string | null;
  role?: string;
}

interface RoomLean {
  _id: { toString(): string };
  bedCount: number;
  beddingCount: number;
  roomNumber: string;
  floor: string;
  side?: string;
  roomConfiguration?: string;
  roomOccupancy: number;
  totalSleepingCapacity: number;
}

interface AllocationLean {
  _id: { toString(): string };
  roomId?: { toString(): string } | null;
  talimBatch?: string;
  sevakId?: { _id?: { toString(): string }; talimBatch?: string; rollNumber?: number } | null;
  sleepingType: string;
  vyavasthaNumber?: number | null;
}

interface LeaderLean {
  roomId?: { toString(): string } | null;
  talimBatch?: string;
  sevakId?: { toString(): string };
  sevakName?: string;
}

function getCol(row: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== "") {
      return row[k];
    }
  }
  return undefined;
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const { searchParams } = new URL(req.url);
    const batch = (searchParams.get("batch") || "").trim();

    const [rooms, allocations, activeLeaders] = await Promise.all([
      Room.find({ isActive: true }).sort({ floor: 1, roomNumber: 1 }).lean<RoomLean[]>(),
      RoomAllocation.find()
        .populate("sevakId", "ytkId rollNumber personal talimBatch")
        .lean<AllocationLean[]>(),
      RoomLeaderHistory.find({ isActive: true }).lean<LeaderLean[]>(),
    ]);

    const batchAllocations = batch
      ? allocations.filter(
          (a) =>
            Boolean(a.sevakId) &&
            (a.talimBatch === batch || a.sevakId?.talimBatch === batch)
        )
      : allocations.filter((a) => Boolean(a.sevakId));

    const enriched = rooms.map((r) => {
      const rid = r._id.toString();
      const occupants = batchAllocations
        .filter((a) => a.roomId?.toString() === rid)
        .sort((a, b) => {
          const av = typeof a.vyavasthaNumber === "number" ? a.vyavasthaNumber : Number.MAX_SAFE_INTEGER;
          const bv = typeof b.vyavasthaNumber === "number" ? b.vyavasthaNumber : Number.MAX_SAFE_INTEGER;
          if (av !== bv) return av - bv;
          return (a.sevakId?.rollNumber || 0) - (b.sevakId?.rollNumber || 0);
        });
      const occupantSevakIds = new Set(
        occupants.map((o) => o.sevakId?._id?.toString()).filter(Boolean)
      );
      const leader = activeLeaders.find(
        (l) =>
          l.roomId?.toString() === rid &&
          (!batch || (l.sevakId && occupantSevakIds.has(l.sevakId.toString())))
      );
      const usedBeds = occupants.filter((o) => o.sleepingType === "Bed").length;
      const usedBedding = occupants.filter((o) => o.sleepingType === "Bedding").length;

      return {
        ...r,
        occupants,
        occupiedCount: occupants.length,
        availableBeds: Math.max(0, r.bedCount - usedBeds),
        availableBedding: Math.max(0, r.beddingCount - usedBedding),
        activeLeader: leader || null,
      };
    });

    return NextResponse.json(enriched);
  } catch (err: unknown) {
    console.error("GET /api/room error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to load rooms.") },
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
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;

    // Bulk Upload Mode
    if (Array.isArray(body.bulkRooms)) {
      const validDocs: Record<string, unknown>[] = [];
      const errors: string[] = [];
      const seenRoomNumbers = new Set<string>();
      let reactivatedCount = 0;

      for (let i = 0; i < body.bulkRooms.length; i++) {
        const row = (body.bulkRooms[i] || {}) as Record<string, unknown>;
        const roomNumber = String(
          getCol(row, ["roomNumber", "Room Number", "Room No", "roomNo", "number", "Number"]) || ""
        ).trim();
        const floor = String(getCol(row, ["floor", "Floor"]) || "").trim();
        const side = String(
          getCol(row, ["side", "Side", "Side / Wing", "wing", "Wing", "building", "Building"]) || ""
        ).trim();
        const roomConfiguration = String(
          getCol(row, ["roomConfiguration", "Room Configuration", "configuration", "Configuration"]) || ""
        ).trim();
        const bedCount = Number(getCol(row, ["bedCount", "Bed Count", "beds", "Beds"]) ?? 0);
        const beddingCount = Number(
          getCol(row, ["beddingCount", "Bedding Count", "bedding", "Bedding"]) ?? 0
        );
        const rawOcc = getCol(row, [
          "roomOccupancy",
          "Max Occupancy",
          "Occupancy",
          "occupancy",
          "capacity",
          "Capacity",
        ]);
        const roomOccupancy = Number(rawOcc ?? bedCount + beddingCount);

        if (!roomNumber || !floor) {
          errors.push(`Row ${i + 1}: Missing Room Number or Floor.`);
          continue;
        }
        if (
          Number.isNaN(bedCount) ||
          Number.isNaN(beddingCount) ||
          bedCount < 0 ||
          beddingCount < 0 ||
          bedCount + beddingCount <= 0
        ) {
          errors.push(`Row ${i + 1} (Room ${roomNumber}): Bed Count + Bedding Count must be > 0.`);
          continue;
        }
        if (Number.isNaN(roomOccupancy) || roomOccupancy < 1) {
          errors.push(`Row ${i + 1} (Room ${roomNumber}): Max Occupancy must be at least 1.`);
          continue;
        }
        if (seenRoomNumbers.has(roomNumber)) {
          errors.push(`Row ${i + 1}: Duplicate Room Number "${roomNumber}" in file skipped.`);
          continue;
        }
        seenRoomNumbers.add(roomNumber);

        const exists = await Room.findOne({ roomNumber });
        if (exists) {
          if (exists.isActive) {
            errors.push(`Row ${i + 1}: Duplicate Room Number "${roomNumber}" skipped.`);
            continue;
          }
          // Reactivate previously soft-deleted room
          exists.roomConfiguration = roomConfiguration;
          exists.floor = floor;
          exists.side = side;
          exists.leftWing = String(row.leftWing || "").trim();
          exists.rightWing = String(row.rightWing || "").trim();
          exists.roomOccupancy = roomOccupancy;
          exists.bedCount = bedCount;
          exists.beddingCount = beddingCount;
          exists.totalSleepingCapacity = bedCount + beddingCount;
          exists.isActive = true;
          await exists.save();
          reactivatedCount++;
          continue;
        }

        validDocs.push({
          roomConfiguration,
          floor,
          side,
          leftWing: String(row.leftWing || "").trim(),
          rightWing: String(row.rightWing || "").trim(),
          roomNumber,
          roomOccupancy,
          bedCount,
          beddingCount,
          totalSleepingCapacity: bedCount + beddingCount,
          isActive: true,
        });
      }

      if (validDocs.length > 0) await Room.insertMany(validDocs);
      return NextResponse.json({
        insertedCount: validDocs.length + reactivatedCount,
        errors,
      });
    }

    // Single Manual Room Creation
    const roomNumber = String(body.roomNumber || "").trim();
    const floor = String(body.floor || "").trim();
    const side = String(body.side || "").trim();
    const roomConfiguration = String(body.roomConfiguration || "").trim();
    const bedCount = Number(body.bedCount ?? 0);
    const beddingCount = Number(body.beddingCount ?? 0);
    const totalSleepingCapacity = bedCount + beddingCount;
    const roomOccupancy = Number(
      body.roomOccupancy !== undefined && body.roomOccupancy !== ""
        ? body.roomOccupancy
        : totalSleepingCapacity
    );

    if (!floor || !roomNumber) {
      return NextResponse.json(
        { error: "Floor and Room Number are required." },
        { status: 400 }
      );
    }
    if (Number.isNaN(bedCount) || Number.isNaN(beddingCount) || bedCount < 0 || beddingCount < 0) {
      return NextResponse.json(
        { error: "Bed Count and Bedding Count cannot be negative." },
        { status: 400 }
      );
    }
    if (totalSleepingCapacity < 1) {
      return NextResponse.json(
        { error: "Total Sleeping Capacity (Bed + Bedding) must be at least 1." },
        { status: 400 }
      );
    }
    if (Number.isNaN(roomOccupancy) || roomOccupancy < 1) {
      return NextResponse.json(
        { error: "Max Occupancy must be at least 1." },
        { status: 400 }
      );
    }

    const existing = await Room.findOne({ roomNumber });
    if (existing) {
      if (existing.isActive) {
        return NextResponse.json(
          { error: `Room Number "${roomNumber}" already exists.` },
          { status: 400 }
        );
      }
      // Reactivate previously deleted room with updated values
      existing.roomConfiguration = roomConfiguration;
      existing.floor = floor;
      existing.side = side;
      existing.leftWing = String(body.leftWing || "").trim();
      existing.rightWing = String(body.rightWing || "").trim();
      existing.roomOccupancy = roomOccupancy;
      existing.bedCount = bedCount;
      existing.beddingCount = beddingCount;
      existing.totalSleepingCapacity = totalSleepingCapacity;
      existing.isActive = true;
      await existing.save();
      await recordAuditLog({
        session,
        req,
        action: "CREATE",
        module: "ROOMS",
        targetId: String(existing._id),
        targetLabel: `Room ${roomNumber}`,
        description: `Reactivated Room ${roomNumber} (Floor ${floor}, Side ${side}, Capacity ${roomOccupancy})`,
        metadata: { bedCount, beddingCount, roomOccupancy },
      });
      return NextResponse.json(existing, { status: 201 });
    }

    const created = await Room.create({
      roomConfiguration,
      floor,
      side,
      leftWing: String(body.leftWing || "").trim(),
      rightWing: String(body.rightWing || "").trim(),
      roomNumber,
      roomOccupancy,
      bedCount,
      beddingCount,
      totalSleepingCapacity,
      isActive: true,
    });

    await recordAuditLog({
      session,
      req,
      action: "CREATE",
      module: "ROOMS",
      targetId: String(created._id),
      targetLabel: `Room ${roomNumber}`,
      description: `Created Room ${roomNumber} (Floor ${floor}, Side ${side}, Capacity ${roomOccupancy})`,
      metadata: { bedCount, beddingCount, roomOccupancy },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    console.error("POST /api/room error:", err);
    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: "A room with this Room Number already exists." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to save room.") },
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
    const body = (await req.json()) as Record<string, unknown>;
    const id = String(body._id || body.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Room ID is required." }, { status: 400 });
    }

    const room = await Room.findById(id);
    if (!room || !room.isActive) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }

    const roomNumber = String(body.roomNumber || "").trim();
    const floor = String(body.floor || "").trim();
    const side = String(body.side || "").trim();
    const roomConfiguration = String(body.roomConfiguration || "").trim();
    const bedCount = Number(body.bedCount ?? 0);
    const beddingCount = Number(body.beddingCount ?? 0);
    const totalSleepingCapacity = bedCount + beddingCount;
    const roomOccupancy = Number(
      body.roomOccupancy !== undefined && body.roomOccupancy !== ""
        ? body.roomOccupancy
        : totalSleepingCapacity
    );

    if (!floor || !roomNumber) {
      return NextResponse.json(
        { error: "Floor and Room Number are required." },
        { status: 400 }
      );
    }
    if (totalSleepingCapacity < 1 || bedCount < 0 || beddingCount < 0) {
      return NextResponse.json(
        { error: "Bed + Bedding capacity must be at least 1." },
        { status: 400 }
      );
    }
    if (Number.isNaN(roomOccupancy) || roomOccupancy < 1) {
      return NextResponse.json(
        { error: "Max Occupancy must be at least 1." },
        { status: 400 }
      );
    }

    const duplicate = await Room.findOne({ roomNumber, _id: { $ne: id } });
    if (duplicate) {
      return NextResponse.json(
        { error: `Room Number "${roomNumber}" is already in use.` },
        { status: 400 }
      );
    }

    const occupants = await RoomAllocation.find({ roomId: id }).lean<AllocationLean[]>();
    const usedBeds = occupants.filter((o) => o.sleepingType === "Bed").length;
    const usedBedding = occupants.filter((o) => o.sleepingType === "Bedding").length;

    if (occupants.length > roomOccupancy) {
      return NextResponse.json(
        { error: `Cannot set Max Occupancy below current occupants (${occupants.length}).` },
        { status: 400 }
      );
    }
    if (usedBeds > bedCount) {
      return NextResponse.json(
        { error: `Cannot set Bed Count below currently allocated Beds (${usedBeds}).` },
        { status: 400 }
      );
    }
    if (usedBedding > beddingCount) {
      return NextResponse.json(
        { error: `Cannot set Bedding Count below currently allocated Bedding (${usedBedding}).` },
        { status: 400 }
      );
    }

    const beforeSnap = {
      roomConfiguration: room.roomConfiguration,
      floor: room.floor,
      side: room.side,
      roomNumber: room.roomNumber,
      roomOccupancy: room.roomOccupancy,
      bedCount: room.bedCount,
      beddingCount: room.beddingCount,
      totalSleepingCapacity: room.totalSleepingCapacity,
    };
    const afterSnap = {
      roomConfiguration,
      floor,
      side,
      roomNumber,
      roomOccupancy,
      bedCount,
      beddingCount,
      totalSleepingCapacity,
    };
    const changes = computeFieldChanges(beforeSnap, afterSnap);
    const diffSummary = formatFieldChangesSummary(changes);

    const previousRoomNumber = room.roomNumber;
    room.roomConfiguration = roomConfiguration;
    room.floor = floor;
    room.side = side;
    room.roomNumber = roomNumber;
    room.roomOccupancy = roomOccupancy;
    room.bedCount = bedCount;
    room.beddingCount = beddingCount;
    room.totalSleepingCapacity = totalSleepingCapacity;
    await room.save();

    if (previousRoomNumber !== roomNumber) {
      await Promise.all([
        RoomAllocation.updateMany({ roomId: id }, { $set: { roomNumber } }),
        RoomLeaderHistory.updateMany({ roomId: id, isActive: true }, { $set: { roomNumber } }),
      ]);
    }

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "ROOMS",
      targetId: String(room._id),
      targetLabel: `Room ${roomNumber}`,
      description: `Updated Room ${roomNumber}${diffSummary ? ` · ${diffSummary}` : ""}`,
      metadata: { changes, bedCount, beddingCount, roomOccupancy },
    });

    return NextResponse.json(room);
  } catch (err: unknown) {
    console.error("PATCH /api/room error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to update room.") },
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
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    await connectDB();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Room ID is required." }, { status: 400 });
    }

    const activeOccupants = await RoomAllocation.countDocuments({ roomId: id });
    if (activeOccupants > 0) {
      return NextResponse.json(
        { error: "Cannot delete a room that has active Sevak allocations. Unallocate occupants first." },
        { status: 400 }
      );
    }

    const updated = await Room.findByIdAndUpdate(id, { isActive: false }, { new: true });
    if (!updated) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }

    await RoomLeaderHistory.updateMany(
      { roomId: id, isActive: true },
      { $set: { isActive: false, endDate: new Date() } }
    );

    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "ROOMS",
      targetId: String(updated._id),
      targetLabel: `Room ${updated.roomNumber}`,
      description: `Deactivated/Deleted Room ${updated.roomNumber}`,
      severity: "WARNING",
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("DELETE /api/room error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to delete room.") },
      { status: 500 }
    );
  }
}
