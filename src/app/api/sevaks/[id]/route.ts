import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import { recordAuditLog } from "@/lib/auditLogger";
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

    const uRecord = updated as unknown as {
      _id: unknown;
      ytkId?: string;
      rollNumber?: number;
      talimBatch?: string;
      personal?: { firstName?: string; lastName?: string };
    };
    const uName = [uRecord.personal?.firstName, uRecord.personal?.lastName]
      .filter(Boolean)
      .join(" ");
    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "SEVAKS",
      targetId: String(uRecord._id),
      targetLabel: uRecord.ytkId
        ? `${uRecord.ytkId}${uName ? ` (${uName})` : ""}`
        : id,
      talimBatch: uRecord.talimBatch,
      description: `Updated Sevak record ${uRecord.ytkId || id}${uName ? ` - ${uName}` : ""}`,
      metadata: { updatedFields: Object.keys(body || {}) },
    });

    return NextResponse.json(updated);
  } catch (err: unknown) {
    console.error("PATCH /api/sevaks/[id] error:", err);
    const mongoErr = err as { code?: number; message?: string };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: "A Sevak with this Roll Number already exists in this Talim Batch." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: mongoErr?.message || "Failed to update Sevak record." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required to delete Sevaks" }, { status: 403 });
  }

  await connectDB();
  const { id } = await params;
  const deleted = await Sevak.findByIdAndDelete(id).lean<{
    _id: unknown;
    ytkId?: string;
    rollNumber?: number;
    talimBatch?: string;
    personal?: { firstName?: string; lastName?: string };
  } | null>();

  if (deleted) {
    const dName = [deleted.personal?.firstName, deleted.personal?.lastName]
      .filter(Boolean)
      .join(" ");
    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "SEVAKS",
      targetId: String(deleted._id),
      targetLabel: deleted.ytkId
        ? `${deleted.ytkId}${dName ? ` (${dName})` : ""}`
        : id,
      talimBatch: deleted.talimBatch,
      description: `Deleted Sevak ${deleted.ytkId || id}${dName ? ` - ${dName}` : ""} (Roll #${deleted.rollNumber ?? "-"})`,
      severity: "WARNING",
    });
  }
  return NextResponse.json({ success: true });
}