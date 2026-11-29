import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Room from "@/models/Room";
import Sevak from "@/models/Sevak";
import { RoomAllocation, RoomLeaderHistory } from "@/models/RoomAllocation";

export async function GET() {
  await connectDB();
  const history = await RoomLeaderHistory.find().sort({ createdAt: -1 }).limit(100).lean();
  return NextResponse.json(history);
}

export async function POST(req: Request) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const { roomId, sevakId } = await req.json(); // If sevakId is empty, removes active leader
  const adminName = session?.user?.name || "Admin";

  const room = await Room.findById(roomId);
  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });

  const previousActive = await RoomLeaderHistory.findOne({ roomId, isActive: true });
  if (previousActive) {
    previousActive.isActive = false;
    previousActive.endDate = new Date();
    await previousActive.save();
  }

  if (!sevakId) {
    return NextResponse.json({ success: true, message: "Room Leader removed" });
  }

  // Verify Sevak is currently allocated to this room
  const isAllocated = await RoomAllocation.findOne({ roomId, sevakId });
  if (!isAllocated) {
    return NextResponse.json(
      { error: "Selected Sevak is not currently allocated to this room." },
      { status: 400 }
    );
  }

  const sevak = await Sevak.findById(sevakId);
  if (!sevak) {
    return NextResponse.json({ error: "Sevak not found" }, { status: 404 });
  }
  const record = await RoomLeaderHistory.create({
    roomId,
    roomNumber: room.roomNumber,
    sevakId,
    sevakName: `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim(),
    sevakYtkId: sevak.ytkId,
    previousLeaderName: previousActive ? `${previousActive.sevakName} (${previousActive.sevakYtkId})` : "",
    isActive: true,
    updatedBy: adminName,
  });

  return NextResponse.json(record);
}