import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import { ExamMaster, ExamSchedule, ExamMark } from "@/models/Exam";
import MasterItem from "@/models/MasterItem";
import Sevak from "@/models/Sevak";
import {
  computeExamSummary,
  computeMarkMetrics,
  getTodayDateInput,
  resolveExamDisplayName,
  toDateInputValue,
  validateExamPayload,
  type ExamAttendanceStatus,
  type ExamMarkEntry,
} from "@/lib/examUtils";
import {
  computeFieldChanges,
  formatFieldChangesSummary,
  recordAuditLog,
} from "@/lib/auditLogger";

interface LeanSevak {
  _id: unknown;
  ytkId?: string;
  rollNumber?: number;
  rollNo?: number;
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
  };
  addresses?: {
    current?: {
      cityVillage?: string | { name?: string };
      cityArea?: string | { name?: string };
    };
  };
}

interface IncomingMarkRow {
  sevakId: string;
  marks?: number;
  status?: ExamAttendanceStatus;
  remark?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatSevakCity(sevak: LeanSevak): string {
  const cityVal = sevak.addresses?.current?.cityVillage;
  const areaVal = sevak.addresses?.current?.cityArea;
  const city = typeof cityVal === "string" ? cityVal : cityVal?.name || "";
  const area = typeof areaVal === "string" ? areaVal : areaVal?.name || "";
  if (city && area) return `${city} (${area})`;
  return city || area || "";
}

function formatSevakName(sevak: LeanSevak): string {
  return `${sevak.personal?.firstName || ""} ${sevak.personal?.middleName || ""} ${
    sevak.personal?.lastName || ""
  }`
    .replace(/\s+/g, " ")
    .trim();
}

async function buildMergedRoster(
  talimBatch: string,
  existingEntries: ExamMarkEntry[] = [],
  marksSaved = false,
  maxMarks = 100,
  passingMarks = 35
): Promise<ExamMarkEntry[]> {
  const sevaks = (await Sevak.find({
    talimBatch,
    isPermanentlyInactive: { $ne: true },
  })
    .select("ytkId rollNumber rollNo personal addresses")
    .sort({ rollNumber: 1, createdAt: 1 })
    .lean()) as unknown as LeanSevak[];

  const existingBySevakId = new Map<string, ExamMarkEntry>();
  for (const row of existingEntries) {
    existingBySevakId.set(String(row.sevakId), row);
  }

  const merged: ExamMarkEntry[] = sevaks.map((s) => {
    const sid = String(s._id);
    const prev = existingBySevakId.get(sid);
    const rollNo = s.rollNumber ?? s.rollNo ?? prev?.rollNo ?? 0;
    const sevakName = formatSevakName(s) || prev?.sevakName || "Unnamed Sevak";
    const city = formatSevakCity(s) || prev?.city || "";
    const status: ExamAttendanceStatus = prev?.status === "Absent" ? "Absent" : "Present";
    const rawMarks = prev ? Number(prev.marks || 0) : 0;
    const metrics = computeMarkMetrics({
      marks: rawMarks,
      status,
      maxMarks,
      passingMarks,
      marksEntered: marksSaved,
    });

    return {
      sevakId: sid,
      ytkId: s.ytkId || prev?.ytkId || "",
      rollNo,
      sevakName,
      city,
      marks: metrics.marks,
      percentage: metrics.percentage,
      grade: metrics.grade,
      result: metrics.result,
      status,
      remark: prev?.remark || "",
    };
  });

  // Preserve any historical entries only after marks were already finalized/saved
  if (marksSaved) {
    const activeIds = new Set(merged.map((m) => m.sevakId));
    for (const prev of existingEntries) {
      const sid = String(prev.sevakId);
      if (!activeIds.has(sid)) {
        merged.push({ ...prev, sevakId: sid });
      }
    }
  }

  return merged.sort((a, b) => a.rollNo - b.rollNo);
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  const batch = (searchParams.get("batch") || "").trim();

  if (id) {
    const exam = (await ExamSchedule.findById(id)
      .populate("examType", "name")
      .populate("examMaster", "examName")
      .lean()) as Record<string, unknown> | null;
    if (!exam) {
      return NextResponse.json({ error: "Exam not found." }, { status: 404 });
    }

    const totalMarks = Number(exam.totalMarks || 100);
    const passingMarks = Number(exam.passingMarks ?? Math.ceil(totalMarks * 0.35));
    const marksSaved = Boolean(exam.marksSavedAt);
    const roster = await buildMergedRoster(
      String(exam.talimBatch || ""),
      (exam.marksEntries as ExamMarkEntry[]) || [],
      marksSaved,
      totalMarks,
      passingMarks
    );

    return NextResponse.json({
      exam: {
        ...exam,
        examName: resolveExamDisplayName(exam as { examName?: string; examMaster?: { examName?: string } | null }),
        passingMarks,
        marksEntries: roster,
        summary: computeExamSummary(roster, totalMarks, passingMarks, marksSaved),
      },
    });
  }

  const filter = batch ? { talimBatch: batch } : {};
  const [examMasters, rawSchedules, examTypeCatDoc] = await Promise.all([
    ExamMaster.find({ isActive: true })
      .populate("examType", "name")
      .sort({ createdAt: -1 })
      .lean(),
    ExamSchedule.find(filter)
      .populate("examMaster", "examName")
      .sort({ examDate: -1, createdAt: -1 })
      .lean(),
    MasterItem.findOne({ $or: [{ categoryKey: "EXAM_TYPE" }, { category: "EXAM_TYPE" }] })
      .select("items")
      .lean(),
  ]);

  const examTypeMap = new Map<string, string>();
  const examTypeItems =
    (examTypeCatDoc as { items?: Array<{ _id: unknown; name: string }> } | null)?.items || [];
  for (const it of examTypeItems) {
    examTypeMap.set(String(it._id), it.name);
  }

  const todayStr = getTodayDateInput();
  const schedules = (rawSchedules as Array<Record<string, unknown>>).map((s) => {
    const totalMarks = Number(s.totalMarks || 100);
    const passingMarks = Number(s.passingMarks ?? Math.ceil(totalMarks * 0.35));
    const dateStr = toDateInputValue(s.examDate as string | Date);
    const effectiveStatus =
      s.status === "Completed" || (dateStr && dateStr < todayStr)
        ? "Completed"
        : "Scheduled";
    const entries = (s.marksEntries as ExamMarkEntry[]) || [];
    const summary = computeExamSummary(
      entries,
      totalMarks,
      passingMarks,
      Boolean(s.marksSavedAt)
    );
    const rawTypeId = s.examType ? String(s.examType) : "";
    const resolvedType =
      rawTypeId && examTypeMap.has(rawTypeId)
        ? { _id: rawTypeId, name: examTypeMap.get(rawTypeId)! }
        : null;

    return {
      ...s,
      examName: resolveExamDisplayName(
        s as { examName?: string; examMaster?: { examName?: string } | null }
      ),
      examType: resolvedType,
      passingMarks,
      status: effectiveStatus,
      summary,
    };
  });

  return NextResponse.json({ examMasters, schedules });
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");

    // Legacy optional ExamMaster support
    if (action === "CREATE_EXAM_MASTER") {
      const created = await ExamMaster.create({
        examType: body.examType ? String(body.examType) : undefined,
        examName: String(body.examName || "").trim(),
      });
      return NextResponse.json(created, { status: 201 });
    }

    // 1. Create Exam (Name, Validated Date, Max Marks, Passing Marks)
    if (action === "CREATE_EXAM" || action === "SCHEDULE_EXAM") {
      const talimBatch = String(body.talimBatch || "").trim().toUpperCase();
      if (!talimBatch) {
        return NextResponse.json(
          { error: "Please select a Talim Batch from the top bar first." },
          { status: 400 }
        );
      }

      const rawName = String(body.examName || "").trim();
      const examDateStr = String(body.examDate || "").trim();
      const maxMarks = Number(body.maxMarks ?? body.totalMarks);
      const passingMarks = Number(body.passingMarks ?? Math.ceil(maxMarks * 0.35));

      const validationErrors = validateExamPayload({
        examName: rawName,
        examDate: examDateStr,
        maxMarks,
        passingMarks,
      });
      if (Object.keys(validationErrors).length > 0) {
        return NextResponse.json(
          { error: Object.values(validationErrors)[0], fieldErrors: validationErrors },
          { status: 400 }
        );
      }

      const examDate = new Date(`${examDateStr}T00:00:00.000Z`);
      const duplicate = await ExamSchedule.findOne({
        talimBatch,
        examName: { $regex: `^${escapeRegex(rawName)}$`, $options: "i" },
        examDate,
      }).lean();
      if (duplicate) {
        return NextResponse.json(
          { error: `An exam named "${rawName}" already exists on this date in Batch ${talimBatch}.` },
          { status: 400 }
        );
      }

      const isPastDate = examDateStr < getTodayDateInput();
      const initialStatus = isPastDate ? "Completed" : "Scheduled";
      const initialRoster = await buildMergedRoster(
        talimBatch,
        [],
        false,
        maxMarks,
        passingMarks
      );
      const initialSummary = computeExamSummary(initialRoster, maxMarks, passingMarks, false);

      const created = await ExamSchedule.create({
        talimBatch,
        examName: rawName,
        examType: body.examType ? String(body.examType) : null,
        examMaster: body.examMaster ? String(body.examMaster) : null,
        examDate,
        totalMarks: maxMarks,
        passingMarks,
        status: initialStatus,
        completedAt: isPastDate ? new Date() : null,
        remarks: String(body.remarks || "").trim(),
        summary: initialSummary,
        marksEntries: initialRoster,
      });

      await recordAuditLog({
        session,
        req,
        action: "CREATE",
        module: "EXAMS",
        targetId: String(created._id),
        targetLabel: rawName,
        talimBatch,
        description: `Created exam "${rawName}" (${examDateStr}, Max ${maxMarks}, Pass ${passingMarks}) in Batch ${talimBatch}`,
      });

      return NextResponse.json(created, { status: 201 });
    }

    // 2. Mark Exam as Completed -> unlocks "Add Marks"
    if (action === "COMPLETE_EXAM") {
      const scheduleId = String(body.scheduleId || "").trim();
      const exam = await ExamSchedule.findById(scheduleId);
      if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });

      const roster = await buildMergedRoster(
        String(exam.talimBatch),
        (exam.marksEntries as unknown as ExamMarkEntry[]) || [],
        Boolean(exam.marksSavedAt),
        Number(exam.totalMarks || 100),
        Number(exam.passingMarks ?? 35)
      );

      exam.status = "Completed";
      if (!exam.completedAt) exam.completedAt = new Date();
      exam.marksEntries = roster as unknown as typeof exam.marksEntries;
      exam.summary = computeExamSummary(
        roster,
        Number(exam.totalMarks || 100),
        Number(exam.passingMarks ?? 35),
        Boolean(exam.marksSavedAt)
      ) as unknown as typeof exam.summary;
      await exam.save();

      await recordAuditLog({
        session,
        req,
        action: "UPDATE",
        module: "EXAMS",
        targetId: String(exam._id),
        targetLabel: String(exam.examName || scheduleId),
        talimBatch: String(exam.talimBatch || ""),
        description: `Marked exam "${exam.examName || scheduleId}" as Completed`,
      });

      return NextResponse.json({ success: true, exam });
    }

    // 3. Save Student Marks & Sync Normalized ExamMark Collection
    if (action === "SAVE_MARKS") {
      const scheduleId = String(body.scheduleId || "").trim();
      const exam = await ExamSchedule.findById(scheduleId);
      if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });

      const dateStr = toDateInputValue(exam.examDate);
      const isCompleted = exam.status === "Completed" || (dateStr && dateStr < getTodayDateInput());
      if (!isCompleted) {
        return NextResponse.json(
          { error: "Mark the exam as Completed before entering marks." },
          { status: 400 }
        );
      }

      const incoming = Array.isArray(body.marksEntries)
        ? (body.marksEntries as IncomingMarkRow[])
        : [];
      if (incoming.length === 0) {
        return NextResponse.json(
          { error: "No student marks provided." },
          { status: 400 }
        );
      }

      const maxMarks = Number(exam.totalMarks || 100);
      const passingMarks = Number(exam.passingMarks ?? Math.ceil(maxMarks * 0.35));

      for (const row of incoming) {
        const status: ExamAttendanceStatus = row.status === "Absent" ? "Absent" : "Present";
        if (status === "Present") {
          const val = Number(row.marks);
          if (Number.isNaN(val) || val < 0 || val > maxMarks) {
            return NextResponse.json(
              { error: `Invalid marks (${row.marks}). All marks must be between 0 and ${maxMarks}.` },
              { status: 400 }
            );
          }
        }
      }

      const sevaks = (await Sevak.find({ talimBatch: exam.talimBatch })
        .select("ytkId rollNumber rollNo personal addresses")
        .lean()) as unknown as LeanSevak[];
      const sevakMap = new Map<string, LeanSevak>(sevaks.map((s) => [String(s._id), s]));

      const normalizedEntries: ExamMarkEntry[] = incoming.map((row) => {
        const sid = String(row.sevakId);
        const sevak = sevakMap.get(sid);
        const attendance: ExamAttendanceStatus = row.status === "Absent" ? "Absent" : "Present";
        const metrics = computeMarkMetrics({
          marks: Number(row.marks || 0),
          status: attendance,
          maxMarks,
          passingMarks,
          marksEntered: true,
        });

        return {
          sevakId: sid,
          ytkId: sevak?.ytkId || "",
          rollNo: sevak ? sevak.rollNumber ?? sevak.rollNo ?? 0 : 0,
          sevakName: sevak ? formatSevakName(sevak) : "Student",
          city: sevak ? formatSevakCity(sevak) : "",
          marks: metrics.marks,
          percentage: metrics.percentage,
          grade: metrics.grade,
          result: metrics.result,
          status: attendance,
          remark: String(row.remark || "").trim(),
        };
      });

      normalizedEntries.sort((a, b) => a.rollNo - b.rollNo);
      const summary = computeExamSummary(normalizedEntries, maxMarks, passingMarks, true);
      const actor = String(session.user?.name || session.user?.email || "Admin");
      const examTitle = resolveExamDisplayName({
        examName: exam.examName,
        examMaster: null,
      });

      exam.status = "Completed";
      if (!exam.completedAt) exam.completedAt = new Date();
      exam.marksSavedAt = new Date();
      exam.marksUpdatedBy = actor;
      exam.marksEntries = normalizedEntries as unknown as typeof exam.marksEntries;
      exam.summary = summary as unknown as typeof exam.summary;
      await exam.save();

      // Persist normalized student-level ExamMark rows for organized querying
      const bulkOps = normalizedEntries.map((entry) => ({
        updateOne: {
          filter: { examId: exam._id, sevakId: entry.sevakId },
          update: {
            $set: {
              examId: exam._id,
              talimBatch: exam.talimBatch,
              examName: examTitle,
              examDate: exam.examDate,
              sevakId: entry.sevakId,
              ytkId: entry.ytkId || "",
              rollNo: entry.rollNo,
              sevakName: entry.sevakName,
              maxMarks,
              passingMarks,
              marksObtained: entry.marks,
              percentage: entry.percentage,
              grade: entry.grade,
              status: entry.status,
              result: entry.result,
              remark: entry.remark || "",
              enteredBy: actor,
            },
          },
          upsert: true,
        },
      }));

      if (bulkOps.length > 0) {
        await ExamMark.bulkWrite(bulkOps);
      }

      await recordAuditLog({
        session,
        req,
        action: "UPDATE",
        module: "EXAMS",
        targetId: String(exam._id),
        targetLabel: examTitle,
        talimBatch: String(exam.talimBatch || ""),
        description: `Saved exam marks for "${examTitle}" (${normalizedEntries.length} students)`,
        metadata: { studentCount: normalizedEntries.length, averageMarks: summary.averageMarks },
      });

      return NextResponse.json({
        success: true,
        summary,
        marksEntries: normalizedEntries,
        marksSavedAt: exam.marksSavedAt,
      });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err: unknown) {
    console.error("POST /api/exam error:", err);
    const message = err instanceof Error ? err.message : "Failed to process exam request.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "Exam ID is required." }, { status: 400 });

    const exam = await ExamSchedule.findById(id);
    if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });

    const examName = String(body.examName ?? exam.examName ?? "").trim();
    const examDateStr = String(body.examDate || toDateInputValue(exam.examDate)).trim();
    const maxMarks = Number(body.maxMarks ?? body.totalMarks ?? exam.totalMarks);
    const passingMarks = Number(body.passingMarks ?? exam.passingMarks ?? 0);

    const validationErrors = validateExamPayload({
      examName,
      examDate: examDateStr,
      maxMarks,
      passingMarks,
    });
    if (Object.keys(validationErrors).length > 0) {
      return NextResponse.json(
        { error: Object.values(validationErrors)[0], fieldErrors: validationErrors },
        { status: 400 }
      );
    }

    const examDate = new Date(`${examDateStr}T00:00:00.000Z`);
    const beforeSnap = {
      examName: exam.examName,
      examDate: exam.examDate ? new Date(exam.examDate).toISOString().slice(0, 10) : "",
      totalMarks: exam.totalMarks,
      passingMarks: exam.passingMarks,
      remarks: exam.remarks || "",
    };
    const afterSnap = {
      examName,
      examDate: examDateStr,
      totalMarks: maxMarks,
      passingMarks,
      remarks: String(body.remarks ?? exam.remarks ?? "").trim(),
    };
    const changes = computeFieldChanges(beforeSnap, afterSnap);
    const diffSummary = formatFieldChangesSummary(changes);

    exam.examName = examName;
    exam.examDate = examDate;
    exam.totalMarks = maxMarks;
    exam.passingMarks = passingMarks;
    exam.remarks = afterSnap.remarks;
    if (body.examType !== undefined) {
      exam.examType = (body.examType as typeof exam.examType) || null;
    }

    if (examDateStr < getTodayDateInput() && exam.status !== "Completed") {
      exam.status = "Completed";
      exam.completedAt = new Date();
    }

    const marksEntered = Boolean(exam.marksSavedAt);
    const currentEntries = (exam.marksEntries as unknown as ExamMarkEntry[]) || [];
    const recalculated = currentEntries.map((entry) => {
      const m = computeMarkMetrics({
        marks: Number(entry.marks || 0),
        status: entry.status === "Absent" ? "Absent" : "Present",
        maxMarks,
        passingMarks,
        marksEntered,
      });
      return {
        ...entry,
        marks: m.marks,
        percentage: m.percentage,
        grade: m.grade,
        result: m.result,
      };
    });

    exam.marksEntries = recalculated as unknown as typeof exam.marksEntries;
    exam.summary = computeExamSummary(
      recalculated,
      maxMarks,
      passingMarks,
      marksEntered
    ) as unknown as typeof exam.summary;
    await exam.save();

    if (marksEntered && recalculated.length > 0) {
      await ExamMark.bulkWrite(
        recalculated.map((entry) => ({
          updateOne: {
            filter: { examId: exam._id, sevakId: entry.sevakId },
            update: {
              $set: {
                examName,
                examDate,
                maxMarks,
                passingMarks,
                marksObtained: entry.marks,
                percentage: entry.percentage,
                grade: entry.grade,
                result: entry.result,
              },
            },
          },
        }))
      );
    }

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "EXAMS",
      targetId: String(exam._id),
      targetLabel: examName || id,
      talimBatch: String(exam.talimBatch || ""),
      description: `Updated exam "${examName || id}"${diffSummary ? ` · ${diffSummary}` : ""}`,
      metadata: { changes },
    });

    return NextResponse.json({ success: true, exam });
  } catch (err: unknown) {
    console.error("PATCH /api/exam error:", err);
    const message = err instanceof Error ? err.message : "Failed to update exam.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required to delete exams." }, { status: 403 });
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const type = searchParams.get("type");

  if (!id) return NextResponse.json({ error: "Exam ID is required." }, { status: 400 });

  if (type === "master") {
    const disabled = await ExamMaster.findByIdAndUpdate(id, { isActive: false }).lean<{ examName?: string } | null>();
    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "EXAMS",
      targetId: id,
      targetLabel: disabled?.examName || id,
      description: `Disabled exam master "${disabled?.examName || id}"`,
      severity: "WARNING",
    });
  } else {
    const [deletedExam] = await Promise.all([
      ExamSchedule.findByIdAndDelete(id).lean<{ examName?: string; talimBatch?: string } | null>(),
      ExamMark.deleteMany({ examId: id }),
    ]);
    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "EXAMS",
      targetId: id,
      targetLabel: deletedExam?.examName || id,
      talimBatch: deletedExam?.talimBatch,
      description: `Deleted exam "${deletedExam?.examName || id}" and associated marks`,
      severity: "WARNING",
    });
  }

  return NextResponse.json({ success: true });
}
