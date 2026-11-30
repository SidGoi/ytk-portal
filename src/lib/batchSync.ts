import mongoose from "mongoose";
import BatchStore from "@/models/BatchStore";
import MasterItem from "@/models/MasterItem";
import { categoryFilter } from "@/lib/masterRegistry";

const g = globalThis as typeof globalThis & {
  __ytkMasterConsolidationDone?: boolean;
  __ytkBatchesSyncedOnce?: boolean;
};

export interface ParsedBatchInfo {
  batchCode: string;
  year: number;
  term: "F" | "S";
}

/**
 * Normalizes a Talim Batch's name/code/metadata into a consistent BatchStore entry.
 */
export function parseBatchInfo(
  name: string,
  code?: string,
  metadata?: Record<string, unknown>
): ParsedBatchInfo {
  const metaCode =
    typeof metadata?.batchCode === "string" ? metadata.batchCode.trim().toUpperCase() : "";
  const rawCode = (metaCode || code || name || "").trim().toUpperCase();

  const codeMatch = rawCode.match(/^(\d{4})\s*[-_]?\s*([FS])$/);
  if (codeMatch) {
    const year = Number(codeMatch[1]);
    const term = codeMatch[2] as "F" | "S";
    return { batchCode: `${year}${term}`, year, term };
  }

  const combined = `${rawCode} ${name}`.trim();
  const yearMatch = combined.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

  const isSecond = /\b(second|2nd|s)\b/i.test(name) || /[-_\s]S$/i.test(rawCode);
  const term: "F" | "S" = isSecond ? "S" : "F";
  const batchCode = rawCode || `${year}${term}`;

  return { batchCode, year, term };
}

/**
 * One-time automatic migration:
 * Consolidates legacy per-value MasterItem documents into one document per categoryKey
 * with an `items` array, preserving every value's original `_id`.
 */
export async function ensureMasterCollectionConsolidated() {
  if (g.__ytkMasterConsolidationDone) return;
  g.__ytkMasterConsolidationDone = true;

  try {
    const col = MasterItem.collection;

    // Drop legacy flat-item indexes that conflict with consolidated category docs
    const indexes = await col.indexes().catch(() => []);
    const legacyIndexNames = [
      "category_1_name_1",
      "categoryKey_1_parentId_1_normalizedName_1",
      "categoryKey_1_isActive_1_sortOrder_1_name_1",
    ];
    for (const idx of indexes) {
      if (idx.name && legacyIndexNames.includes(idx.name)) {
        await col.dropIndex(idx.name).catch(() => {});
      }
    }

    // Find legacy flat documents (have top-level `name` and no `items` array)
    const legacyDocs = await col
      .find({ name: { $exists: true }, items: { $exists: false } })
      .toArray();

    if (legacyDocs.length > 0) {
      const grouped = new Map<string, Record<string, unknown>[]>();
      const legacyIds: unknown[] = [];

      for (const doc of legacyDocs) {
        legacyIds.push(doc._id);
        const key = String(doc.categoryKey || doc.category || "UNCATEGORIZED")
          .trim()
          .toUpperCase();
        const list = grouped.get(key) || [];
        const name = String(doc.name || "").trim();
        if (name) {
          list.push({
            _id: doc._id,
            name,
            normalizedName: name.toLowerCase(),
            code: typeof doc.code === "string" ? doc.code.trim().toUpperCase() : "",
            parentId: doc.parentId || null,
            metadata: doc.metadata || {},
            isActive: doc.isActive !== false,
            sortOrder: typeof doc.sortOrder === "number" ? doc.sortOrder : 0,
            createdBy: doc.createdBy || "",
            updatedBy: doc.updatedBy || "",
            createdAt: doc.createdAt || new Date(),
            updatedAt: doc.updatedAt || new Date(),
          });
        }
        grouped.set(key, list);
      }

      // Remove old flat docs before upserting consolidated category docs
      if (legacyIds.length > 0) {
        await col.deleteMany({ _id: { $in: legacyIds as mongoose.Types.ObjectId[] } });
      }

      for (const [key, newItems] of grouped.entries()) {
        const existingCat = await col.findOne({
          $or: [{ categoryKey: key }, { category: key }],
        });
        const existingItems = Array.isArray(existingCat?.items) ? existingCat.items : [];
        const seenScope = new Set<string>(
          existingItems.map(
            (it: { parentId?: unknown; normalizedName?: string; name?: string }) =>
              `${it.parentId ? String(it.parentId) : "null"}::${(
                it.normalizedName ||
                it.name ||
                ""
              )
                .trim()
                .toLowerCase()}`
          )
        );

        const merged = [...existingItems];
        for (const item of newItems) {
          const scopeKey = `${item.parentId ? String(item.parentId) : "null"}::${String(
            item.normalizedName
          )}`;
          if (!seenScope.has(scopeKey)) {
            seenScope.add(scopeKey);
            merged.push(item);
          }
        }

        if (existingCat) {
          await col.updateOne(
            { _id: existingCat._id },
            { $set: { categoryKey: key, category: key, items: merged, updatedAt: new Date() } }
          );
        } else {
          await col.insertOne({
            categoryKey: key,
            category: key,
            items: merged,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }
    }
  } catch (err) {
    console.error("MasterItem consolidation warning:", err);
  }
}

/**
 * Ensures batches present in BatchStore (e.g. 2027F) exist in MasterItem(TALIM_BATCH).items.
 * Cached in-process after initial run so repeated SSR/API reads do zero extra queries.
 */
export async function ensureBatchesSyncedToMasters(options?: { force?: boolean }) {
  await ensureMasterCollectionConsolidated();
  if (g.__ytkBatchesSyncedOnce && !options?.force) return;
  g.__ytkBatchesSyncedOnce = true;

  const [store, batchCategoryDoc] = await Promise.all([
    BatchStore.findOne({ key: "YTK_BATCHES" }).lean(),
    MasterItem.findOne(categoryFilter("TALIM_BATCH")),
  ]);

  const storeItems =
    (store as {
      items?: Array<{ code: string; year: number; term: "F" | "S"; createdAt?: Date }>;
    } | null)?.items || [];
  if (storeItems.length === 0) return;

  const existingItems = batchCategoryDoc?.items || [];
  const knownCodes = new Set<string>();
  for (const m of existingItems) {
    const parsed = parseBatchInfo(m.name || "", m.code, m.metadata);
    if (m.name) knownCodes.add(m.name.trim().toUpperCase());
    if (m.code) knownCodes.add(m.code.trim().toUpperCase());
    if (parsed.batchCode) knownCodes.add(parsed.batchCode.toUpperCase());
  }

  const toAdd: Array<Record<string, unknown>> = [];
  for (const item of storeItems) {
    const code = String(item.code || "").trim().toUpperCase();
    if (!code || knownCodes.has(code)) continue;
    knownCodes.add(code);
    toAdd.push({
      _id: new mongoose.Types.ObjectId(),
      name: code,
      normalizedName: code.toLowerCase(),
      code,
      parentId: null,
      metadata: {
        batchCode: code,
        year: Number(item.year) || new Date().getFullYear(),
        term: item.term === "S" ? "S" : "F",
        isCurrent: false,
      },
      isActive: true,
      sortOrder: 0,
      createdBy: "system-batch-sync",
      updatedBy: "system-batch-sync",
      createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
      updatedAt: new Date(),
    });
  }

  if (toAdd.length > 0) {
    await MasterItem.findOneAndUpdate(
      categoryFilter("TALIM_BATCH"),
      {
        $setOnInsert: { categoryKey: "TALIM_BATCH", category: "TALIM_BATCH" },
        $push: { items: { $each: toAdd } },
      },
      { upsert: true }
    );
  }
}

/**
 * Rebuilds BatchStore.items from all active items in MasterItem(TALIM_BATCH).items.
 */
export async function syncMastersToBatchStore() {
  await ensureMasterCollectionConsolidated();

  const batchDoc = await MasterItem.findOne(categoryFilter("TALIM_BATCH")).lean();
  const activeMasters = ((batchDoc as { items?: Array<Record<string, unknown>> } | null)?.items || [])
    .filter((it) => it.isActive !== false);

  const seen = new Set<string>();
  const batchItems: Array<{
    code: string;
    year: number;
    term: "F" | "S";
    createdAt: Date;
    isCurrent: boolean;
  }> = [];

  for (const doc of activeMasters) {
    const d = doc as {
      name: string;
      code?: string;
      metadata?: Record<string, unknown>;
      createdAt?: Date;
    };
    const parsed = parseBatchInfo(d.name, d.code, d.metadata);
    const upperCode = parsed.batchCode.toUpperCase();
    if (!upperCode || seen.has(upperCode)) continue;
    seen.add(upperCode);

    batchItems.push({
      code: upperCode,
      year: parsed.year,
      term: parsed.term,
      createdAt: d.createdAt ? new Date(d.createdAt) : new Date(),
      isCurrent: Boolean(d.metadata?.isCurrent),
    });
  }

  batchItems.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    if (a.year !== b.year) return b.year - a.year;
    if (a.term !== b.term) return a.term === "S" ? -1 : 1;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  const persisted = batchItems.map(({ code, year, term, createdAt }) => ({
    code,
    year,
    term,
    createdAt,
  }));

  await BatchStore.findOneAndUpdate(
    { key: "YTK_BATCHES" },
    { $set: { items: persisted } },
    { upsert: true, new: true }
  );

  await ensureBatchMongoViews(persisted.map((b) => b.code)).catch((err) => {
    console.warn("ensureBatchMongoViews warning:", err);
  });

  return persisted;
}

const VIEW_DEFINITIONS: Array<{ suffix: string; source: string }> = [
  { suffix: "sevaks", source: "sevaks" },
  { suffix: "exams", source: "examschedules" },
  { suffix: "exam_marks", source: "exammarks" },
  { suffix: "classrooms", source: "classroomlayouts" },
  { suffix: "room_allocations", source: "roomallocations" },
  { suffix: "room_history", source: "roomallocationhistories" },
  { suffix: "room_leaders", source: "roomleaderhistories" },
  { suffix: "groups", source: "groupsessions" },
];

/**
 * Maintains live per-batch MongoDB Views (e.g., batch_2027F_sevaks)
 * so every batch's data is visibly separated and queryable inside MongoDB.
 */
export async function ensureBatchMongoViews(activeBatchCodes: string[]) {
  const db = mongoose.connection?.db;
  if (!db) return;

  const cleanCodes = Array.from(
    new Set(
      activeBatchCodes
        .map((c) => String(c || "").trim().toUpperCase())
        .filter((c) => /^[A-Z0-9_-]+$/.test(c))
    )
  );

  const existingCols = await db.listCollections().toArray();
  const existingNames = new Set(existingCols.map((c) => c.name));
  const desiredViewNames = new Set<string>();

  for (const code of cleanCodes) {
    for (const def of VIEW_DEFINITIONS) {
      const viewName = `batch_${code}_${def.suffix}`;
      desiredViewNames.add(viewName);
      if (!existingNames.has(viewName) && existingNames.has(def.source)) {
        await db
          .createCollection(viewName, {
            viewOn: def.source,
            pipeline: [{ $match: { talimBatch: code } }],
          })
          .catch(() => {});
      }
    }
  }

  // Drop stale views for removed batches
  for (const col of existingCols) {
    if (col.type === "view" && col.name.startsWith("batch_") && !desiredViewNames.has(col.name)) {
      await db.dropCollection(col.name).catch(() => {});
    }
  }
}
