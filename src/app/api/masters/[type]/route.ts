import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import MasterItem from "@/models/MasterItem";

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  await connectDB();
  const { type } = await params;
  const { searchParams } = new URL(req.url);
  const parentId = searchParams.get("parentId");
  const search = searchParams.get("search") || "";

  const query: any = { category: type.toUpperCase(), isActive: true };
  if (parentId) query.parentId = parentId;
  if (search) query.name = { $regex: search, $options: "i" };

  const items = await MasterItem.find(query)
    .populate("parentId", "name")
    .sort({ name: 1 })
    .lean();

  return NextResponse.json(items);
}

export async function POST(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { type } = await params;
  const body = await req.json();

  try {
    const created = await MasterItem.create({
      category: type.toUpperCase(),
      name: body.name?.trim(),
      nameGujarati: body.nameGujarati?.trim() || "",
      parentId: body.parentId || null,
      metadata: body.metadata || {},
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    if (err.code === 11000) {
      return NextResponse.json({ error: "This item already exists in this master." }, { status: 409 });
    }
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await req.json();
  const updated = await MasterItem.findByIdAndUpdate(
    body.id,
    {
      name: body.name?.trim(),
      nameGujarati: body.nameGujarati?.trim() || "",
      parentId: body.parentId || null,
      metadata: body.metadata || {},
    },
    { new: true }
  );
  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  await MasterItem.findByIdAndUpdate(id, { isActive: false }); // Soft-delete preserves historical links
  return NextResponse.json({ success: true });
}