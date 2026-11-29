import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Sevak from "@/models/Sevak";

// Recursively remove empty strings "" so optional ObjectId refs don't throw CastError
function stripEmptyStrings(obj: any): any {
  if (Array.isArray(obj)) {
    return obj.map(stripEmptyStrings);
  }
  if (obj && typeof obj === "object") {
    const cleaned: Record<string, any> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (val === "") continue;
      cleaned[key] = stripEmptyStrings(val);
    }
    return cleaned;
  }
  return obj;
}

export async function GET(req: Request) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Number(searchParams.get("limit") || 20));
  const search = (searchParams.get("search") || "").trim();
  const status = (searchParams.get("status") || "").trim();
  const batch = (searchParams.get("batch") || "").trim();

  const query: Record<string, any> = {};
  if (batch) query.talimBatch = batch;
  if (status) query.status = status;
  if (search) {
    query.$or = [
      { ytkId: { $regex: search, $options: "i" } },
      { "personal.firstName": { $regex: search, $options: "i" } },
      { "personal.lastName": { $regex: search, $options: "i" } },
      { "contact.primary.mobileNo": { $regex: search, $options: "i" } },
    ];
  }

  const [sevaks, total] = await Promise.all([
    Sevak.find(query)
      .sort(batch ? { rollNumber: 1, createdAt: -1 } : { createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Sevak.countDocuments(query),
  ]);

  return NextResponse.json({
    sevaks,
    total,
    page,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const rawBody = await req.json();
    const body = stripEmptyStrings(rawBody);

    const batchCode = String(body.talimBatch || "").trim().toUpperCase();
    if (!batchCode) {
      return NextResponse.json({ error: "Talim Batch is required." }, { status: 400 });
    }

    // Generate sequential YTK ID for this batch: e.g., YTK2026F001
    const prefix = `YTK${batchCode}`;
    const lastSevak = await Sevak.findOne({ ytkId: { $regex: `^${prefix}` } })
      .sort({ ytkId: -1 })
      .select("ytkId")
      .lean();

    let nextSeq = 1;
    if ((lastSevak as any)?.ytkId) {
      const numPart = String((lastSevak as any).ytkId).replace(prefix, "");
      const parsed = parseInt(numPart, 10);
      if (!isNaN(parsed)) nextSeq = parsed + 1;
    }
    const ytkId = `${prefix}${String(nextSeq).padStart(3, "0")}`;

    const created = await Sevak.create({
      ...body,
      talimBatch: batchCode,
      ytkId,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/sevaks error:", err);
    if (err?.code === 11000) {
      return NextResponse.json(
        { error: "A Sevak with this Roll Number or YTK ID already exists in this Talim Batch." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err?.message || "Failed to save Sevak registration." },
      { status: 500 }
    );
  }
}