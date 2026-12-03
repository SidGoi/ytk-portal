import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { hasModulePermission } from "@/lib/permissions";
import { recordAuditLog } from "@/lib/auditLogger";
import SevakGrowth, {
  GROWTH_CATEGORIES,
  GROWTH_LEVELS,
  type GrowthCategory,
  type GrowthLevel,
} from "@/models/SevakGrowth";

function normalizeTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(raw.map((t) => String(t || "").trim()).filter(Boolean))
    ).slice(0, 12);
  }
  if (typeof raw === "string") {
    return Array.from(
      new Set(
        raw
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      )
    ).slice(0, 12);
  }
  return [];
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [session] = await Promise.all([auth(), connectDB()]);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const actor = session.user as {
      role?: string;
      isPermanent?: boolean;
      permissions?: unknown;
    };
    if (!hasModulePermission(actor, "groth", "edit")) {
      return NextResponse.json({ error: "Permission denied" }, { status: 403 });
    }

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid entry ID" }, { status: 400 });
    }

    const body = (await req.json()) as {
      category?: unknown;
      title?: unknown;
      description?: unknown;
      level?: unknown;
      eventDate?: unknown;
      tags?: unknown;
    };

    const existing = await SevakGrowth.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Groth entry not found." }, { status: 404 });
    }

    if (body.category !== undefined) {
      const cat = String(body.category || "").trim() as GrowthCategory;
      if (!(GROWTH_CATEGORIES as readonly string[]).includes(cat)) {
        return NextResponse.json({ error: "Invalid category." }, { status: 400 });
      }
      existing.category = cat;
    }
    if (body.title !== undefined) {
      const t = String(body.title || "").trim();
      if (t.length < 2) {
        return NextResponse.json(
          { error: "Title must be at least 2 characters." },
          { status: 400 }
        );
      }
      existing.title = t;
    }
    if (body.description !== undefined) {
      const d = String(body.description || "").trim();
      if (d.length < 4) {
        return NextResponse.json(
          { error: "Description must be at least 4 characters." },
          { status: 400 }
        );
      }
      existing.description = d;
    }
    if (body.level !== undefined) {
      const lvl = String(body.level || "").trim();
      if ((GROWTH_LEVELS as readonly string[]).includes(lvl)) {
        existing.level = lvl as GrowthLevel;
      }
    }
    if (body.eventDate !== undefined) {
      const rawDate = String(body.eventDate || "").trim();
      if (rawDate) {
        const parsed = new Date(`${rawDate}T00:00:00.000Z`);
        if (!Number.isNaN(parsed.getTime())) existing.eventDate = parsed;
      }
    }
    if (body.tags !== undefined) {
      existing.tags = normalizeTags(body.tags);
    }

    await existing.save();

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "GROTH",
      targetId: String(existing._id),
      targetLabel: `${existing.category}: ${existing.title}`,
      talimBatch: existing.talimBatch,
      description: `Updated Groth [${existing.category}] entry "${existing.title}"`,
    });

    return NextResponse.json(existing);
  } catch (err) {
    console.error("PATCH /api/groth/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update Groth entry." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [session] = await Promise.all([auth(), connectDB()]);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const actor = session.user as {
      role?: string;
      isPermanent?: boolean;
      permissions?: unknown;
    };
    if (!hasModulePermission(actor, "groth", "delete")) {
      return NextResponse.json(
        { error: "Delete permission required." },
        { status: 403 }
      );
    }

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid entry ID" }, { status: 400 });
    }

    const deleted = await SevakGrowth.findByIdAndDelete(id).lean<{
      _id: unknown;
      category?: string;
      title?: string;
      talimBatch?: string;
    } | null>();
    if (!deleted) {
      return NextResponse.json({ error: "Groth entry not found." }, { status: 404 });
    }

    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "GROTH",
      targetId: String(deleted._id),
      targetLabel: `${deleted.category || "Groth"}: ${deleted.title || id}`,
      talimBatch: deleted.talimBatch,
      description: `Deleted Groth [${deleted.category || ""}] entry "${deleted.title || id}"`,
      severity: "WARNING",
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/groth/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete Groth entry." },
      { status: 500 }
    );
  }
}
