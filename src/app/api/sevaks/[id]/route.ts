import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Sevak from "@/models/Sevak";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { id } = await params;
  const sevak = await Sevak.findById(id).lean();
  if (!sevak) return NextResponse.json({ error: "Sevak not found" }, { status: 404 });
  return NextResponse.json(sevak);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const { id } = await params;
    const body = await req.json();

    // Prevent overwriting immutable identifiers unless intentionally passed
    delete body._id;
    delete body.ytkId;
    delete body.createdAt;
    delete body.updatedAt;

    if (body.addresses) {
      if (body.addresses.isPermanentSameAsCurrent) {
        body.addresses.permanent = { ...body.addresses.current };
      }
      if (body.addresses.isTalimSameAsCurrent) {
        body.addresses.talim = { ...body.addresses.current };
      }
    }

    const updated = await Sevak.findByIdAndUpdate(id, { $set: body }, { new: true });
    if (!updated) return NextResponse.json({ error: "Sevak not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err: any) {
    console.error("PATCH /api/sevaks/[id] error:", err);
    if (err?.code === 11000) {
      return NextResponse.json(
        { error: "A Sevak with this Roll Number already exists in this Talim Batch." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err?.message || "Failed to update Sevak record." },
      { status: 500 }
    );
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required to delete Sevaks" }, { status: 403 });
  }

  await connectDB();
  const { id } = await params;
  await Sevak.findByIdAndDelete(id);
  return NextResponse.json({ success: true });
}