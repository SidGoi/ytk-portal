import { NextResponse } from "next/server";
import Sevak from "@/models/Sevak";
import RegistrationInvite from "@/models/RegistrationInvite";
import { recordAuditLog } from "@/lib/auditLogger";
import {
  loadRegistrationMasters,
  validateInviteToken,
} from "@/lib/registrationInvite";

function stripEmptyStrings(val: unknown): unknown {
  if (val === "") return undefined;
  if (Array.isArray(val)) return val.map(stripEmptyStrings);
  if (val && typeof val === "object" && val.constructor === Object) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      const cleaned = stripEmptyStrings(v);
      if (cleaned !== undefined) out[k] = cleaned;
    }
    return out;
  }
  return val;
}

async function getNextRollNumber(batchCode: string): Promise<number> {
  const lastRollDoc = await Sevak.findOne({ talimBatch: batchCode })
    .sort({ rollNumber: -1 })
    .select("rollNumber")
    .lean<{ rollNumber?: number } | null>();
  return Number(lastRollDoc?.rollNumber || 0) + 1;
}

async function getNextYtkId(batchCode: string): Promise<string> {
  const prefix = `YTK${batchCode}`;
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const existing = await Sevak.find({ ytkId: { $regex: `^${escapedPrefix}` } })
    .select("ytkId")
    .lean<Array<{ ytkId?: string }>>();

  let maxSeq = 0;
  for (const row of existing) {
    const numPart = String(row.ytkId || "").replace(prefix, "");
    const parsed = parseInt(numPart, 10);
    if (!Number.isNaN(parsed) && parsed > maxSeq) maxSeq = parsed;
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const check = await validateInviteToken(token);
  if (!check.valid) {
    return NextResponse.json({ valid: false, error: check.error }, { status: check.status });
  }

  const [masters, nextRollNumber] = await Promise.all([
    loadRegistrationMasters(),
    getNextRollNumber(check.invite.talimBatch),
  ]);

  return NextResponse.json({
    valid: true,
    talimBatch: check.invite.talimBatch,
    label: check.invite.label || `Batch ${check.invite.talimBatch} Registration`,
    nextRollNumber,
    masters,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const check = await validateInviteToken(token);
    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const rawBody = await req.json();
    const body = stripEmptyStrings(rawBody) as Record<string, unknown>;

    delete body._id;
    delete body.ytkId;
    delete body.createdAt;
    delete body.updatedAt;

    const batchCode = check.invite.talimBatch;

    // Atomically reserve a use slot if maxUses is configured
    const consumeFilter: Record<string, unknown> = {
      _id: check.invite._id,
      isActive: true,
      $or: [
        { maxUses: null },
        { maxUses: { $exists: false } },
        { $expr: { $lt: ["$usedCount", "$maxUses"] } },
      ],
    };

    const reservedInvite = await RegistrationInvite.findOneAndUpdate(
      consumeFilter,
      { $inc: { usedCount: 1 }, $set: { lastUsedAt: new Date() } },
      { new: true }
    ).lean();

    if (!reservedInvite) {
      return NextResponse.json(
        { error: "This registration link is no longer active or reached its limit." },
        { status: 410 }
      );
    }

    let createdDoc: Record<string, unknown> | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const [nextRoll, ytkId] = await Promise.all([
        getNextRollNumber(batchCode),
        getNextYtkId(batchCode),
      ]);

      const allowedStatus: "Not Arrived" | "Arrived" | "Not Complete" =
        body.status === "Arrived" || body.status === "Not Complete"
          ? body.status
          : "Not Arrived";

      try {
        const created = await Sevak.create({
          ...body,
          talimBatch: batchCode,
          rollNumber: nextRoll,
          ytkId,
          status: allowedStatus,
        });
        createdDoc = created.toObject() as unknown as Record<string, unknown>;
        break;
      } catch (err: unknown) {
        const mongoErr = err as { code?: number };
        if (mongoErr?.code === 11000 && attempt < 3) {
          continue;
        }
        // Roll back invite usage counter if Sevak creation failed
        await RegistrationInvite.updateOne(
          { _id: check.invite._id },
          { $inc: { usedCount: -1 } }
        );
        throw err;
      }
    }

    if (!createdDoc) {
      return NextResponse.json(
        { error: "Could not allocate a unique Roll Number. Please retry." },
        { status: 500 }
      );
    }

    const personal = (createdDoc.personal || {}) as {
      firstName?: string;
      middleName?: string;
      lastName?: string;
    };
    const fullName = [personal.firstName, personal.middleName, personal.lastName]
      .filter(Boolean)
      .join(" ");

    await recordAuditLog({
      req,
      actorId: `public:${String(createdDoc._id)}`,
      actorName: fullName || String(createdDoc.ytkId || "Self-Registrant"),
      actorRole: "PUBLIC",
      action: "CREATE",
      module: "SEVAKS",
      targetId: String(createdDoc._id),
      targetLabel: `${String(createdDoc.ytkId || "")} (Roll #${Number(createdDoc.rollNumber || 0)})`,
      talimBatch: batchCode,
      description: `Public self-registration submitted for ${fullName || createdDoc.ytkId} (Batch ${batchCode})`,
      metadata: {
        ytkId: String(createdDoc.ytkId || ""),
        rollNumber: Number(createdDoc.rollNumber || 0),
        viaLinkTokenPrefix: token.slice(0, 8),
      },
    });

    return NextResponse.json(
      {
        success: true,
        _id: String(createdDoc._id),
        ytkId: String(createdDoc.ytkId || ""),
        rollNumber: Number(createdDoc.rollNumber || 0),
        talimBatch: batchCode,
        fullName,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("POST /api/public/register/[token] error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to submit self registration.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
