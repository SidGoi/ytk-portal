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
import { recordAuditLog } from "@/lib/auditLogger";

export async function GET(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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
    const batchCode = String(body.talimBatch || "").trim().toUpperCase();
    if (!batchCode) {
      return NextResponse.json(
        { error: "Select an active Talim Batch from the top bar" },
        { status: 400 }
      );
    }

    const [
      groupCatDoc,
      sevaks,
      roomAllocs,
      layouts,
      exams,
      pastSessions,
      kshetraCatDoc,
      langCatDoc,
    ] = await Promise.all([
      MasterItem.findOne({ "items._id": body.groupNameMaster }).lean(),
      Sevak.find({
        talimBatch: batchCode,
        status: { $ne: "Not Complete" },
        isPermanentlyInactive: { $ne: true },
      }).lean(),
      RoomAllocation.find().lean(),
      ClassroomLayout.find({ talimBatch: batchCode }).lean(),
      ExamSchedule.find({ talimBatch: batchCode }).lean(),
      GroupSession.find({ talimBatch: batchCode }).lean(),
      MasterItem.findOne({ $or: [{ categoryKey: "KSHETRA" }, { category: "KSHETRA" }] })
        .select("items")
        .lean(),
      MasterItem.findOne({
        $or: [{ categoryKey: "PREFERRED_LANGUAGE" }, { category: "PREFERRED_LANGUAGE" }],
      })
        .select("items")
        .lean(),
    ]);

    const kshetraItems =
      (kshetraCatDoc as { items?: Array<{ _id: unknown; name: string }> } | null)?.items || [];
    const langItems =
      (langCatDoc as { items?: Array<{ _id: unknown; name: string }> } | null)?.items || [];

    const groupMaster = (
      (groupCatDoc as { items?: Array<{ _id: unknown; name: string }> } | null)?.items || []
    ).find((it) => String(it._id) === String(body.groupNameMaster));

    if (!groupMaster) return NextResponse.json({ error: "Select a valid Group Name" }, { status: 400 });

    const kshetraMap = new Map(kshetraItems.map((k) => [String(k._id), k.name]));
    const langMap = new Map(langItems.map((l) => [String(l._id), l.name]));

    // Map room, seat, marks & historical groupmates per Sevak
    const roomBySevak = new Map<string, string>(
      (roomAllocs as unknown as Array<{ sevakId: unknown; roomNumber: string }>).map((r) => [
        String(r.sevakId),
        r.roomNumber,
      ])
    );

    const seatByRoll = new Map<number, { seatId: string; rowLabel: string }>();
    for (const lay of layouts as unknown as Array<{
      seats?: Array<{ assignedRollNo?: number; seatId: string; rowLabel: string }>;
    }>) {
      for (const s of lay.seats || []) {
        if (s.assignedRollNo) seatByRoll.set(s.assignedRollNo, { seatId: s.seatId, rowLabel: s.rowLabel });
      }
    }

    const marksTotals = new Map<string, { sum: number; cnt: number }>();
    for (const ex of exams as unknown as Array<{
      marksEntries?: Array<{ sevakId: unknown; marks: number }>;
    }>) {
      for (const m of ex.marksEntries || []) {
        const sid = String(m.sevakId);
        const cur = marksTotals.get(sid) || { sum: 0, cnt: 0 };
        cur.sum += m.marks;
        cur.cnt += 1;
        marksTotals.set(sid, cur);
      }
    }

    const pastGroupmatesMap = new Map<number, Set<number>>();
    for (const ps of pastSessions as unknown as Array<{
      groups?: Array<{ members?: Array<{ rollNo: number }> }>;
    }>) {
      for (const g of ps.groups || []) {
        for (const m1 of g.members || []) {
          if (!pastGroupmatesMap.has(m1.rollNo)) pastGroupmatesMap.set(m1.rollNo, new Set());
          for (const m2 of g.members || []) {
            if (m1.rollNo !== m2.rollNo) pastGroupmatesMap.get(m1.rollNo)!.add(m2.rollNo);
          }
        }
      }
    }

    type NamedOrStr = string | { name?: string } | null | undefined;
    const enrichedSevaks = (
      sevaks as unknown as Array<{
        _id: unknown;
        rollNumber?: number;
        rollNo?: number;
        ytkId?: string;
        personal?: { firstName?: string; lastName?: string };
        addresses?: {
          current?: { cityVillage?: NamedOrStr; mandir?: string };
          talimKshetra?: NamedOrStr;
        };
        other?: { preferredLanguage?: NamedOrStr };
        satsang?: { chhatralayas?: Array<{ name?: unknown }> };
      }>
    ).map((sv) => {
      const mStat = marksTotals.get(String(sv._id));
      const rollVal = sv.rollNumber ?? sv.rollNo ?? 0;
      const seatInfo = seatByRoll.get(rollVal);
      const cityVal = sv.addresses?.current?.cityVillage;
      const kshetraVal = sv.addresses?.talimKshetra;
      const langVal = sv.other?.preferredLanguage;
      return {
        sevakId: String(sv._id),
        rollNo: rollVal,
        ytkId: sv.ytkId || "",
        fullName: `${sv.personal?.firstName || ""} ${sv.personal?.lastName || ""}`.trim(),
        city: typeof cityVal === "string" ? cityVal : cityVal?.name || "",
        kshetra:
          typeof kshetraVal === "object" && kshetraVal !== null
            ? kshetraVal.name || ""
            : kshetraMap.get(String(kshetraVal || "")) || String(kshetraVal || ""),
        roomNumber: roomBySevak.get(String(sv._id)) || "",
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

    await recordAuditLog({
      session,
      req,
      action: "CREATE",
      module: "GROUPS",
      targetId: String(created._id),
      targetLabel: `${groupMaster.name} (${groups.length} groups)`,
      talimBatch: batchCode,
      description: `Generated group allocation "${groupMaster.name}" with ${groups.length} group(s) for Batch ${batchCode}`,
      metadata: { groupCount: groups.length, maxMembersPerGroup: Number(body.maxMembersPerGroup) },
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

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "GROUPS",
      targetId: String(doc._id),
      targetLabel: String(doc.groupBaseName || body.sessionId),
      talimBatch: typeof doc.talimBatch === "string" ? doc.talimBatch : undefined,
      description: body.auditMessage || `Updated group session ${doc.groupBaseName || body.sessionId}`,
    });

    return NextResponse.json(doc);
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ error: "Session ID is required." }, { status: 400 });
  }

  const deleted = await GroupSession.findByIdAndDelete(id);
  if (!deleted) {
    return NextResponse.json({ error: "Group session not found." }, { status: 404 });
  }

  await recordAuditLog({
    session,
    req,
    action: "DELETE",
    module: "GROUPS",
    targetId: String(deleted._id),
    targetLabel: String(deleted.groupBaseName || id),
    talimBatch: typeof deleted.talimBatch === "string" ? deleted.talimBatch : undefined,
    description: `Deleted group allocation session "${deleted.groupBaseName || id}"`,
    severity: "WARNING",
  });

  return NextResponse.json({ success: true });
}