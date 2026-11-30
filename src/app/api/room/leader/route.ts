import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Room from "@/models/Room";
import Sevak from "@/models/Sevak";
import { RoomAllocation, RoomLeaderHistory } from "@/models/RoomAllocation";
import { recordAuditLog } from "@/lib/auditLogger";

interface SessionUser {
  name?: string | null;
  role?: string;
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

    let query: Record<string, unknown> = {};
    if (batch) {
      const batchSevakIds = await Sevak.find({ talimBatch: batch }).distinct("_id");
      query = {
        $or: [{ talimBatch: batch }, { sevakId: { $in: batchSevakIds } }],
      };
    }

    const history = await RoomLeaderHistory.find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return NextResponse.json(history);
  } catch (err: unknown) {
    console.error("GET /api/room/leader error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to load room leader history.") },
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
    const body = (await req.json()) as {
      roomId?: string;
      sevakId?: string;
      talimBatch?: string;
    };
    const roomId = String(body.roomId || "").trim();
    const sevakId = String(body.sevakId || "").trim();
    const batch = String(body.talimBatch || "").trim();
    const adminName = session.user?.name || "Admin";

    if (!roomId) {
      return NextResponse.json({ error: "Please select a Room." }, { status: 400 });
    }

    const room = await Room.findById(roomId);
    if (!room || !room.isActive) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }

    let previousActiveQuery: Record<string, unknown> = { roomId, isActive: true };
    if (batch) {
      const batchSevakIds = await Sevak.find({ talimBatch: batch }).distinct("_id");
      previousActiveQuery = {
        roomId,
        isActive: true,
        $or: [{ talimBatch: batch }, { sevakId: { $in: batchSevakIds } }],
      };
    }

    const previousActive = await RoomLeaderHistory.findOne(previousActiveQuery);

    if (!sevakId) {
      if (previousActive) {
        previousActive.isActive = false;
        previousActive.endDate = new Date();
        await previousActive.save();
        await recordAuditLog({
          session,
          req,
          action: "UPDATE",
          module: "ROOM_ALLOCATION",
          targetId: roomId,
          targetLabel: `Room ${room.roomNumber}`,
          talimBatch: batch || undefined,
          description: `Removed room leader from Room ${room.roomNumber}`,
        });
      }
      return NextResponse.json({ success: true, message: "Room Leader removed" });
    }

    // Verify Sevak is currently allocated to this room before changing leader
    const isAllocated = await RoomAllocation.findOne({ roomId, sevakId });
    if (!isAllocated) {
      return NextResponse.json(
        { error: "Selected Sevak is not currently allocated to this room." },
        { status: 400 }
      );
    }

    const sevak = await Sevak.findById(sevakId);
    if (!sevak) {
      return NextResponse.json({ error: "Sevak not found." }, { status: 404 });
    }

    if (previousActive) {
      if (previousActive.sevakId.toString() === sevakId) {
        return NextResponse.json(previousActive);
      }
      previousActive.isActive = false;
      previousActive.endDate = new Date();
      await previousActive.save();
    }

    const record = await RoomLeaderHistory.create({
      roomId,
      roomNumber: room.roomNumber,
      talimBatch: String(sevak.talimBatch || batch || ""),
      sevakId,
      sevakName: `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim(),
      sevakYtkId: sevak.ytkId,
      previousLeaderName: previousActive
        ? `${previousActive.sevakName} (${previousActive.sevakYtkId})`
        : "",
      isActive: true,
      updatedBy: adminName,
    });

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "ROOM_ALLOCATION",
      targetId: roomId,
      targetLabel: `Room ${room.roomNumber} -> ${record.sevakName}`,
      talimBatch: String(sevak.talimBatch || batch || ""),
      description: `Assigned Room Leader for Room ${room.roomNumber}: ${record.sevakName} (${record.sevakYtkId})`,
    });

    return NextResponse.json(record);
  } catch (err: unknown) {
    console.error("POST /api/room/leader error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to update room leader.") },
      { status: 500 }
    );
  }
}
