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

export async function GET() {
  await connectDB();
  const sessions = await GroupSession.find()
    .populate("talimBatch", "name")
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
    const [groupCatDoc, sevaks, roomAllocs, layouts, exams, pastSessions] = await Promise.all([
      MasterItem.findOne({ "items._id": body.groupNameMaster }).lean(),
      Sevak.find({ talimBatch: body.talimBatch, status: { $ne: "Not Complete" } })
        .populate("addresses.current.cityVillage", "name")
        .populate("addresses.talimKshetra", "name")
        .populate("other.preferredLanguage", "name")
        .lean(),
      RoomAllocation.find().lean(),
      ClassroomLayout.find({ talimBatch: body.talimBatch }).lean(),
      ExamSchedule.find({ talimBatch: body.talimBatch }).lean(),
      GroupSession.find({ talimBatch: body.talimBatch }).lean(),
    ]);

    const groupMaster = (
      (groupCatDoc as { items?: Array<{ _id: unknown; name: string }> } | null)?.items || []
    ).find((it) => String(it._id) === String(body.groupNameMaster));

    if (!groupMaster) return NextResponse.json({ error: "Select a valid Group Name" }, { status: 400 });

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
      const seatInfo = seatByRoll.get(sv.rollNo);
      return {
        sevakId: sv._id,
        rollNo: sv.rollNo,
        ytkId: sv.ytkId,
        fullName: `${sv.personal.firstName} ${sv.personal.lastName}`.trim(),
        city: sv.addresses?.current?.cityVillage?.name || "",
        kshetra: sv.addresses?.talimKshetra?.name || "",
        roomNumber: roomBySevak.get(sv._id.toString()) || "",
        seatId: seatInfo?.seatId || "",
        seatRow: seatInfo?.rowLabel || "",
        preferredLanguage: sv.other?.preferredLanguage?.name || "",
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
      talimBatch: body.talimBatch,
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