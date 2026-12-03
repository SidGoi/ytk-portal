import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import {
  computeFieldChanges,
  formatFieldChangesSummary,
  recordAuditLog,
} from "@/lib/auditLogger";
import Sevak from "@/models/Sevak";
import SevakGrowth from "@/models/SevakGrowth";
import MasterItem from "@/models/MasterItem";
import { RoomAllocation, RoomAllocationHistory } from "@/models/RoomAllocation";
import Room from "@/models/Room";
import ClassroomLayout from "@/models/Classroom";
import GroupSession from "@/models/GroupSession";
import { ExamMark } from "@/models/Exam";

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid Sevak ID" }, { status: 400 });
  }
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode");

  const sevak = await Sevak.findById(id).lean<Record<string, unknown> | null>();
  if (!sevak) return NextResponse.json({ error: "Sevak not found" }, { status: 404 });

  if (mode !== "profile") {
    return NextResponse.json(sevak);
  }

  // Enrich with resolved Master Data names, allocations, exam results, and Groth evaluations
  const [masterDocs, roomAlloc, classrooms, groupSessions, examMarks, growthEntries] =
    await Promise.all([
    MasterItem.find({})
      .select("categoryKey category items")
      .lean<
        Array<{
          categoryKey?: string;
          category?: string;
          items?: Array<{ _id: unknown; name?: string }>;
        }>
      >(),
    RoomAllocation.findOne({ sevakId: id }).lean<{
      roomId?: unknown;
      roomNumber?: string;
      sleepingType?: string;
      allocationType?: string;
      allocatedAt?: Date;
    } | null>(),
    ClassroomLayout.find({ "seats.assignedSevakId": id })
      .select("name talimBatch seats")
      .lean<
        Array<{
          name?: string;
          talimBatch?: string;
          seats?: Array<{
            seatId?: string;
            rowLabel?: string;
            assignedSevakId?: unknown;
            assignedRollNo?: number | null;
          }>;
        }>
      >(),
    GroupSession.find({ "groups.members.sevakId": id })
      .select("groupBaseName talimBatch groups")
      .lean<
        Array<{
          groupBaseName?: string;
          talimBatch?: string;
          groups?: Array<{
            groupNumber?: number;
            groupTitle?: string;
            isActive?: boolean;
            members?: Array<{ sevakId?: unknown }>;
          }>;
        }>
      >(),
    ExamMark.find({ sevakId: id })
      .sort({ examDate: -1 })
      .select("examName examDate maxMarks passingMarks marksObtained percentage grade result status")
      .lean<
        Array<{
          examName?: string;
          examDate?: Date;
          maxMarks?: number;
          passingMarks?: number;
          marksObtained?: number;
          percentage?: number;
          grade?: string;
          result?: string;
          status?: string;
        }>
      >(),
    SevakGrowth.find({ sevakId: id })
      .sort({ eventDate: -1, createdAt: -1 })
      .lean(),
  ]);

  const masterById = new Map<string, string>();
  for (const doc of masterDocs) {
    for (const item of doc.items || []) {
      if (item._id && item.name) {
        masterById.set(String(item._id), String(item.name).trim());
      }
    }
  }

  const resolveMaster = (val: unknown): string => {
    if (!val) return "";
    if (typeof val === "object") {
      const obj = val as { _id?: unknown; name?: unknown };
      if (obj.name) return String(obj.name).trim();
      if (obj._id) return masterById.get(String(obj._id)) || "";
      return "";
    }
    const str = String(val).trim();
    if (!str) return "";
    if (OBJECT_ID_RE.test(str) || mongoose.Types.ObjectId.isValid(str)) {
      return masterById.get(str) || "";
    }
    return str;
  };

  let roomDetails: {
    roomNumber: string;
    floor: string;
    side: string;
    sleepingType: string;
    allocationType: string;
  } | null = null;

  if (roomAlloc) {
    const roomDoc = roomAlloc.roomId
      ? await Room.findById(roomAlloc.roomId)
          .select("roomNumber floor side")
          .lean<{ roomNumber?: string; floor?: string; side?: string } | null>()
      : null;
    roomDetails = {
      roomNumber: roomDoc?.roomNumber || roomAlloc.roomNumber || "",
      floor: roomDoc?.floor || "",
      side: roomDoc?.side || "",
      sleepingType: roomAlloc.sleepingType || "",
      allocationType: roomAlloc.allocationType || "",
    };
  }

  const seatAssignments: Array<{ classroomName: string; seatId: string; rowLabel: string }> = [];
  for (const cls of classrooms) {
    for (const seat of cls.seats || []) {
      if (seat.assignedSevakId && String(seat.assignedSevakId) === id) {
        seatAssignments.push({
          classroomName: cls.name || "Classroom",
          seatId: seat.seatId || "",
          rowLabel: seat.rowLabel || "",
        });
      }
    }
  }

  const groupAssignments: Array<{
    sessionName: string;
    groupTitle: string;
    groupNumber: number;
    isActive: boolean;
  }> = [];
  for (const gs of groupSessions) {
    for (const grp of gs.groups || []) {
      if (
        (grp.members || []).some(
          (m: { sevakId?: unknown }) => m.sevakId && String(m.sevakId) === id
        )
      ) {
        groupAssignments.push({
          sessionName: gs.groupBaseName || "Group Session",
          groupTitle: grp.groupTitle || `Group ${grp.groupNumber || ""}`,
          groupNumber: Number(grp.groupNumber || 0),
          isActive: grp.isActive !== false,
        });
      }
    }
  }

  const personal = (sevak.personal || {}) as Record<string, unknown>;
  const addresses = (sevak.addresses || {}) as Record<string, unknown>;
  const currentAddr = (addresses.current || {}) as Record<string, unknown>;
  const employments = Array.isArray(sevak.employments)
    ? (sevak.employments as Array<Record<string, unknown>>)
    : [];
  const satsang = (sevak.satsang || {}) as Record<string, unknown>;
  const other = (sevak.other || {}) as Record<string, unknown>;

  const resolvedProfile = {
    caste: resolveMaster(personal.caste),
    category: resolveMaster(personal.category),
    bloodGroup: resolveMaster(personal.bloodGroup),
    currentKshetra: resolveMaster(currentAddr.kshetra),
    talimKshetra: resolveMaster(addresses.talimKshetra),
    submittedFromKshetra: resolveMaster(addresses.submittedFromKshetra),
    cityVillage: resolveMaster(currentAddr.cityVillage),
    cityArea: resolveMaster(currentAddr.cityArea),
    preferredLanguage: resolveMaster(other.preferredLanguage),
    employments: employments.map((e) => ({
      ...e,
      specializationName: resolveMaster(e.specialization),
    })),
    chhatralayas: Array.isArray(satsang.chhatralayas)
      ? (satsang.chhatralayas as Array<Record<string, unknown>>).map((c) => ({
          ...c,
          resolvedName: resolveMaster(c.name),
        }))
      : [],
    vidyamandirs: Array.isArray(satsang.vidyamandirs)
      ? (satsang.vidyamandirs as Array<Record<string, unknown>>).map((v) => ({
          ...v,
          resolvedName: resolveMaster(v.name),
        }))
      : [],
    registeredKaryakar: Array.isArray(satsang.registeredKaryakar)
      ? (satsang.registeredKaryakar as Array<Record<string, unknown>>).map((rk) => ({
          ...rk,
          activityName: resolveMaster(rk.activity),
          designationName: resolveMaster(rk.designation),
        }))
      : [],
    achievements: Array.isArray(other.achievements)
      ? (other.achievements as Array<Record<string, unknown>>).map((a) => ({
          ...a,
          categoryName: resolveMaster(a.category),
        }))
      : [],
    languageProficiency: Array.isArray(other.languageProficiency)
      ? (other.languageProficiency as Array<Record<string, unknown>>).map((lp) => ({
          ...lp,
          languageName: resolveMaster(lp.language),
        }))
      : [],
  };

  return NextResponse.json({
    ...sevak,
    resolvedProfile,
    growthEntries,
    allocations: {
      room: roomDetails,
      seats: seatAssignments,
      groups: groupAssignments,
    },
    examResults: examMarks.map(
      (m: {
        examName?: string;
        examDate?: Date;
        maxMarks?: number;
        passingMarks?: number;
        marksObtained?: number;
        percentage?: number;
        grade?: string;
        result?: string;
        status?: string;
      }) => ({
        examName: m.examName || "",
        examDate: m.examDate ? new Date(m.examDate).toISOString().slice(0, 10) : "",
        maxMarks: Number(m.maxMarks || 0),
        passingMarks: Number(m.passingMarks || 0),
        marksObtained: Number(m.marksObtained || 0),
        percentage: Number(m.percentage || 0),
        grade: m.grade || "-",
        result: m.result || "Pending",
        status: m.status || "Present",
      })
    ),
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const { id } = await params;
    const body = await req.json();

    // Prevent overwriting immutable identifiers unless intentionally passed
    delete body._id;
    delete body.ytkId;
    delete body.createdAt;
    delete body.updatedAt;

    if (body.addresses) {
      if (body.addresses.isPermanentSameAsCurrent) {
        body.addresses.permanent = { ...body.addresses.current };
      }
      if (body.addresses.isTalimSameAsCurrent) {
        body.addresses.talim = { ...body.addresses.current };
      }
    }

    const existing = await Sevak.findById(id).lean<Record<string, unknown> | null>();
    if (!existing) return NextResponse.json({ error: "Sevak not found" }, { status: 404 });

    const adminName = String(session.user?.name || session.user?.email || "Admin");
    const wasInactive = Boolean(existing.isPermanentlyInactive);
    let markingInactive = false;
    let restoringActive = false;

    if (typeof body.isPermanentlyInactive === "boolean") {
      if (body.isPermanentlyInactive && !wasInactive) {
        markingInactive = true;
        body.inactivatedAt = new Date();
        body.inactiveReason = String(body.inactiveReason || "").trim();
        body.inactivatedBy = adminName;
      } else if (!body.isPermanentlyInactive && wasInactive) {
        restoringActive = true;
        body.inactivatedAt = null;
        body.inactiveReason = "";
        body.inactivatedBy = "";
      }
    }

    const changes = computeFieldChanges(existing, body as Record<string, unknown>);
    const updated = await Sevak.findByIdAndUpdate(id, { $set: body }, { new: true });
    if (!updated) return NextResponse.json({ error: "Sevak not found" }, { status: 404 });

    let releasedRoom = "";
    let releasedSeatsCount = 0;

    if (markingInactive) {
      // Release current room allocation & active room leadership while keeping historical logs intact
      const releasedAlloc = await RoomAllocation.findOneAndDelete({ sevakId: id }).lean<{
        roomNumber?: string;
        sleepingType?: string;
        talimBatch?: string;
      } | null>();
      if (releasedAlloc) {
        releasedRoom = String(releasedAlloc.roomNumber || "");
        await Promise.all([
          Room.updateMany(
            { "activeLeader.sevakId": id },
            { $set: { activeLeader: null } }
          ),
          RoomAllocationHistory.create({
            sevakId: id,
            talimBatch: String(releasedAlloc.talimBatch || existing.talimBatch || ""),
            previousRoom: releasedRoom,
            previousSleepingType: String(releasedAlloc.sleepingType || ""),
            newRoom: "Left Program (Permanently Inactive)",
            newSleepingType: "-",
            criteriaUsed: [],
            updatedBy: adminName,
          }),
        ]);
      }

      // Release assigned classroom seats so the room/hall layout immediately frees them
      const seatDocs = await ClassroomLayout.find({ "seats.assignedSevakId": id });
      for (const cls of seatDocs) {
        let changed = false;
        for (const seat of cls.seats || []) {
          if (seat.assignedSevakId && String(seat.assignedSevakId) === id) {
            changed = true;
            releasedSeatsCount += 1;
            seat.assignedSevakId = null;
            seat.assignedRollNo = null;
            seat.isPinned = false;
          }
        }
        if (changed) {
          cls.history.push({
            action: `Vacated seat after Sevak marked Permanently Inactive`,
            updatedBy: adminName,
          });
          await cls.save();
        }
      }
    }

    const uRecord = updated as unknown as {
      _id: unknown;
      ytkId?: string;
      rollNumber?: number;
      talimBatch?: string;
      personal?: { firstName?: string; lastName?: string };
    };
    const uName = [uRecord.personal?.firstName, uRecord.personal?.lastName]
      .filter(Boolean)
      .join(" ");
    const diffSummary = formatFieldChangesSummary(changes);
    const auditDescription = markingInactive
      ? `Marked Sevak ${uRecord.ytkId || id}${uName ? ` - ${uName}` : ""} as Permanently Inactive${
          body.inactiveReason ? ` (${String(body.inactiveReason)})` : ""
        }${releasedRoom ? ` · Vacated Room ${releasedRoom}` : ""}${
          releasedSeatsCount ? ` · Released ${releasedSeatsCount} seat(s)` : ""
        }`
      : restoringActive
      ? `Restored Sevak ${uRecord.ytkId || id}${uName ? ` - ${uName}` : ""} back to Active status`
      : `Updated Sevak ${uRecord.ytkId || id}${uName ? ` - ${uName}` : ""}${
          diffSummary ? ` · ${diffSummary}` : ""
        }`;

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "SEVAKS",
      targetId: String(uRecord._id),
      targetLabel: uRecord.ytkId
        ? `${uRecord.ytkId}${uName ? ` (${uName})` : ""}`
        : id,
      talimBatch: uRecord.talimBatch,
      description: auditDescription,
      severity: markingInactive ? "WARNING" : "INFO",
      metadata: {
        changes,
        updatedFields: Object.keys(body || {}),
        ...(markingInactive ? { releasedRoom, releasedSeatsCount } : {}),
      },
    });

    const responseObj = updated.toObject() as Record<string, unknown>;
    return NextResponse.json({
      ...responseObj,
      releasedRoom,
      releasedSeatsCount,
    });
  } catch (err: unknown) {
    console.error("PATCH /api/sevaks/[id] error:", err);
    const mongoErr = err as { code?: number; message?: string };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: "A Sevak with this Roll Number already exists in this Talim Batch." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: mongoErr?.message || "Failed to update Sevak record." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required to delete Sevaks" }, { status: 403 });
  }

  await connectDB();
  const { id } = await params;
  const deleted = await Sevak.findByIdAndDelete(id).lean<{
    _id: unknown;
    ytkId?: string;
    rollNumber?: number;
    talimBatch?: string;
    personal?: { firstName?: string; lastName?: string };
  } | null>();

  if (deleted) {
    const dName = [deleted.personal?.firstName, deleted.personal?.lastName]
      .filter(Boolean)
      .join(" ");
    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "SEVAKS",
      targetId: String(deleted._id),
      targetLabel: deleted.ytkId
        ? `${deleted.ytkId}${dName ? ` (${dName})` : ""}`
        : id,
      talimBatch: deleted.talimBatch,
      description: `Deleted Sevak ${deleted.ytkId || id}${dName ? ` - ${dName}` : ""} (Roll #${deleted.rollNumber ?? "-"})`,
      severity: "WARNING",
    });
  }
  return NextResponse.json({ success: true });
}