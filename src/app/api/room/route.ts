import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Room from "@/models/Room";
import { RoomAllocation, RoomLeaderHistory } from "@/models/RoomAllocation";

export async function GET() {
  await connectDB();
  const [rooms, allocations, activeLeaders] = await Promise.all([
    Room.find({ isActive: true }).sort({ floor: 1, roomNumber: 1 }).lean(),
    RoomAllocation.find().populate("sevakId", "ytkId rollNo personal").lean(),
    RoomLeaderHistory.find({ isActive: true }).lean(),
  ]);

  const enriched = rooms.map((r: any) => {
    const occupants = allocations.filter((a: any) => a.roomId.toString() === r._id.toString());
    const leader = activeLeaders.find((l: any) => l.roomId.toString() === r._id.toString());
    const usedBeds = occupants.filter((o: any) => o.sleepingType === "Bed").length;
    const usedBedding = occupants.filter((o: any) => o.sleepingType === "Bedding").length;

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
}

export async function POST(req: Request) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const body = await req.json();

  // Bulk Upload Mode
  if (Array.isArray(body.bulkRooms)) {
    const validDocs: any[] = [];
    const errors: string[] = [];

    for (let i = 0; i < body.bulkRooms.length; i++) {
      const row = body.bulkRooms[i];
      const roomNumber = String(row.roomNumber || row.number || "").trim();
      const floor = String(row.floor || "").trim();
      const bedCount = Number(row.bedCount ?? 0);
      const beddingCount = Number(row.beddingCount ?? 0);
      const roomOccupancy = Number(row.roomOccupancy ?? row.capacity ?? bedCount + beddingCount);

      if (!roomNumber || !floor) {
        errors.push(`Row ${i + 1}: Missing Room Number or Floor.`);
        continue;
      }
      if (bedCount + beddingCount <= 0) {
        errors.push(`Row ${i + 1} (Room ${roomNumber}): Bed Count + Bedding Count must be > 0.`);
        continue;
      }

      const exists = await Room.findOne({ roomNumber });
      if (exists) {
        errors.push(`Row ${i + 1}: Duplicate Room Number "${roomNumber}" skipped.`);
        continue;
      }

      validDocs.push({
        roomConfiguration: row.roomConfiguration || "",
        floor,
        side: row.side || row.building || "",
        leftWing: row.leftWing || "",
        rightWing: row.rightWing || "",
        roomNumber,
        roomOccupancy,
        bedCount,
        beddingCount,
        totalSleepingCapacity: bedCount + beddingCount,
      });
    }

    if (validDocs.length > 0) await Room.insertMany(validDocs);
    return NextResponse.json({ insertedCount: validDocs.length, errors });
  }

  // Single Manual Room Creation
  const bedCount = Number(body.bedCount || 0);
  const beddingCount = Number(body.beddingCount || 0);
  const created = await Room.create({
    ...body,
    bedCount,
    beddingCount,
    roomOccupancy: Number(body.roomOccupancy || bedCount + beddingCount),
    totalSleepingCapacity: bedCount + beddingCount,
  });

  return NextResponse.json(created, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (role !== "SUPER_ADMIN") return NextResponse.json({ error: "Super Admin only" }, { status: 403 });

  await connectDB();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  await Room.findByIdAndUpdate(id, { isActive: false });
  return NextResponse.json({ success: true });
}