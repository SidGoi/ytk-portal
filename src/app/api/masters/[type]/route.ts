import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import MasterItem from "@/models/MasterItem";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  await connectDB();
  const { type } = await params;
  const { searchParams } = new URL(req.url);
  const parentId = searchParams.get("parentId");

  const filter: Record<string, any> = {
    category: type.toUpperCase(),
    isActive: true,
  };
  if (parentId) filter.parentId = parentId;

  const items = await MasterItem.find(filter).sort({ name: 1 }).lean();
  return NextResponse.json(items);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const { type } = await params;
  const body = await req.json();
  const cat = type.toUpperCase();
  const name = String(body.name || "").trim();

  if (!name) {
    return NextResponse.json({ error: "Item name is required" }, { status: 400 });
  }

  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const existing = await MasterItem.findOne({
    category: cat,
    name: { $regex: `^${escapedName}$`, $options: "i" },
  });

  if (existing) {
    existing.isActive = true;
    if (body.metadata) existing.metadata = { ...existing.metadata, ...body.metadata };
    await existing.save();
    return NextResponse.json(existing, { status: 200 });
  }

  const created = await MasterItem.create({
    category: cat,
    name,
    parentId: body.parentId || null,
    metadata: body.metadata || {},
    isActive: true,
  });

  return NextResponse.json(created, { status: 201 });
}