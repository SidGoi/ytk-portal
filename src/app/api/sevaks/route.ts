import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Sevak from "@/models/Sevak";
import Counter from "@/models/Counter";
import MasterItem from "@/models/MasterItem";

export async function GET(req: Request) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = 10;
  const search = searchParams.get("search") || "";
  const status = searchParams.get("status") || "";

  const query: any = {};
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
      .populate("talimBatch", "name")
      .populate("addresses.current.cityVillage", "name")
      .populate("addresses.talimKshetra", "name")
      .sort({ rollNo: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Sevak.countDocuments(query),
  ]);

  return NextResponse.json({
    sevaks,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await req.json();

  const batchDoc = await MasterItem.findById(body.talimBatch);
  if (!batchDoc) {
    return NextResponse.json({ error: "Valid Talim Batch is required" }, { status: 400 });
  }

  // Extract 4-digit year from batch name (e.g., "2026-Second" -> "2026")
  const yearMatch = batchDoc.name.match(/\d{4}/);
  const year = yearMatch ? yearMatch[0] : new Date().getFullYear().toString();

  // Atomically increment sequential Roll Number for this batch
  const counter = await Counter.findByIdAndUpdate(
    `sevak_${batchDoc._id}`,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );

  const rollNo = counter.seq;
  const ytkId = `YTK${year}S${String(rollNo).padStart(3, "0")}`;

  // Sync Permanent / Talim addresses if checkboxes are checked
  const addresses = { ...body.addresses };
  if (addresses.isPermanentSameAsCurrent) addresses.permanent = { ...addresses.current };
  if (addresses.isTalimSameAsCurrent) addresses.talim = { ...addresses.current };

  const created = await Sevak.create({
    ...body,
    rollNo,
    ytkId,
    addresses,
  });

  return NextResponse.json(created, { status: 201 });
}