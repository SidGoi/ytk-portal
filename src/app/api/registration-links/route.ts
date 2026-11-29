import crypto from "crypto";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import RegistrationInvite from "@/models/RegistrationInvite";
import BatchStore from "@/models/BatchStore";
import { ensureBatchesSyncedToMasters } from "@/lib/batchSync";

function serializeInvite(doc: Record<string, unknown>) {
  return {
    _id: String(doc._id),
    token: String(doc.token || ""),
    talimBatch: String(doc.talimBatch || ""),
    label: String(doc.label || "Self Registration Form"),
    isActive: Boolean(doc.isActive),
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt as Date).toISOString() : null,
    maxUses: typeof doc.maxUses === "number" ? doc.maxUses : null,
    usedCount: Number(doc.usedCount || 0),
    createdBy: String(doc.createdBy || ""),
    lastUsedAt: doc.lastUsedAt ? new Date(doc.lastUsedAt as Date).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt as Date).toISOString() : null,
    path: `/register/${String(doc.token || "")}`,
  };
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  const batch = (searchParams.get("batch") || "").trim().toUpperCase();
  const filter = batch ? { talimBatch: batch } : {};

  const invites = await RegistrationInvite.find(filter)
    .sort({ createdAt: -1 })
    .lean<Array<Record<string, unknown>>>();

  return NextResponse.json({
    invites: invites.map(serializeInvite),
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  await ensureBatchesSyncedToMasters();

  const body = (await req.json()) as {
    talimBatch?: string;
    label?: string;
    expiresInDays?: number | null;
    maxUses?: number | null;
  };

  let talimBatch = String(body.talimBatch || "").trim().toUpperCase();
  if (!talimBatch) {
    const store = await BatchStore.findOne({ key: "YTK_BATCHES" })
      .select("items")
      .lean<{ items?: Array<{ code: string }> } | null>();
    talimBatch = store?.items?.[0]?.code || "";
  }
  if (!talimBatch) {
    return NextResponse.json(
      { error: "Talim Batch is required to generate a registration link." },
      { status: 400 }
    );
  }

  const expiresInDays = Number(body.expiresInDays);
  const expiresAt =
    !Number.isNaN(expiresInDays) && expiresInDays > 0
      ? new Date(Date.now() + expiresInDays * 86400000)
      : null;

  const rawMaxUses = Number(body.maxUses);
  const maxUses =
    !Number.isNaN(rawMaxUses) && rawMaxUses >= 1 ? Math.floor(rawMaxUses) : null;

  const token = crypto.randomBytes(20).toString("hex");
  const created = await RegistrationInvite.create({
    token,
    talimBatch,
    label: String(body.label || `Batch ${talimBatch} Self Registration`).trim(),
    isActive: true,
    expiresAt,
    maxUses,
    createdBy: String(session.user?.name || session.user?.email || "Admin"),
  });

  return NextResponse.json(
    { invite: serializeInvite(created.toObject() as Record<string, unknown>) },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const role = (session.user as { role?: string } | undefined)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only administrators can update registration links." },
      { status: 403 }
    );
  }

  await connectDB();
  const body = (await req.json()) as {
    id?: string;
    isActive?: boolean;
    label?: string;
    regenerate?: boolean;
  };
  if (!body.id) {
    return NextResponse.json({ error: "Invite ID is required." }, { status: 400 });
  }

  const updateFields: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") updateFields.isActive = body.isActive;
  if (typeof body.label === "string" && body.label.trim()) {
    updateFields.label = body.label.trim();
  }
  if (body.regenerate) {
    updateFields.token = crypto.randomBytes(20).toString("hex");
  }

  const updated = await RegistrationInvite.findByIdAndUpdate(
    body.id,
    { $set: updateFields },
    { new: true }
  ).lean<Record<string, unknown> | null>();

  if (!updated) {
    return NextResponse.json({ error: "Registration link not found." }, { status: 404 });
  }

  return NextResponse.json({ invite: serializeInvite(updated) });
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const role = (session.user as { role?: string } | undefined)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only administrators can delete registration links." },
      { status: 403 }
    );
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ error: "Invite ID is required." }, { status: 400 });
  }

  await RegistrationInvite.findByIdAndDelete(id);
  return NextResponse.json({ success: true });
}
