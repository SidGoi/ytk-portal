import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import MasterItem, { type IMasterValue } from "@/models/MasterItem";
import {
  MASTER_REGISTRY,
  categoryFilter,
  getMasterDefinition,
} from "@/lib/masterRegistry";
import {
  ensureBatchesSyncedToMasters,
  ensureMasterCollectionConsolidated,
  parseBatchInfo,
  syncMastersToBatchStore,
} from "@/lib/batchSync";
import { recordAuditLog } from "@/lib/auditLogger";
import { getUsageCountsForItems } from "@/lib/masterUsage";

const createMasterSchema = z.object({
  categoryKey: z.string().trim().min(1, "Category is required"),
  name: z.string().trim().min(1, "Item name is required").max(160),
  code: z.string().trim().max(40).optional().default(""),
  parentId: z.string().trim().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
  sortOrder: z.coerce.number().finite().optional().default(0),
  isActive: z.boolean().optional().default(true),
});

function isAdminRole(role?: string) {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

export async function GET(req: Request) {
  try {
    const [session] = await Promise.all([
      auth(),
      connectDB().then(() => ensureMasterCollectionConsolidated()),
    ]);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const summary = searchParams.get("summary");
    const exportAll = searchParams.get("export") === "all";
    const categoriesParam = searchParams.get("categories");
    const viewParam = searchParams.get("view");

    if (categoriesParam) {
      const requested = categoriesParam
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const docs = await MasterItem.find({
        $or: [
          { categoryKey: { $in: requested } },
          { category: { $in: requested } },
        ],
      })
        .select("categoryKey category items")
        .lean();

      const bundle: Record<string, Array<Record<string, unknown>>> = {};
      for (const key of requested) bundle[key] = [];

      for (const doc of docs) {
        const d = doc as {
          categoryKey?: string;
          category?: string;
          items?: IMasterValue[];
        };
        const key = String(d.categoryKey || d.category || "").toUpperCase();
        if (!key) continue;
        bundle[key] = (Array.isArray(d.items) ? d.items : [])
          .filter((it) => it.isActive !== false)
          .sort(
            (a, b) =>
              (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
              (a.name || "").localeCompare(b.name || "")
          )
          .map((it) => ({
            ...it,
            _id: String(it._id),
            parentId: it.parentId ? String(it.parentId) : null,
          }));
      }

      return NextResponse.json({ categories: bundle });
    }

    if (viewParam === "categoryWise") {
      await ensureBatchesSyncedToMasters();
      const status = (searchParams.get("status") || "all").toLowerCase();
      const search = (searchParams.get("search") || "").trim().toLowerCase();
      const groupFilter = (searchParams.get("group") || "").trim();

      const docs = await MasterItem.find().select("categoryKey category items").lean();
      const parentLookup = new Map<string, { _id: string; name: string; code: string }>();
      const byCategory = new Map<string, IMasterValue[]>();

      for (const doc of docs) {
        const d = doc as { categoryKey?: string; category?: string; items?: IMasterValue[] };
        const key = String(d.categoryKey || d.category || "").toUpperCase();
        if (!key) continue;
        const arr = Array.isArray(d.items) ? d.items : [];
        byCategory.set(key, arr);
        for (const it of arr) {
          parentLookup.set(String(it._id), {
            _id: String(it._id),
            name: it.name,
            code: it.code || "",
          });
        }
      }

      const defs = MASTER_REGISTRY.filter((def) => !groupFilter || def.group === groupFilter);
      const usageResults = await Promise.all(
        defs.map(async (def) => {
          const allItems = byCategory.get(def.key) || [];
          const filtered = allItems
            .filter((it) => {
              const isActive = it.isActive !== false;
              if (status === "active" && !isActive) return false;
              if (status === "inactive" && isActive) return false;
              if (search) {
                const matchName = (it.name || "").toLowerCase().includes(search);
                const matchCode = (it.code || "").toLowerCase().includes(search);
                const matchCat = def.label.toLowerCase().includes(search);
                if (!matchName && !matchCode && !matchCat) return false;
              }
              return true;
            })
            .sort(
              (a, b) =>
                (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
                (a.name || "").localeCompare(b.name || "")
            );
          const usageMap =
            filtered.length > 0
              ? await getUsageCountsForItems(
                  def.key,
                  filtered.map((item) => ({
                    _id: item._id,
                    categoryKey: def.key,
                    name: item.name,
                    code: item.code,
                    metadata: item.metadata,
                  }))
                )
              : {};
          return {
            categoryKey: def.key,
            label: def.label,
            group: def.group,
            parentLabel: def.parentLabel || "",
            totalCount: allItems.length,
            activeCount: allItems.filter((i) => i.isActive !== false).length,
            items: filtered.map((it) => {
              const pId = it.parentId ? String(it.parentId) : null;
              return {
                ...it,
                _id: String(it._id),
                categoryKey: def.key,
                parentId: pId,
                parent: pId ? parentLookup.get(pId) || null : null,
                usage: usageMap[String(it._id)] || {
                  sevakCount: 0,
                  childCount: 0,
                  otherCount: 0,
                  totalCount: 0,
                  details: [],
                },
              };
            }),
          };
        })
      );

      return NextResponse.json({ categories: usageResults });
    }

    if (exportAll) {
      await ensureBatchesSyncedToMasters();
      const docs = await MasterItem.find().lean();

      const idToName = new Map<string, string>();
      for (const doc of docs) {
        const d = doc as { items?: IMasterValue[] };
        for (const it of d.items || []) {
          idToName.set(String(it._id), it.name);
        }
      }

      const categories = docs.map((doc) => {
        const d = doc as {
          categoryKey?: string;
          category?: string;
          items?: IMasterValue[];
        };
        const key = (d.categoryKey || d.category || "").toUpperCase();
        const items = (Array.isArray(d.items) ? d.items : [])
          .slice()
          .sort(
            (a, b) =>
              (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
              (a.name || "").localeCompare(b.name || "")
          )
          .map((it) => ({
            ...it,
            _id: String(it._id),
            parentName: it.parentId ? idToName.get(String(it.parentId)) || "" : "",
          }));
        return { categoryKey: key, items };
      });
      return NextResponse.json({ categories });
    }

    if (summary === "1") {
      await ensureBatchesSyncedToMasters();
      const docs = await MasterItem.find()
        .select("categoryKey category items.isActive")
        .lean();

      const counts: Record<string, { active: number; total: number }> = {};
      for (const def of MASTER_REGISTRY) {
        counts[def.key] = { active: 0, total: 0 };
      }

      for (const doc of docs) {
        const d = doc as {
          categoryKey?: string;
          category?: string;
          items?: Array<{ isActive?: boolean }>;
        };
        const key = (d.categoryKey || d.category || "").toUpperCase();
        if (!key) continue;
        const arr = Array.isArray(d.items) ? d.items : [];
        const active = arr.filter((it) => it.isActive !== false).length;
        counts[key] = { active, total: arr.length };
      }

      return NextResponse.json({ counts });
    }

    const rawCategory =
      searchParams.get("categoryKey") || searchParams.get("category") || "";
    const categoryKey = rawCategory.trim().toUpperCase();
    if (!categoryKey) {
      return NextResponse.json(
        { error: "categoryKey query parameter is required" },
        { status: 400 }
      );
    }

    if (categoryKey === "TALIM_BATCH") {
      await ensureBatchesSyncedToMasters();
    }

    const status = (searchParams.get("status") || "active").toLowerCase();
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const parentIdParam = searchParams.get("parentId");
    const includeUsage = searchParams.get("includeUsage") !== "0";

    const def = getMasterDefinition(categoryKey);
    const [catDoc, parentCatDoc] = await Promise.all([
      MasterItem.findOne(categoryFilter(categoryKey)).lean(),
      def?.parentCategory
        ? MasterItem.findOne(categoryFilter(def.parentCategory)).lean()
        : Promise.resolve(null),
    ]);

    const allItems = ((catDoc as { items?: IMasterValue[] } | null)?.items || []);
    const activeCount = allItems.filter((it) => it.isActive !== false).length;
    const inactiveCount = allItems.length - activeCount;

    const parentMap = new Map<string, { _id: string; name: string; code: string }>();
    const parentItems = ((parentCatDoc as { items?: IMasterValue[] } | null)?.items || []);
    for (const p of parentItems) {
      parentMap.set(String(p._id), {
        _id: String(p._id),
        name: p.name,
        code: p.code || "",
      });
    }

    const filtered = allItems
      .filter((item) => {
        const isActive = item.isActive !== false;
        if (status === "active" && !isActive) return false;
        if (status === "inactive" && isActive) return false;

        if (parentIdParam === "null" && item.parentId) return false;
        if (
          parentIdParam &&
          parentIdParam !== "null" &&
          String(item.parentId || "") !== parentIdParam
        ) {
          return false;
        }

        if (search) {
          const matchName = (item.name || "").toLowerCase().includes(search);
          const matchCode = (item.code || "").toLowerCase().includes(search);
          if (!matchName && !matchCode) return false;
        }

        return true;
      })
      .sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          (a.name || "").localeCompare(b.name || "")
      );

    const usageMap = includeUsage
      ? await getUsageCountsForItems(
          categoryKey,
          filtered.map((item) => ({
            _id: item._id,
            categoryKey,
            name: item.name,
            code: item.code,
            metadata: item.metadata,
          }))
        )
      : {};

    const enriched = filtered.map((item) => {
      const pIdStr = item.parentId ? String(item.parentId) : null;
      return {
        ...item,
        _id: String(item._id),
        categoryKey,
        parentId: pIdStr,
        parent: pIdStr ? parentMap.get(pIdStr) || null : null,
        usage: usageMap[String(item._id)] || {
          sevakCount: 0,
          childCount: 0,
          otherCount: 0,
          totalCount: 0,
          details: [],
        },
      };
    });

    return NextResponse.json({
      items: enriched,
      total: enriched.length,
      activeCount,
      inactiveCount,
    });
  } catch (error: unknown) {
    console.error("GET /api/masters error:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch master items";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as { role?: string } | undefined)?.role;
    if (!isAdminRole(role)) {
      return NextResponse.json({ error: "Admin authorization required" }, { status: 403 });
    }

    const rawBody = await req.json();
    const parsed = createMasterSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid master item payload" },
        { status: 400 }
      );
    }

    await connectDB();
    await ensureMasterCollectionConsolidated();

    const categoryKey = parsed.data.categoryKey.toUpperCase();
    const def = getMasterDefinition(categoryKey);
    const name = parsed.data.name.trim();
    const normalizedName = name.toLowerCase();
    let parentObjectId: mongoose.Types.ObjectId | null = null;

    if (parsed.data.parentId) {
      if (!mongoose.isValidObjectId(parsed.data.parentId)) {
        return NextResponse.json({ error: "Invalid parentId" }, { status: 400 });
      }
      parentObjectId = new mongoose.Types.ObjectId(parsed.data.parentId);
      const parentCatDoc = await MasterItem.findOne({
        "items._id": parentObjectId,
      })
        .select("categoryKey category")
        .lean();
      if (!parentCatDoc) {
        return NextResponse.json({ error: "Selected parent record not found" }, { status: 400 });
      }
      if (def?.parentCategory) {
        const parentCat = (
          (parentCatDoc as { categoryKey?: string; category?: string }).categoryKey ||
          (parentCatDoc as { category?: string }).category ||
          ""
        ).toUpperCase();
        if (parentCat !== def.parentCategory) {
          return NextResponse.json(
            { error: `Parent must belong to ${def.parentLabel || def.parentCategory}` },
            { status: 400 }
          );
        }
      }
    } else if (def?.parentRequired) {
      return NextResponse.json(
        { error: `${def.parentLabel || "Parent"} is required for ${def.label}.` },
        { status: 400 }
      );
    }

    let catDoc = await MasterItem.findOne(categoryFilter(categoryKey));
    if (!catDoc) {
      catDoc = new MasterItem({
        categoryKey,
        category: categoryKey,
        items: [],
      });
    }

    const parentIdStr = parentObjectId ? String(parentObjectId) : null;
    const duplicate = (catDoc.items || []).find(
      (it: IMasterValue) =>
        (it.parentId ? String(it.parentId) : null) === parentIdStr &&
        (it.normalizedName || it.name || "").trim().toLowerCase() === normalizedName
    );

    if (duplicate) {
      return NextResponse.json(
        { error: `"${name}" already exists in ${def?.label || categoryKey}.` },
        { status: 409 }
      );
    }

    const actor =
      (session.user?.email as string) || (session.user?.name as string) || "Admin";

    const metadata: Record<string, unknown> = { ...(parsed.data.metadata || {}) };
    let code = (parsed.data.code || "").trim().toUpperCase();

    if (categoryKey === "TALIM_BATCH") {
      const batchInfo = parseBatchInfo(name, code, metadata);
      code = code || batchInfo.batchCode;
      metadata.batchCode =
        typeof metadata.batchCode === "string" && metadata.batchCode.trim()
          ? metadata.batchCode.trim().toUpperCase()
          : batchInfo.batchCode;
      metadata.year = batchInfo.year;
      metadata.term = batchInfo.term;

      if (metadata.isCurrent === true) {
        for (const it of catDoc.items) {
          if (it.metadata && typeof it.metadata === "object") {
            it.metadata = { ...it.metadata, isCurrent: false };
          }
        }
      }
    }

    const newItemId = new mongoose.Types.ObjectId();
    catDoc.items.push({
      _id: newItemId,
      name,
      normalizedName,
      code,
      parentId: parentObjectId,
      metadata,
      sortOrder: parsed.data.sortOrder,
      isActive: parsed.data.isActive,
      createdBy: actor,
      updatedBy: actor,
    });

    await catDoc.save();

    if (categoryKey === "TALIM_BATCH") {
      await syncMastersToBatchStore();
    }

    revalidatePath("/");
    revalidatePath("/masters");
    revalidatePath("/sevaks/register");

    const createdItem = catDoc.items.find(
      (it: IMasterValue) => String(it._id) === String(newItemId)
    );

    await recordAuditLog({
      session,
      req,
      action: "CREATE",
      module: "MASTERS",
      targetId: String(newItemId),
      targetLabel: `${categoryKey}: ${name}`,
      talimBatch: categoryKey === "TALIM_BATCH" ? code : undefined,
      description: `Created Master entry "${name}" in category ${categoryKey}`,
      metadata: { categoryKey, code },
    });

    return NextResponse.json(createdItem, { status: 201 });
  } catch (error: unknown) {
    console.error("POST /api/masters error:", error);
    const errObj = error as { message?: string };
    return NextResponse.json(
      { error: errObj?.message || "Failed to create master item" },
      { status: 500 }
    );
  }
}
