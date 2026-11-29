import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Sevak from "@/models/Sevak";
import MasterItem from "@/models/MasterItem";
import { RoomAllocation } from "@/models/RoomAllocation";

interface SessionUser {
  role?: string;
}

interface AllocationSummary {
  sevakId: { toString(): string };
  roomId?: { toString(): string };
  roomNumber: string;
  sleepingType: string;
}

// Recursively remove empty strings "" so optional ObjectId refs don't throw CastError
function stripEmptyStrings(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(stripEmptyStrings);
  }
  if (obj && typeof obj === "object") {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (val === "") continue;
      cleaned[key] = stripEmptyStrings(val);
    }
    return cleaned;
  }
  return obj;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req: Request) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Number(searchParams.get("limit") || 20));
    const search = (searchParams.get("search") || "").trim();
    const status = (searchParams.get("status") || "").trim();
    const batch = (searchParams.get("batch") || "").trim();
    const kshetra = (searchParams.get("kshetra") || "").trim();
    const city = (searchParams.get("city") || "").trim();
    const room = (searchParams.get("room") || "").trim();
    const sort = (searchParams.get("sort") || "newest").trim();

    const andConditions: Record<string, unknown>[] = [];
    if (batch) andConditions.push({ talimBatch: batch });
    if (status) andConditions.push({ status });

    if (search) {
      const escaped = escapeRegex(search);
      const searchOr: Record<string, unknown>[] = [
        { ytkId: { $regex: escaped, $options: "i" } },
        { "personal.firstName": { $regex: escaped, $options: "i" } },
        { "personal.middleName": { $regex: escaped, $options: "i" } },
        { "personal.lastName": { $regex: escaped, $options: "i" } },
        { "contact.primary.mobileNo": { $regex: escaped, $options: "i" } },
        { "addresses.current.cityVillage": { $regex: escaped, $options: "i" } },
      ];
      const numericSearch = Number(search);
      if (!Number.isNaN(numericSearch) && Number.isInteger(numericSearch)) {
        searchOr.push({ rollNumber: numericSearch });
      }
      andConditions.push({ $or: searchOr });
    }

    if (kshetra) {
      const kshetraOr: Record<string, unknown>[] = [
        { "addresses.talimKshetra": kshetra },
        { "addresses.talimKshetra._id": kshetra },
        { "addresses.talimKshetra.name": kshetra },
      ];
      if (mongoose.Types.ObjectId.isValid(kshetra)) {
        kshetraOr.push({
          "addresses.talimKshetra": new mongoose.Types.ObjectId(kshetra),
        });
        const master = await MasterItem.findById(kshetra).select("name").lean<{ name?: string } | null>();
        if (master?.name) {
          kshetraOr.push({ "addresses.talimKshetra": master.name });
          kshetraOr.push({ "addresses.talimKshetra.name": master.name });
        }
      }
      andConditions.push({ $or: kshetraOr });
    }

    if (city) {
      const cityRegex = { $regex: `^${escapeRegex(city)}$`, $options: "i" };
      andConditions.push({
        $or: [
          { "addresses.current.cityVillage": cityRegex },
          { "addresses.current.cityVillage.name": cityRegex },
        ],
      });
    }

    if (room) {
      if (room === "UNALLOCATED") {
        const allocatedIds = await RoomAllocation.distinct("sevakId");
        andConditions.push({ _id: { $nin: allocatedIds } });
      } else {
        const roomFilter = mongoose.Types.ObjectId.isValid(room)
          ? { $or: [{ roomId: room }, { roomNumber: room }] }
          : { roomNumber: room };
        const roomSevakIds = await RoomAllocation.find(roomFilter).distinct("sevakId");
        andConditions.push({ _id: { $in: roomSevakIds } });
      }
    }

    const query: Record<string, unknown> =
      andConditions.length > 0 ? { $and: andConditions } : {};

    let sortObj: Record<string, 1 | -1> = { createdAt: -1 };
    if (sort === "rollAsc") sortObj = { rollNumber: 1, ytkId: 1 };
    else if (sort === "rollDesc") sortObj = { rollNumber: -1, ytkId: -1 };
    else if (sort === "nameAsc") sortObj = { "personal.firstName": 1, "personal.lastName": 1 };

    const cityBaseQuery = batch ? { talimBatch: batch } : {};
    const [sevaks, total, rawCities] = await Promise.all([
      Sevak.find(query)
        .sort(sortObj)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean<{ _id: { toString(): string } }[]>(),
      Sevak.countDocuments(query),
      Sevak.distinct("addresses.current.cityVillage", cityBaseQuery),
    ]);

    const sevakIds = sevaks.map((s) => s._id.toString());
    const allocations =
      sevakIds.length > 0
        ? await RoomAllocation.find({ sevakId: { $in: sevakIds } })
            .select("sevakId roomId roomNumber sleepingType")
            .lean<AllocationSummary[]>()
        : [];

    const allocMap = new Map(
      allocations.map((a) => [
        a.sevakId.toString(),
        {
          roomId: a.roomId?.toString() || "",
          roomNumber: a.roomNumber,
          sleepingType: a.sleepingType,
        },
      ])
    );

    const enrichedSevaks = sevaks.map((s) => ({
      ...s,
      roomAllocation: allocMap.get(s._id.toString()) || null,
    }));

    const cities = (rawCities as unknown[])
      .map((c) => (typeof c === "string" ? c.trim() : ""))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));

    return NextResponse.json({
      sevaks: enrichedSevaks,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      cities: Array.from(new Set(cities)),
    });
  } catch (err: unknown) {
    console.error("GET /api/sevaks error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Sevaks." },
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
    void role;

    await connectDB();
    const rawBody = await req.json();
    const body = stripEmptyStrings(rawBody) as Record<string, unknown>;

    const batchCode = String(body.talimBatch || "").trim().toUpperCase();
    if (!batchCode) {
      return NextResponse.json({ error: "Talim Batch is required." }, { status: 400 });
    }

    // Generate sequential YTK ID for this batch: e.g., YTK2026F001
    const prefix = `YTK${batchCode}`;
    const lastSevak = await Sevak.findOne({ ytkId: { $regex: `^${prefix}` } })
      .sort({ ytkId: -1 })
      .select("ytkId")
      .lean<{ ytkId?: string } | null>();

    let nextSeq = 1;
    if (lastSevak?.ytkId) {
      const numPart = String(lastSevak.ytkId).replace(prefix, "");
      const parsed = parseInt(numPart, 10);
      if (!Number.isNaN(parsed)) nextSeq = parsed + 1;
    }
    const ytkId = `${prefix}${String(nextSeq).padStart(3, "0")}`;

    const created = await Sevak.create({
      ...body,
      talimBatch: batchCode,
      ytkId,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    console.error("POST /api/sevaks error:", err);
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: number }).code === 11000
    ) {
      return NextResponse.json(
        { error: "A Sevak with this Roll Number or YTK ID already exists in this Talim Batch." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save Sevak registration." },
      { status: 500 }
    );
  }
}
