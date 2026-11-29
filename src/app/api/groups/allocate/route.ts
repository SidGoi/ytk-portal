import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import GroupSession from "@/models/GroupSession";
import Sevak from "@/models/Sevak";
import MasterItem from "@/models/MasterItem";
import { RoomAllocation } from "@/models/RoomAllocation";
import ClassroomLayout from "@/models/Classroom";
import { ExamSchedule } from "@/models/Exam";
import { runGroupAllocationEngine } from "@/lib/engines/groupAllocator";

export async function GET(req: Request) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const batch = (searchParams.get("batch") || "").trim();
  const filter = batch ? { talimBatch: batch } : {};
  const sessions = await GroupSession.find(filter)
    .populate("groupNameMaster", "name")
    .sort({ createdAt: -1 })
    .lean();
  return NextResponse.json(sessions);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await req.json();
  const adminName = session.user?.name || "Admin";

  // 1. GENERATE NEW GROUP ALLOCATION SESSION
  if (body.action === "GENERATE") {
<<<<<<< HEAD
    const [groupCatDoc, sevaks, roomAllocs, layouts, exams, pastSessions] = await Promise.all([
      MasterItem.findOne({ "items._id": body.groupNameMaster }).lean(),
      Sevak.find({ talimBatch: body.talimBatch, status: { $ne: "Not Complete" } })
        .populate("addresses.current.cityVillage", "name")
        .populate("addresses.talimKshetra", "name")
        .populate("other.preferredLanguage", "name")
        .lean(),
=======
    const batchCode = String(body.talimBatch || "").trim().toUpperCase();
    if (!batchCode) {
      return NextResponse.json({ error: "Select an active Talim Batch from the top bar" }, { status: 400 });
    }

    const [groupMaster, sevaks, roomAllocs, layouts, exams, pastSessions, kshetraItems, langItems] = await Promise.all([
      MasterItem.findById(body.groupNameMaster),
      Sevak.find({ talimBatch: batchCode, status: { $ne: "Not Complete" } }).lean(),
>>>>>>> abae1a511e0daf7aacbfc5d4a9b1fc04218cbe43
      RoomAllocation.find().lean(),
      ClassroomLayout.find({ talimBatch: batchCode }).lean(),
      ExamSchedule.find({ talimBatch: batchCode }).lean(),
      GroupSession.find({ talimBatch: batchCode }).lean(),
      MasterItem.find({ category: "KSHETRA" }).select("name").lean(),
      MasterItem.find({ category: "PREFERRED_LANGUAGE" }).select("name").lean(),
    ]);

    const groupMaster = (
      (groupCatDoc as { items?: Array<{ _id: unknown; name: string }> } | null)?.items || []
    ).find((it) => String(it._id) === String(body.groupNameMaster));

    if (!groupMaster) return NextResponse.json({ error: "Select a valid Group Name" }, { status: 400 });

    const kshetraMap = new Map((kshetraItems as any[]).map((k) => [String(k._id), k.name]));
    const langMap = new Map((langItems as any[]).map((l) => [String(l._id), l.name]));

    // Map room, seat, marks & historical groupmates per Sevak
    const roomBySevak = new Map<string, string>(
      (roomAllocs as any[]).map((r) => [r.sevakId.toString(), r.roomNumber])
    );

    const seatByRoll = new Map<number, { seatId: string; rowLabel: string }>();
    for (const lay of layouts as any[]) {
      for (const s of lay.seats || []) {
        if (s.assignedRollNo) seatByRoll.set(s.assignedRollNo, { seatId: s.seatId, rowLabel: s.rowLabel });
      }
    }

    const marksTotals = new Map<string, { sum: number; cnt: number }>();
    for (const ex of exams as any[]) {
      for (const m of ex.marksEntries || []) {
        const sid = m.sevakId.toString();
        const cur = marksTotals.get(sid) || { sum: 0, cnt: 0 };
        cur.sum += m.marks;
        cur.cnt += 1;
        marksTotals.set(sid, cur);
      }
    }

    const pastGroupmatesMap = new Map<number, Set<number>>();
    for (const ps of pastSessions as any[]) {
      for (const g of ps.groups || []) {
        for (const m1 of g.members || []) {
          if (!pastGroupmatesMap.has(m1.rollNo)) pastGroupmatesMap.set(m1.rollNo, new Set());
          for (const m2 of g.members || []) {
            if (m1.rollNo !== m2.rollNo) pastGroupmatesMap.get(m1.rollNo)!.add(m2.rollNo);
          }
        }
      }
    }

    const enrichedSevaks = (sevaks as any[]).map((sv) => {
      const mStat = marksTotals.get(sv._id.toString());
      const rollVal = sv.rollNumber ?? sv.rollNo ?? 0;
      const seatInfo = seatByRoll.get(rollVal);
      const cityVal = sv.addresses?.current?.cityVillage;
      const kshetraVal = sv.addresses?.talimKshetra;
      const langVal = sv.other?.preferredLanguage;
      return {
        sevakId: sv._id,
        rollNo: rollVal,
        ytkId: sv.ytkId,
        fullName: `${sv.personal?.firstName || ""} ${sv.personal?.lastName || ""}`.trim(),
        city: typeof cityVal === "string" ? cityVal : cityVal?.name || "",
        kshetra:
          typeof kshetraVal === "object" && kshetraVal !== null
            ? kshetraVal.name || ""
            : kshetraMap.get(String(kshetraVal || "")) || String(kshetraVal || ""),
        roomNumber: roomBySevak.get(sv._id.toString()) || "",
        seatId: seatInfo?.seatId || "",
        seatRow: seatInfo?.rowLabel || "",
        preferredLanguage:
          typeof langVal === "object" && langVal !== null
            ? langVal.name || ""
            : langMap.get(String(langVal || "")) || String(langVal || ""),
        raviSabha: sv.addresses?.current?.mandir || "",
        chhatralaya: sv.satsang?.chhatralayas?.[0]?.name?.toString() || "",
        avgMarks: mStat ? mStat.sum / mStat.cnt : 50,
      };
    });

    const groups = runGroupAllocationEngine({
      sevaks: enrichedSevaks,
      groupBaseName: groupMaster.name,
      maxMembersPerGroup: Number(body.maxMembersPerGroup),
      negativeConstraints: body.negativeConstraints || [],
      criteria: body.criteriaConfig,
      pastGroupmatesMap,
    });

    const created = await GroupSession.create({
      talimBatch: batchCode,
      groupNameMaster: body.groupNameMaster,
      groupBaseName: groupMaster.name,
      maxMembersPerGroup: Number(body.maxMembersPerGroup),
      generatedAt: body.generatedAt ? new Date(body.generatedAt) : new Date(),
      negativeConstraints: body.negativeConstraints || [],
      criteriaConfig: body.criteriaConfig,
      groups,
      auditLog: [{ action: `Generated ${groups.length} groups`, performedBy: adminName }],
    });

    return NextResponse.json(created, { status: 201 });
  }

  // 2. SAVE POST-GENERATION EDITS OR DEACTIVATION TRANSITIONS
  if (body.action === "UPDATE_SESSION") {
    const doc = await GroupSession.findById(body.sessionId);
    if (!doc) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    doc.groups = body.groups;
    doc.auditLog.push({
      action: body.auditMessage || "Updated group members / active states",
      performedBy: adminName,
    });
    await doc.save();
    return NextResponse.json(doc);
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}