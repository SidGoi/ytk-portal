import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import MasterItem, { type IMasterValue } from "@/models/MasterItem";
import { categoryFilter, getMasterDefinition } from "@/lib/masterRegistry";
import {
  ensureBatchesSyncedToMasters,
  ensureMasterCollectionConsolidated,
  parseBatchInfo,
  syncMastersToBatchStore,
} from "@/lib/batchSync";
import { checkMasterReferences } from "@/lib/masterUsage";
import { recordAuditLog } from "@/lib/auditLogger";

const patchMasterSchema = z.object({
  name: z.string().trim().min(1, "Name cannot be empty").max(160).optional(),
  code: z.string().trim().max(40).optional(),
  parentId: z.string().trim().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  sortOrder: z.coerce.number().finite().optional(),
  isActive: z.boolean().optional(),
});

function isAdminRole(role?: string) {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

/**
 * Supports both:
 * - GET /api/masters/<CATEGORY_KEY> (active array for dropdowns)
 * - GET /api/masters/<ObjectId> (single item lookup inside category doc)
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    await ensureMasterCollectionConsolidated();

    const { id } = await params;

    if (mongoose.isValidObjectId(id)) {
      const catDoc = await MasterItem.findOne({ "items._id": id }).lean();
      const item = ((catDoc as { items?: IMasterValue[] } | null)?.items || []).find(
        (it) => String(it._id) === id
      );
      if (!item) {
        return NextResponse.json({ error: "Master item not found" }, { status: 404 });
      }
      return NextResponse.json(item);
    }

    const cat = id.trim().toUpperCase();
    if (cat === "TALIM_BATCH") {
      await ensureBatchesSyncedToMasters();
    }

    const { searchParams } = new URL(req.url);
    const parentId = searchParams.get("parentId");

    const catDoc = await MasterItem.findOne(categoryFilter(cat)).lean();
    const allItems = ((catDoc as { items?: IMasterValue[] } | null)?.items || []);

    const filtered = allItems
      .filter((it) => {
        if (it.isActive === false) return false;
        if (parentId === "null") return !it.parentId;
        if (parentId && mongoose.isValidObjectId(parentId)) {
          return String(it.parentId || "") === parentId;
        }
        return true;
      })
      .sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          (a.name || "").localeCompare(b.name || "")
      );

    return NextResponse.json(filtered);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to load master items";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Backward-compatible quick-add endpoint used by SmartDropdown:
 * POST /api/masters/<CATEGORY_KEY>
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    await ensureMasterCollectionConsolidated();

    const { id } = await params;
    const cat = id.trim().toUpperCase();
    const body = await req.json();
    const name = String(body.name || "").trim();

    if (!name) {
      return NextResponse.json({ error: "Item name is required" }, { status: 400 });
    }

    const parentObjectId =
      body.parentId && mongoose.isValidObjectId(String(body.parentId))
        ? new mongoose.Types.ObjectId(String(body.parentId))
        : null;
    const parentIdStr = parentObjectId ? String(parentObjectId) : null;
    const normalizedName = name.toLowerCase();

    let catDoc = await MasterItem.findOne(categoryFilter(cat));
    if (!catDoc) {
      catDoc = new MasterItem({
        categoryKey: cat,
        category: cat,
        items: [],
      });
    }

    const actor =
      (session.user?.email as string) || (session.user?.name as string) || "User";

    const existing = (catDoc.items || []).find(
      (it: IMasterValue) =>
        (it.parentId ? String(it.parentId) : null) === parentIdStr &&
        (it.normalizedName || it.name || "").trim().toLowerCase() === normalizedName
    );

    if (existing) {
      existing.isActive = true;
      existing.updatedBy = actor;
      if (body.metadata && typeof body.metadata === "object") {
        existing.metadata = { ...(existing.metadata || {}), ...body.metadata };
      }
      await catDoc.save();

      if (cat === "TALIM_BATCH") {
        await syncMastersToBatchStore();
      }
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
      metadata: body.metadata || {},
      isActive: true,
      sortOrder: 0,
      createdBy: actor,
      updatedBy: actor,
    });
    await catDoc.save();

    if (cat === "TALIM_BATCH") {
      await syncMastersToBatchStore();
    }
    revalidatePath("/");
    revalidatePath("/masters");

    const createdItem = catDoc.items.find(
      (it: IMasterValue) => String(it._id) === String(newItemId)
    );
    await recordAuditLog({
      session,
      req,
      action: "CREATE",
      module: "MASTERS",
      targetId: String(newItemId),
      targetLabel: `${cat}: ${name}`,
      description: `Quick-added Master entry "${name}" in ${cat}`,
      metadata: { categoryKey: cat },
    });
    return NextResponse.json(createdItem, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to save master item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as { role?: string } | undefined)?.role;
    if (!isAdminRole(role)) {
      return NextResponse.json({ error: "Admin authorization required" }, { status: 403 });
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid master item ID" }, { status: 400 });
    }

    const rawBody = await req.json();
    const parsed = patchMasterSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    await connectDB();
    await ensureMasterCollectionConsolidated();

    const catDoc = await MasterItem.findOne({ "items._id": id });
    if (!catDoc) {
      return NextResponse.json({ error: "Master item not found" }, { status: 404 });
    }

    const existing = catDoc.items.find((it: IMasterValue) => String(it._id) === id);
    if (!existing) {
      return NextResponse.json({ error: "Master item not found" }, { status: 404 });
    }

    const categoryKey = (catDoc.categoryKey || catDoc.category || "").toUpperCase();
    const def = getMasterDefinition(categoryKey);

    const nextName = parsed.data.name !== undefined ? parsed.data.name.trim() : existing.name;
    const nextNormalized = nextName.toLowerCase();

    let nextParentId: mongoose.Types.ObjectId | null = existing.parentId || null;
    if (parsed.data.parentId !== undefined) {
      if (parsed.data.parentId === null || parsed.data.parentId === "") {
        nextParentId = null;
      } else if (!mongoose.isValidObjectId(parsed.data.parentId)) {
        return NextResponse.json({ error: "Invalid parentId" }, { status: 400 });
      } else if (parsed.data.parentId === id) {
        return NextResponse.json(
          { error: "An item cannot be its own parent." },
          { status: 400 }
        );
      } else {
        nextParentId = new mongoose.Types.ObjectId(parsed.data.parentId);
      }
    }

    if (def?.parentRequired && !nextParentId) {
      return NextResponse.json(
        { error: `${def.parentLabel || "Parent"} is required for ${def.label}.` },
        { status: 400 }
      );
    }

    const nextParentStr = nextParentId ? String(nextParentId) : null;
    const conflict = catDoc.items.find(
      (it: IMasterValue) =>
        String(it._id) !== id &&
        (it.parentId ? String(it.parentId) : null) === nextParentStr &&
        (it.normalizedName || it.name || "").trim().toLowerCase() === nextNormalized
    );

    if (conflict) {
      return NextResponse.json(
        { error: `"${nextName}" already exists in ${def?.label || categoryKey}.` },
        { status: 409 }
      );
    }

    const actor =
      (session.user?.email as string) || (session.user?.name as string) || "Admin";

    existing.name = nextName;
    existing.normalizedName = nextNormalized;
    existing.parentId = nextParentId;
    if (parsed.data.code !== undefined) {
      existing.code = parsed.data.code.trim().toUpperCase();
    }
    if (parsed.data.sortOrder !== undefined) {
      existing.sortOrder = parsed.data.sortOrder;
    }
    if (parsed.data.isActive !== undefined) {
      existing.isActive = parsed.data.isActive;
    }
    if (parsed.data.metadata !== undefined) {
      existing.metadata = { ...(existing.metadata || {}), ...parsed.data.metadata };
    }
    existing.updatedBy = actor;

    if (categoryKey === "TALIM_BATCH") {
      const batchInfo = parseBatchInfo(
        existing.name,
        existing.code,
        existing.metadata as Record<string, unknown>
      );
      const nextMeta: Record<string, unknown> = { ...(existing.metadata || {}) };
      nextMeta.batchCode =
        typeof nextMeta.batchCode === "string" && nextMeta.batchCode.trim()
          ? nextMeta.batchCode.trim().toUpperCase()
          : batchInfo.batchCode;
      nextMeta.year = batchInfo.year;
      nextMeta.term = batchInfo.term;
      existing.metadata = nextMeta;
      existing.code = existing.code || String(nextMeta.batchCode);

      if (nextMeta.isCurrent === true) {
        for (const it of catDoc.items) {
          if (String(it._id) !== id && it.metadata && typeof it.metadata === "object") {
            it.metadata = { ...it.metadata, isCurrent: false };
          }
        }
      }
    }

    catDoc.markModified("items");
    await catDoc.save();

    if (categoryKey === "TALIM_BATCH") {
      await syncMastersToBatchStore();
    }

    revalidatePath("/");
    revalidatePath("/masters");
    revalidatePath("/sevaks/register");

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "MASTERS",
      targetId: id,
      targetLabel: `${categoryKey}: ${existing.name}`,
      talimBatch: categoryKey === "TALIM_BATCH" ? existing.code || undefined : undefined,
      description: `Updated Master entry "${existing.name}" in ${categoryKey}`,
    });

    return NextResponse.json(existing);
  } catch (error: unknown) {
    console.error("PATCH /api/masters/[id] error:", error);
    const message = error instanceof Error ? error.message : "Failed to update master item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as { role?: string } | undefined)?.role;
    if (!isAdminRole(role)) {
      return NextResponse.json({ error: "Admin authorization required" }, { status: 403 });
    }

    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const targetId = mongoose.isValidObjectId(id) ? id : searchParams.get("id") || "";

    if (!mongoose.isValidObjectId(targetId)) {
      return NextResponse.json({ error: "Invalid master item ID" }, { status: 400 });
    }

    await connectDB();
    await ensureMasterCollectionConsolidated();

    const catDoc = await MasterItem.findOne({ "items._id": targetId }).lean();
    if (!catDoc) {
      return NextResponse.json({ error: "Master item not found" }, { status: 404 });
    }

    const catTyped = catDoc as {
      _id: mongoose.Types.ObjectId;
      categoryKey?: string;
      category?: string;
      items?: IMasterValue[];
    };
    const item = (catTyped.items || []).find((it) => String(it._id) === targetId);
    if (!item) {
      return NextResponse.json({ error: "Master item not found" }, { status: 404 });
    }

    const catKey = (catTyped.categoryKey || catTyped.category || "").toUpperCase();
    const refs = await checkMasterReferences({
      _id: item._id,
      categoryKey: catKey,
      name: item.name,
      code: item.code,
      metadata: item.metadata as Record<string, unknown>,
    });

    if (refs.totalCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete "${item.name}" because it is referenced by ${refs.details.join(
            " and "
          )}. Set it to Inactive instead.`,
          references: refs,
        },
        { status: 409 }
      );
    }

    await MasterItem.updateOne(
      { _id: catTyped._id },
      { $pull: { items: { _id: new mongoose.Types.ObjectId(targetId) } } }
    );

    if (catKey === "TALIM_BATCH") {
      await syncMastersToBatchStore();
    }

    revalidatePath("/");
    revalidatePath("/masters");
    revalidatePath("/sevaks/register");

    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "MASTERS",
      targetId: targetId,
      targetLabel: `${catKey}: ${item.name}`,
      talimBatch: catKey === "TALIM_BATCH" ? item.code || undefined : undefined,
      description: `Deleted Master entry "${item.name}" from ${catKey}`,
      severity: "WARNING",
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("DELETE /api/masters/[id] error:", error);
    const message = error instanceof Error ? error.message : "Failed to delete master item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
