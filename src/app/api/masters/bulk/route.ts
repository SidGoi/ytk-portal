import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import MasterItem, { type IMasterValue } from "@/models/MasterItem";
import { categoryFilter, getMasterDefinition } from "@/lib/masterRegistry";
import {
  ensureMasterCollectionConsolidated,
  parseBatchInfo,
  syncMastersToBatchStore,
} from "@/lib/batchSync";

const bulkRowSchema = z.object({
  name: z.string().trim().min(1),
  code: z.string().trim().optional().default(""),
  parentId: z.string().trim().nullable().optional(),
  parentName: z.string().trim().optional(),
  sortOrder: z.coerce.number().finite().optional().default(0),
  isActive: z.boolean().optional().default(true),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

const bulkPayloadSchema = z.object({
  categoryKey: z.string().trim().min(1),
  defaultParentId: z.string().trim().nullable().optional(),
  items: z.array(bulkRowSchema).min(1, "Provide at least one row to import").max(1000),
});

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as { role?: string } | undefined)?.role;
    if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
      return NextResponse.json({ error: "Admin authorization required" }, { status: 403 });
    }

    const rawBody = await req.json();
    const parsed = bulkPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid bulk import payload" },
        { status: 400 }
      );
    }

    await connectDB();
    await ensureMasterCollectionConsolidated();

    const categoryKey = parsed.data.categoryKey.toUpperCase();
    const def = getMasterDefinition(categoryKey);
    const actor =
      (session.user?.email as string) || (session.user?.name as string) || "Admin";

    const parentByName = new Map<string, mongoose.Types.ObjectId>();
    const validParentIds = new Set<string>();
    if (def?.parentCategory) {
      const parentDoc = await MasterItem.findOne(categoryFilter(def.parentCategory)).lean();
      const parentItems = ((parentDoc as { items?: IMasterValue[] } | null)?.items || []);
      for (const p of parentItems) {
        parentByName.set(String(p.name).trim().toLowerCase(), p._id);
        validParentIds.add(String(p._id));
      }
    }

    let catDoc = await MasterItem.findOne(categoryFilter(categoryKey));
    if (!catDoc) {
      catDoc = new MasterItem({
        categoryKey,
        category: categoryKey,
        items: [],
      });
    }

    const existingKeys = new Set<string>();
    for (const doc of catDoc.items || []) {
      const pKey = doc.parentId ? String(doc.parentId) : "null";
      const norm = (doc.normalizedName || doc.name || "").trim().toLowerCase();
      existingKeys.add(`${pKey}::${norm}`);
    }

    let inserted = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (let i = 0; i < parsed.data.items.length; i++) {
      const row = parsed.data.items[i];
      const rowNum = i + 1;
      const name = row.name.trim();
      const norm = name.toLowerCase();

      let resolvedParentId: mongoose.Types.ObjectId | null = null;
      if (row.parentId && mongoose.isValidObjectId(row.parentId)) {
        resolvedParentId = new mongoose.Types.ObjectId(row.parentId);
      } else if (row.parentName && def?.parentCategory) {
        const matched = parentByName.get(row.parentName.trim().toLowerCase());
        if (!matched) {
          errors.push(
            `Row ${rowNum} ("${name}"): ${def.parentLabel || "Parent"} "${row.parentName}" not found.`
          );
          skipped++;
          continue;
        }
        resolvedParentId = matched;
      } else if (
        parsed.data.defaultParentId &&
        mongoose.isValidObjectId(parsed.data.defaultParentId)
      ) {
        resolvedParentId = new mongoose.Types.ObjectId(parsed.data.defaultParentId);
      }

      if (def?.parentRequired && !resolvedParentId) {
        errors.push(
          `Row ${rowNum} ("${name}"): Missing required ${def.parentLabel || "Parent"}.`
        );
        skipped++;
        continue;
      }

      if (resolvedParentId && def?.parentCategory && !validParentIds.has(String(resolvedParentId))) {
        errors.push(
          `Row ${rowNum} ("${name}"): Invalid ${def.parentLabel || "Parent"} reference.`
        );
        skipped++;
        continue;
      }

      const scopeKey = `${resolvedParentId ? String(resolvedParentId) : "null"}::${norm}`;
      if (existingKeys.has(scopeKey)) {
        errors.push(`Row ${rowNum}: "${name}" already exists (skipped).`);
        skipped++;
        continue;
      }
      existingKeys.add(scopeKey);

      let code = (row.code || "").trim().toUpperCase();
      const metadata: Record<string, unknown> = { ...(row.metadata || {}) };

      if (categoryKey === "TALIM_BATCH") {
        const batchInfo = parseBatchInfo(name, code, metadata);
        code = code || batchInfo.batchCode;
        metadata.batchCode = code;
        metadata.year = batchInfo.year;
        metadata.term = batchInfo.term;
      }

      catDoc.items.push({
        _id: new mongoose.Types.ObjectId(),
        name,
        normalizedName: norm,
        code,
        parentId: resolvedParentId,
        metadata,
        sortOrder: row.sortOrder ?? 0,
        isActive: row.isActive ?? true,
        createdBy: actor,
        updatedBy: actor,
      });
      inserted++;
    }

    if (inserted > 0) {
      await catDoc.save();
    }

    if (categoryKey === "TALIM_BATCH" && inserted > 0) {
      await syncMastersToBatchStore();
    }

    revalidatePath("/");
    revalidatePath("/masters");
    revalidatePath("/sevaks/register");

    return NextResponse.json({
      inserted,
      skipped,
      errors,
    });
  } catch (error: unknown) {
    console.error("POST /api/masters/bulk error:", error);
    const message = error instanceof Error ? error.message : "Bulk import failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
