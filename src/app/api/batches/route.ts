import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import BatchStore from "@/models/BatchStore";

export async function GET() {
  try {
    await connectDB();

    const store = await BatchStore.findOneAndUpdate(
      { key: "YTK_BATCHES" },
      { $setOnInsert: { key: "YTK_BATCHES", items: [] } },
      { upsert: true, new: true }
    ).lean();

    const items = [...((store as any)?.items || [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return NextResponse.json({
      key: "YTK_BATCHES",
      latestBatch: items[0]?.code || "",
      items,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load batches" },
      { status: 500 }
    );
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

    const existingStore = await BatchStore.findOneAndUpdate(
      { key: "YTK_BATCHES" },
      { $setOnInsert: { key: "YTK_BATCHES", items: [] } },
      { upsert: true, new: true }
    );

    const alreadyExists = existingStore.items.some(
      (item: any) => item.code.toUpperCase() === code
    );

    if (!alreadyExists) {
      existingStore.items.push({
        code,
        year,
        term,
        createdAt: new Date(),
      });
      await existingStore.save();
    }

    const items = [...existingStore.items].sort(
      (a: any, b: any) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return NextResponse.json({
      key: "YTK_BATCHES",
      latestBatch: items[0]?.code || code,
      createdCode: code,
      items,
    });
  } catch (error: any) {
    console.error("POST /api/batches error:", error);
    return NextResponse.json(
      { error: error?.message || "Server error while creating batch" },
      { status: 500 }
    );
  }
}