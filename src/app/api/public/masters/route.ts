import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import MasterItem, { type IMasterValue } from "@/models/MasterItem";
import { categoryFilter } from "@/lib/masterRegistry";
import { ensureMasterCollectionConsolidated } from "@/lib/batchSync";
import { validateMasterValueName } from "@/lib/masterValidation";
import {
  REGISTRATION_MASTER_CATEGORIES,
  validateInviteToken,
} from "@/lib/registrationInvite";
import { recordAuditLog } from "@/lib/auditLogger";

const ALLOWED_PUBLIC_CATEGORIES = new Set<string>(
  REGISTRATION_MASTER_CATEGORIES
);

/**
 * Token-verified Master Data quick-add endpoint used by generated public
 * registration links so external applicants can add Master values seamlessly.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      token?: string;
      category?: string;
      name?: string;
      parentId?: string | null;
      code?: string;
    };

    const token = String(body.token || "").trim();
    const check = await validateInviteToken(token);
    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const cat = String(body.category || "").trim().toUpperCase();
    if (!cat || !ALLOWED_PUBLIC_CATEGORIES.has(cat)) {
      return NextResponse.json(
        { error: "This Master Data category is not editable from public links." },
        { status: 403 }
      );
    }

    const nameCheck = validateMasterValueName(String(body.name || ""), cat);
    if (!nameCheck.valid) {
      return NextResponse.json(
        { error: nameCheck.error || "Invalid Master Data value." },
        { status: 400 }
      );
    }

    await connectDB();
    await ensureMasterCollectionConsolidated();

    const name = nameCheck.cleaned;
    const normalizedName = name.toLowerCase();
    const parentObjectId =
      body.parentId && mongoose.isValidObjectId(String(body.parentId))
        ? new mongoose.Types.ObjectId(String(body.parentId))
        : null;
    const parentIdStr = parentObjectId ? String(parentObjectId) : null;

    let catDoc = await MasterItem.findOne(categoryFilter(cat));
    if (!catDoc) {
      catDoc = new MasterItem({
        categoryKey: cat,
        category: cat,
        items: [],
      });
    }

    const actor = `public:${token.slice(0, 8)}`;
    const existing = (catDoc.items || []).find(
      (it: IMasterValue) =>
        (it.parentId ? String(it.parentId) : null) === parentIdStr &&
        (it.normalizedName || it.name || "").trim().toLowerCase() === normalizedName
    );

    if (existing) {
      existing.isActive = true;
      existing.updatedBy = actor;
      await catDoc.save();
      revalidatePath("/");
      revalidatePath("/masters");
      return NextResponse.json(existing, { status: 200 });
    }

    const newItemId = new mongoose.Types.ObjectId();
    catDoc.items.push({
      _id: newItemId,
      name,
      normalizedName,
      code: String(body.code || "").trim().toUpperCase(),
      parentId: parentObjectId,
      metadata: {},
      isActive: true,
      sortOrder: 0,
      createdBy: actor,
      updatedBy: actor,
    });
    await catDoc.save();

    revalidatePath("/");
    revalidatePath("/masters");

    const createdItem = catDoc.items.find(
      (it: IMasterValue) => String(it._id) === String(newItemId)
    );

    await recordAuditLog({
      req,
      actorId: actor,
      actorName: check.invite.label || "Public Registration Link",
      actorRole: "PUBLIC",
      action: "CREATE",
      module: "MASTERS",
      targetId: String(newItemId),
      targetLabel: `${cat}: ${name}`,
      talimBatch: check.invite.talimBatch,
      description: `Added Master entry "${name}" in ${cat} via public registration link`,
      metadata: { categoryKey: cat, viaLinkTokenPrefix: token.slice(0, 8) },
    });

    return NextResponse.json(createdItem, { status: 201 });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to save Master Data item.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
