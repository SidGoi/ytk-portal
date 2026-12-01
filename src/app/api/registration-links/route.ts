import crypto from "crypto";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import RegistrationInvite from "@/models/RegistrationInvite";
import BatchStore from "@/models/BatchStore";
import { ensureBatchesSyncedToMasters } from "@/lib/batchSync";
import { syncExpiredInvites } from "@/lib/registrationInvite";
import {
  computeFieldChanges,
  formatFieldChangesSummary,
  recordAuditLog,
} from "@/lib/auditLogger";

type LinkDurationUnit = "minutes" | "hours" | "days";

function computeExpiryDate(input: {
  durationValue?: number | null;
  durationUnit?: LinkDurationUnit;
  expiresInMinutes?: number | null;
  expiresInHours?: number | null;
  expiresInDays?: number | null;
}): Date | null {
  const val = Number(input.durationValue);
  if (!Number.isNaN(val) && val > 0) {
    const msPerUnit =
      input.durationUnit === "minutes"
        ? 60_000
        : input.durationUnit === "days"
        ? 86_400_000
        : 3_600_000;
    return new Date(Date.now() + val * msPerUnit);
  }
  const mins = Number(input.expiresInMinutes);
  if (!Number.isNaN(mins) && mins > 0) {
    return new Date(Date.now() + mins * 60_000);
  }
  const hours = Number(input.expiresInHours);
  if (!Number.isNaN(hours) && hours > 0) {
    return new Date(Date.now() + hours * 3_600_000);
  }
  const days = Number(input.expiresInDays);
  if (!Number.isNaN(days) && days > 0) {
    return new Date(Date.now() + days * 86_400_000);
  }
  return null;
}

function serializeInvite(doc: Record<string, unknown>) {
  const expiresAtIso = doc.expiresAt
    ? new Date(doc.expiresAt as Date).toISOString()
    : null;
  const isExpired =
    Boolean(expiresAtIso) && new Date(expiresAtIso!).getTime() <= Date.now();
  return {
    _id: String(doc._id),
    token: String(doc.token || ""),
    talimBatch: String(doc.talimBatch || ""),
    label: String(doc.label || "Self Registration Form"),
    isActive: Boolean(doc.isActive) && !isExpired,
    isExpired,
    expiresAt: expiresAtIso,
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

  await syncExpiredInvites();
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
    durationValue?: number | null;
    durationUnit?: LinkDurationUnit;
    expiresInMinutes?: number | null;
    expiresInHours?: number | null;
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

  const expiresAt = computeExpiryDate(body);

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

  await recordAuditLog({
    session,
    req,
    action: "CREATE",
    module: "REGISTRATION_LINKS",
    targetId: String(created._id),
    targetLabel: created.label,
    talimBatch,
    description: `Generated self-registration link "${created.label}" for Batch ${talimBatch}${expiresAt ? ` (expires ${expiresAt.toISOString()})` : " (no expiry)"}`,
    metadata: { maxUses, expiresAt: expiresAt ? expiresAt.toISOString() : null },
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
    durationValue?: number | null;
    durationUnit?: LinkDurationUnit;
  };
  if (!body.id) {
    return NextResponse.json({ error: "Invite ID is required." }, { status: 400 });
  }

  const existing = await RegistrationInvite.findById(body.id).lean<Record<string, unknown> | null>();
  if (!existing) {
    return NextResponse.json({ error: "Registration link not found." }, { status: 404 });
  }

  const updateFields: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") {
    updateFields.isActive = body.isActive;
    // If re-enabling a previously expired link without setting a new duration, clear stale expiry
    if (
      body.isActive &&
      existing.expiresAt &&
      new Date(existing.expiresAt as string | Date).getTime() <= Date.now() &&
      !(Number(body.durationValue) > 0)
    ) {
      updateFields.expiresAt = null;
    }
  }
  if (typeof body.label === "string" && body.label.trim()) {
    updateFields.label = body.label.trim();
  }
  if (body.regenerate) {
    updateFields.token = crypto.randomBytes(20).toString("hex");
  }
  if (body.durationValue !== undefined) {
    updateFields.expiresAt = computeExpiryDate({
      durationValue: body.durationValue,
      durationUnit: body.durationUnit,
    });
  }

  const updated = await RegistrationInvite.findByIdAndUpdate(
    body.id,
    { $set: updateFields },
    { new: true }
  ).lean<Record<string, unknown> | null>();

  if (!updated) {
    return NextResponse.json({ error: "Registration link not found." }, { status: 404 });
  }

  const changes = computeFieldChanges(existing, updateFields);
  const diffSummary = formatFieldChangesSummary(changes);

  await recordAuditLog({
    session,
    req,
    action: "UPDATE",
    module: "REGISTRATION_LINKS",
    targetId: body.id,
    targetLabel: String(updated.label || body.id),
    talimBatch: typeof updated.talimBatch === "string" ? updated.talimBatch : undefined,
    description: `Updated registration link "${String(updated.label || body.id)}"${
      diffSummary ? ` · ${diffSummary}` : ""
    }`,
    severity: body.regenerate ? "WARNING" : "INFO",
    metadata: { changes, updatedFields: Object.keys(updateFields) },
  });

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

  const deleted = await RegistrationInvite.findByIdAndDelete(id).lean<{
    _id: unknown;
    label?: string;
    talimBatch?: string;
  } | null>();
  if (deleted) {
    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "REGISTRATION_LINKS",
      targetId: String(deleted._id),
      targetLabel: deleted.label || id,
      talimBatch: deleted.talimBatch,
      description: `Deleted registration link "${deleted.label || id}"`,
      severity: "WARNING",
    });
  }
  return NextResponse.json({ success: true });
}
