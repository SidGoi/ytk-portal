import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Sevak from "@/models/Sevak";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await connectDB();
  const { id } = await params;
  const sevak = await Sevak.findById(id).lean();
  if (!sevak) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(sevak);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { id } = await params;
  const body = await req.json();

  const updated = await Sevak.findByIdAndUpdate(id, { $set: body }, { new: true });
  return NextResponse.json(updated);
}