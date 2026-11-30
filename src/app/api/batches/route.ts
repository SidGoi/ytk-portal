import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import BatchStore from "@/models/BatchStore";
import MasterItem, { type IMasterValue } from "@/models/MasterItem";
import { categoryFilter } from "@/lib/masterRegistry";
import { sortBatchesLatestFirst } from "@/lib/batchUtils";
import {
  ensureBatchesSyncedToMasters,
  parseBatchInfo,
  syncMastersToBatchStore,
} from "@/lib/batchSync";
import { recordAuditLog } from "@/lib/auditLogger";

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const { searchParams } = new URL(req.url);
    const forceSync = searchParams.get("sync") === "1";

    await ensureBatchesSyncedToMasters({ force: forceSync });
    let items: Array<{ code: string; year: number; term: "F" | "S" }> = [];
    if (!forceSync) {
      const store = await BatchStore.findOne({ key: "YTK_BATCHES" })
        .select("items")
        .lean<{ items?: Array<{ code: string; year: number; term: "F" | "S" }> } | null>();
      if (store?.items?.length) {
        items = sortBatchesLatestFirst(store.items);
      }
    }
    if (items.length === 0) {
      items = sortBatchesLatestFirst((await syncMastersToBatchStore()) || []);
    }

    return NextResponse.json({
      key: "YTK_BATCHES",
      latestBatch: items[0]?.code || "",
      items,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to load batches";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const body = await req.json();
    const year = Number(body.year);
    const term = body.term === "S" ? "S" : "F";
    const code = `${year}${term}`;

    if (!year || year < 2000 || year > 2100) {
      return NextResponse.json({ error: "Valid year is required" }, { status: 400 });
    }

    const actor =
      (session.user?.email as string) || (session.user?.name as string) || "Admin";

    await ensureBatchesSyncedToMasters();

    let batchDoc = await MasterItem.findOne(categoryFilter("TALIM_BATCH"));
    if (!batchDoc) {
      batchDoc = new MasterItem({
        categoryKey: "TALIM_BATCH",
        category: "TALIM_BATCH",
        items: [],
      });
    }

    const existingItem = (batchDoc.items || []).find((it: IMasterValue) => {
      const parsed = parseBatchInfo(it.name || "", it.code, it.metadata);
      return (
        (it.name || "").trim().toUpperCase() === code ||
        (it.code || "").trim().toUpperCase() === code ||
        parsed.batchCode.toUpperCase() === code
      );
    });

    if (existingItem) {
      existingItem.isActive = true;
      existingItem.code = code;
      existingItem.metadata = {
        ...(existingItem.metadata || {}),
        batchCode: code,
        year,
        term,
      };
      existingItem.updatedBy = actor;
    } else {
      batchDoc.items.push({
        _id: new mongoose.Types.ObjectId(),
        name: code,
        normalizedName: code.toLowerCase(),
        code,
        parentId: null,
        metadata: { batchCode: code, year, term, isCurrent: false },
        isActive: true,
        sortOrder: 0,
        createdBy: actor,
        updatedBy: actor,
      });
    }

    batchDoc.markModified("items");
    await batchDoc.save();

    const synced = await syncMastersToBatchStore();
    const items = sortBatchesLatestFirst(synced || []);

    await BatchStore.findOneAndUpdate(
      { key: "YTK_BATCHES" },
      { $setOnInsert: { key: "YTK_BATCHES", items } },
      { upsert: true }
    );

    revalidatePath("/");
    revalidatePath("/masters");
    revalidatePath("/sevaks/register");

    await recordAuditLog({
      session,
      req,
      action: existingItem ? "UPDATE" : "CREATE",
      module: "BATCHES",
      targetLabel: code,
      talimBatch: code,
      description: `${existingItem ? "Reactivated" : "Created"} Talim Batch ${code} (${year}${term})`,
      metadata: { year, term },
    });

    return NextResponse.json({
      key: "YTK_BATCHES",
      latestBatch: items[0]?.code || code,
      createdCode: code,
      items,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create batch";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
