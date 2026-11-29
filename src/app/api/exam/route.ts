import { NextResponse } from "next/server";
import { addDays } from "date-fns";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import { ExamMaster, ExamSchedule } from "@/models/Exam";
import Sevak from "@/models/Sevak";

export async function GET(req: Request) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const batch = (searchParams.get("batch") || "").trim();
  const filter = batch ? { talimBatch: batch } : {};
  const [examMasters, schedules] = await Promise.all([
    ExamMaster.find({ isActive: true }).populate("examType", "name").sort({ createdAt: -1 }).lean(),
    ExamSchedule.find(filter)
      .populate("examType", "name")
      .populate("examMaster", "examName")
      .sort({ examDate: -1 })
      .lean(),
  ]);

  return NextResponse.json({ examMasters, schedules });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await req.json();

  // 1. Create Exam Master Name (e.g., Revision Test -> Revision Test 1)
  if (body.action === "CREATE_EXAM_MASTER") {
    const created = await ExamMaster.create({
      examType: body.examType,
      examName: body.examName.trim(),
    });
    return NextResponse.json(created, { status: 201 });
  }

  // 2. Schedule Exam & Pre-populate Active Batch Sevaks
  if (body.action === "SCHEDULE_EXAM") {
    const startDate = body.marksEntryStartDate ? new Date(body.marksEntryStartDate) : new Date();
    const numDays = Number(body.numberOfDays || 7);
    const endDate = addDays(startDate, numDays);

    const batchSevaks = await Sevak.find({ talimBatch: body.talimBatch })
      .sort({ rollNumber: 1 })
      .lean();

    const marksEntries = batchSevaks.map((s: any) => ({
      sevakId: s._id,
      rollNo: s.rollNumber ?? s.rollNo ?? 0,
      sevakName: `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.trim(),
      marks: 0,
      status: "Present",
      remark: "",
    }));

    const schedule = await ExamSchedule.create({
      talimBatch: body.talimBatch,
      examType: body.examType,
      examMaster: body.examMaster,
      examDate: new Date(body.examDate),
      totalMarks: Number(body.totalMarks),
      marksEntryStartDate: startDate,
      numberOfDays: numDays,
      marksEntryEndDate: endDate,
      marksEntries,
    });

    return NextResponse.json(schedule, { status: 201 });
  }

  // 3. Save Marks Entry (Enforces Expiry Date Lock)
  if (body.action === "SAVE_MARKS") {
    const exam = await ExamSchedule.findById(body.scheduleId);
    if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

    if (new Date() > new Date(exam.marksEntryEndDate)) {
      return NextResponse.json(
        { error: "Marks Entry period has expired. Editing is locked." },
        { status: 403 }
      );
    }

    exam.marksEntries = body.marksEntries;
    await exam.save();
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}

export async function DELETE(req: Request) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const type = searchParams.get("type");

  if (type === "master") await ExamMaster.findByIdAndUpdate(id, { isActive: false });
  else await ExamSchedule.findByIdAndDelete(id);

  return NextResponse.json({ success: true });
}