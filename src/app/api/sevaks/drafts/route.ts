import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import RegistrationDraft from "@/models/RegistrationDraft";

function buildDraftLabel(
  formData: Record<string, unknown>,
  talimBatch: string
): string {
  const personal = (formData.personal || {}) as Record<string, unknown>;
  const name = [personal.firstName, personal.middleName, personal.lastName]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(" ");
  const roll = String(formData.rollNumber || "").trim();

  if (roll && name) return `#${roll} · ${name}`;
  if (name) return name;
  if (roll) return `Roll #${roll}${talimBatch ? ` (${talimBatch})` : ""}`;
  return talimBatch ? `Draft (${talimBatch})` : "Untitled Draft";
}

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const { searchParams } = new URL(req.url);
    const batch = (searchParams.get("batch") || "").trim().toUpperCase();
    const filter = batch ? { talimBatch: batch } : {};

    const drafts = await RegistrationDraft.find(filter)
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    return NextResponse.json(
      { drafts },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("GET /api/sevaks/drafts error:", err);
    return NextResponse.json(
      { error: "Failed to load registration drafts." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const body = (await req.json()) as {
      draftId?: string | null;
      talimBatch?: string;
      step?: number;
      formData?: Record<string, unknown>;
    };

    const formData =
      body.formData && typeof body.formData === "object" ? body.formData : {};
    const talimBatch = String(body.talimBatch || formData.talimBatch || "")
      .trim()
      .toUpperCase();
    const step = Math.min(5, Math.max(0, Number(body.step || 0)));
    const label = buildDraftLabel(formData, talimBatch);

    const sessionUser = session.user as {
      id?: string;
      name?: string | null;
      email?: string | null;
    };

    if (body.draftId && mongoose.Types.ObjectId.isValid(body.draftId)) {
      const updated = await RegistrationDraft.findByIdAndUpdate(
        body.draftId,
        {
          $set: {
            talimBatch,
            step,
            label,
            formData,
            createdByName: sessionUser.name || "User",
            createdByEmail: (sessionUser.email || "").toLowerCase(),
          },
        },
        { new: true }
      ).lean();

      if (updated) {
        return NextResponse.json({ draft: updated });
      }
    }

    const created = await RegistrationDraft.create({
      talimBatch,
      step,
      label,
      formData,
      createdById: String(sessionUser.id || ""),
      createdByName: sessionUser.name || "User",
      createdByEmail: (sessionUser.email || "").toLowerCase(),
    });

    return NextResponse.json({ draft: created.toObject() }, { status: 201 });
  } catch (err: unknown) {
    console.error("POST /api/sevaks/drafts error:", err);
    return NextResponse.json(
      { error: "Failed to save registration draft." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get("id") || "").trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid draft ID." }, { status: 400 });
    }

    await RegistrationDraft.findByIdAndDelete(id);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("DELETE /api/sevaks/drafts error:", err);
    return NextResponse.json(
      { error: "Failed to delete registration draft." },
      { status: 500 }
    );
  }
}
