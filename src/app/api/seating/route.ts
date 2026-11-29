import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import ClassroomLayout from "@/models/Classroom";
import Sevak from "@/models/Sevak";
import { ExamSchedule } from "@/models/Exam";
import { runAutoSeatingAllocation } from "@/lib/engines/seatingAllocator";

export async function GET(req: Request) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const batch = (searchParams.get("batch") || "").trim();
  const filter = batch ? { talimBatch: batch } : {};
  const layouts = await ClassroomLayout.find(filter).sort({ createdAt: -1 }).lean();
  return NextResponse.json(layouts);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await req.json();
  const adminName = session.user?.name || "Admin";

  // 1. Create New Classroom Map with Automatic Alphanumeric Seat Tagging (A1, A2, B1...)
  if (body.action === "CREATE_MAP") {
    const seats: any[] = [];
    body.rows.forEach((row: { rowLabel: string; sectionCounts: number[] }, rowIndex: number) => {
      let counter = 1;
      row.sectionCounts.forEach((count: number, sectionIndex: number) => {
        for (let i = 0; i < count; i++) {
          seats.push({
            seatId: `${row.rowLabel}${counter}`,
            rowLabel: row.rowLabel,
            rowIndex,
            sectionIndex,
            seatIndexInRow: i,
            status: "Available",
            isPinned: false,
            assignedRollNo: null,
            assignedSevakId: null,
          });
          counter++;
        }
      });
    });

    const created = await ClassroomLayout.create({
      name: body.name,
      talimBatch: body.talimBatch,
      sectionsCount: body.sectionsCount,
      rows: body.rows,
      seats,
      negativeRestrictions: [],
      history: [{ action: "Created Classroom Map", updatedBy: adminName }],
    });
    return NextResponse.json(created, { status: 201 });
  }

  // 2. Run Auto Allocation
  if (body.action === "AUTO_ALLOCATE") {
    const layout = await ClassroomLayout.findById(body.layoutId);
    if (!layout) return NextResponse.json({ error: "Layout not found" }, { status: 404 });

    const [sevaks, exams] = await Promise.all([
      Sevak.find({ talimBatch: layout.talimBatch, status: { $ne: "Not Complete" } }).lean(),
      ExamSchedule.find({ talimBatch: layout.talimBatch }).lean(),
    ]);

    const normalizedSevaks = (sevaks as any[]).map((sv) => ({
      ...sv,
      rollNo: sv.rollNumber ?? sv.rollNo ?? 0,
    }));

    // Compute average exam marks per Sevak
    const marksSum: Record<string, { total: number; count: number }> = {};
    for (const ex of exams as any[]) {
      for (const m of ex.marksEntries || []) {
        const sid = m.sevakId.toString();
        if (!marksSum[sid]) marksSum[sid] = { total: 0, count: 0 };
        marksSum[sid].total += m.marks;
        marksSum[sid].count += 1;
      }
    }
    const marksAverageMap: Record<string, number> = {};
    for (const [sid, val] of Object.entries(marksSum)) {
      marksAverageMap[sid] = val.total / val.count;
    }

    const updatedSeats = runAutoSeatingAllocation({
      seats: body.seats || layout.seats,
      sevaks: normalizedSevaks,
      negativeRestrictions: body.negativeRestrictions || [],
      selectedCriteria: body.selectedCriteria || [],
      marksAverageMap,
    });

    layout.set("seats", updatedSeats);
    layout.negativeRestrictions = body.negativeRestrictions || [];
    layout.activeCriteria = body.selectedCriteria || [];
    layout.history.push({
      action: `Auto-allocated using ${body.selectedCriteria?.length || 0} criteria`,
      updatedBy: adminName,
    });
    await layout.save();
    return NextResponse.json(layout);
  }

  // 3. Save Manual Drag-and-Drop / Pin / Status Edits
  if (body.action === "SAVE_LAYOUT") {
    const layout = await ClassroomLayout.findById(body.layoutId);
    if (!layout) return NextResponse.json({ error: "Layout not found" }, { status: 404 });

    layout.seats = body.seats;
    layout.negativeRestrictions = body.negativeRestrictions ?? layout.negativeRestrictions;
    layout.history.push({ action: "Saved manual chart layout & swaps", updatedBy: adminName });
    await layout.save();
    return NextResponse.json(layout);
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}