import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Room from "@/models/Room";
import Sevak from "@/models/Sevak";
import { RoomAllocation } from "@/models/RoomAllocation";
import { recordAuditLog } from "@/lib/auditLogger";

interface SessionUser {
  role?: string;
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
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

    if (!roomId) {
      return NextResponse.json({ error: "Please select a Room." }, { status: 400 });
    }

    const room = await Room.findById(roomId);
    if (!room || !room.isActive) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }

    let clearQuery: Record<string, unknown> = { roomId, isLeader: true };
    if (batch) {
      const batchSevakIds = await Sevak.find({ talimBatch: batch }).distinct("_id");
      clearQuery = {
        roomId,
        isLeader: true,
        $or: [{ talimBatch: batch }, { sevakId: { $in: batchSevakIds } }],
      };
    }

    if (!sevakId) {
      await RoomAllocation.updateMany(clearQuery, { $set: { isLeader: false } });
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
      return NextResponse.json({ success: true, message: "Room Leader removed" });
    }

    // Verify Sevak is currently allocated to this room before assigning leader
    const allocation = await RoomAllocation.findOne({ roomId, sevakId });
    if (!allocation) {
      return NextResponse.json(
        { error: "Selected Sevak is not currently allocated to this room." },
        { status: 400 }
      );
    }

    const sevak = await Sevak.findById(sevakId);
    if (!sevak) {
      return NextResponse.json({ error: "Sevak not found." }, { status: 404 });
    }

    const sevakBatch = String(sevak.talimBatch || batch || "");
    if (sevakBatch) {
      const batchSevakIds = await Sevak.find({ talimBatch: sevakBatch }).distinct("_id");
      clearQuery = {
        roomId,
        isLeader: true,
        $or: [{ talimBatch: sevakBatch }, { sevakId: { $in: batchSevakIds } }],
      };
    }

    await RoomAllocation.updateMany(clearQuery, { $set: { isLeader: false } });
    allocation.isLeader = true;
    await allocation.save();

    const sevakName =
      `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim();

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "ROOM_ALLOCATION",
      targetId: roomId,
      targetLabel: `Room ${room.roomNumber} -> ${sevakName}`,
      talimBatch: sevakBatch,
      description: `Assigned Room Leader for Room ${room.roomNumber}: ${sevakName} (${sevak.ytkId})`,
    });

    return NextResponse.json({
      success: true,
      sevakId,
      sevakName,
      sevakYtkId: sevak.ytkId,
    });
  } catch (err: unknown) {
    console.error("POST /api/room/leader error:", err);
    return NextResponse.json(
      { error: getErrorMessage(err, "Failed to update room leader.") },
      { status: 500 }
    );
  }
}
