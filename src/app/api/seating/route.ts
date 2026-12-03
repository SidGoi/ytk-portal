import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import ClassroomLayout from "@/models/Classroom";
import Sevak from "@/models/Sevak";
import { ExamSchedule } from "@/models/Exam";
import {
  buildSeatsFromRows,
  runAutoSeatingAllocation,
  type AllocatableSevak,
  type RowConfig,
  type SeatSlot,
} from "@/lib/engines/seatingAllocator";
import { recordAuditLog } from "@/lib/auditLogger";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeRows(rawRows: unknown, sectionsCount: number): RowConfig[] {
  if (!Array.isArray(rawRows)) return [];
  return rawRows
    .map((r, idx) => {
      const row = r as { rowLabel?: unknown; sectionCounts?: unknown };
      const label =
        String(row.rowLabel || String.fromCharCode(65 + idx))
          .trim()
          .toUpperCase() || String.fromCharCode(65 + idx);
      const rawCounts = Array.isArray(row.sectionCounts) ? row.sectionCounts : [];
      const sectionCounts = Array.from({ length: sectionsCount }, (_, secIdx) => {
        const val = Number(rawCounts[secIdx] ?? 4);
        return Math.max(1, Math.min(20, Number.isNaN(val) ? 4 : Math.floor(val)));
      });
      return { rowLabel: label, sectionCounts };
    })
    .filter((r) => r.sectionCounts.length > 0);
}

function normalizeSeatsInput(rawSeats: unknown): SeatSlot[] {
  if (!Array.isArray(rawSeats)) return [];
  return rawSeats.map((s) => {
    const rec = s as Partial<SeatSlot> & { assignedSevakId?: unknown };
    const status =
      rec.status === "Reserved" || rec.status === "Blocked" ? rec.status : "Available";
    return {
      seatId: String(rec.seatId || ""),
      rowLabel: String(rec.rowLabel || ""),
      rowIndex: Number(rec.rowIndex || 0),
      sectionIndex: Number(rec.sectionIndex || 0),
      seatIndexInRow: Number(rec.seatIndexInRow || 0),
      status,
      isPinned: Boolean(rec.isPinned),
      assignedRollNo:
        status === "Available" && rec.assignedRollNo !== null && rec.assignedRollNo !== undefined
          ? Number(rec.assignedRollNo)
          : null,
      assignedSevakId:
        status === "Available" && rec.assignedSevakId ? String(rec.assignedSevakId) : null,
    };
  });
}

function normalizeRestrictions(raw: unknown): number[][] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((grp) =>
      Array.isArray(grp)
        ? Array.from(
            new Set(
              grp
                .map((n) => Number(n))
                .filter((n) => !Number.isNaN(n) && Number.isInteger(n) && n > 0)
            )
          )
        : []
    )
    .filter((grp) => grp.length >= 2);
}

function formatSeatingApiError(err: unknown, fallback: string) {
  const msg = err instanceof Error ? err.message : fallback;
  if (/ETIMEDOUT|ECONNRESET|MongoServerSelectionError|MongoNetworkTimeoutError/i.test(msg)) {
    return NextResponse.json(
      { error: "Database connection timed out. Please check internet / MongoDB Atlas network access and retry." },
      { status: 503 }
    );
  }
  return NextResponse.json({ error: msg }, { status: 500 });
}

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const { searchParams } = new URL(req.url);
    const batch = (searchParams.get("batch") || "").trim().toUpperCase();
    const filter = batch ? { talimBatch: batch } : {};
    const layouts = await ClassroomLayout.find(filter).sort({ createdAt: -1 }).lean();
    return NextResponse.json(layouts);
  } catch (err: unknown) {
    console.error("GET /api/seating error:", err);
    return formatSeatingApiError(err, "Failed to load seating layouts.");
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const adminName = String(session.user?.name || session.user?.email || "Admin");

    // 1. Create New Classroom Map with Automatic Alphanumeric Seat Tagging (A1, A2, B1...)
    if (action === "CREATE_MAP") {
      const name = String(body.name || "").trim();
      const talimBatch = String(body.talimBatch || "").trim().toUpperCase();
      const sectionsCount = Math.max(1, Math.min(6, Number(body.sectionsCount || 2)));
      const rows = sanitizeRows(body.rows, sectionsCount);
      const notes = String(body.notes || "").trim();

      if (!name || name.length < 2) {
        return NextResponse.json(
          { error: "Classroom / Hall name must be at least 2 characters." },
          { status: 400 }
        );
      }
      if (!talimBatch) {
        return NextResponse.json(
          { error: "Please select a Talim Batch from the top bar." },
          { status: 400 }
        );
      }
      if (rows.length === 0) {
        return NextResponse.json(
          { error: "At least one row is required." },
          { status: 400 }
        );
      }

      const duplicate = await ClassroomLayout.findOne({
        talimBatch,
        name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
      }).lean();
      if (duplicate) {
        return NextResponse.json(
          { error: `Classroom "${name}" already exists in Batch ${talimBatch}.` },
          { status: 400 }
        );
      }

      const seats = buildSeatsFromRows(rows);
      const created = await ClassroomLayout.create({
        name,
        talimBatch,
        notes,
        sectionsCount,
        rows,
        seats,
        negativeRestrictions: [],
        history: [{ action: `Created classroom map (${seats.length} seats)`, updatedBy: adminName }],
      });

      await recordAuditLog({
        session,
        req,
        action: "CREATE",
        module: "SEATING",
        targetId: String(created._id),
        targetLabel: name,
        talimBatch,
        description: `Created classroom seating layout "${name}" (${seats.length} seats) in Batch ${talimBatch}`,
      });

      return NextResponse.json(created, { status: 201 });
    }

    // 2. Run Auto Allocation
    if (action === "AUTO_ALLOCATE") {
      const layoutId = String(body.layoutId || "").trim();
      const layout = await ClassroomLayout.findById(layoutId);
      if (!layout) return NextResponse.json({ error: "Layout not found." }, { status: 404 });

      const [sevaks, exams] = await Promise.all([
        Sevak.find({
          talimBatch: layout.talimBatch,
          status: { $ne: "Not Complete" },
          isPermanentlyInactive: { $ne: true },
        }).lean(),
        ExamSchedule.find({ talimBatch: layout.talimBatch }).lean(),
      ]);

      const normalizedSevaks: AllocatableSevak[] = (
        sevaks as unknown as Array<
          Omit<AllocatableSevak, "rollNo" | "_id"> & {
            _id: unknown;
            rollNumber?: number;
            rollNo?: number;
          }
        >
      ).map((sv) => ({
        ...sv,
        _id: String(sv._id),
        rollNo: Number(sv.rollNumber ?? sv.rollNo ?? 0),
      }));

      // Compute average exam marks per Sevak
      const marksSum: Record<string, { total: number; count: number }> = {};
      for (const ex of exams as unknown as Array<{
        marksEntries?: Array<{ sevakId: unknown; marks: number; status?: string }>;
      }>) {
        for (const m of ex.marksEntries || []) {
          if (m.status === "Absent") continue;
          const sid = String(m.sevakId);
          if (!marksSum[sid]) marksSum[sid] = { total: 0, count: 0 };
          marksSum[sid].total += Number(m.marks || 0);
          marksSum[sid].count += 1;
        }
      }
      const marksAverageMap: Record<string, number> = {};
      for (const [sid, val] of Object.entries(marksSum)) {
        marksAverageMap[sid] = val.total / val.count;
      }

      const incomingSeats = body.seats
        ? normalizeSeatsInput(body.seats)
        : normalizeSeatsInput(layout.seats);
      const restrictions = normalizeRestrictions(body.negativeRestrictions);
      const selectedCriteria = Array.isArray(body.selectedCriteria)
        ? body.selectedCriteria.map(String)
        : [];

      const updatedSeats = runAutoSeatingAllocation({
        seats: incomingSeats,
        sevaks: normalizedSevaks,
        negativeRestrictions: restrictions,
        selectedCriteria,
        marksAverageMap,
      });

      const assignedCount = updatedSeats.filter((s) => s.assignedRollNo !== null).length;

      layout.set("seats", updatedSeats);
      layout.set("negativeRestrictions", restrictions);
      layout.set("activeCriteria", selectedCriteria);
      layout.history.push({
        action: `Auto-allocated ${assignedCount} students (${selectedCriteria.length} criteria)`,
        updatedBy: adminName,
      });
      await layout.save();

      await recordAuditLog({
        session,
        req,
        action: "UPDATE",
        module: "SEATING",
        targetId: String(layout._id),
        targetLabel: String(layout.name || layoutId),
        talimBatch: String(layout.talimBatch || ""),
        description: `Auto-allocated ${assignedCount} seats in classroom "${layout.name}"`,
        metadata: { assignedCount, criteriaCount: selectedCriteria.length },
      });

      return NextResponse.json(layout);
    }

    // 3. Save Manual Drag-and-Drop / Pin / Status Edits
    if (action === "SAVE_LAYOUT") {
      const layoutId = String(body.layoutId || "").trim();
      const layout = await ClassroomLayout.findById(layoutId);
      if (!layout) return NextResponse.json({ error: "Layout not found." }, { status: 404 });

      const normalizedSeats = normalizeSeatsInput(body.seats);
      layout.set("seats", normalizedSeats);
      if (body.negativeRestrictions !== undefined) {
        layout.set("negativeRestrictions", normalizeRestrictions(body.negativeRestrictions));
      }
      if (Array.isArray(body.selectedCriteria)) {
        layout.set("activeCriteria", body.selectedCriteria.map(String));
      }
      const occupied = normalizedSeats.filter((s) => s.assignedRollNo !== null).length;
      layout.history.push({
        action: `Saved layout edits (${occupied} seats assigned)`,
        updatedBy: adminName,
      });
      await layout.save();

      await recordAuditLog({
        session,
        req,
        action: "UPDATE",
        module: "SEATING",
        targetId: String(layout._id),
        targetLabel: String(layout.name || layoutId),
        talimBatch: String(layout.talimBatch || ""),
        description: `Saved seating layout edits in "${layout.name}" (${occupied} occupied seats)`,
      });

      return NextResponse.json(layout);
    }

    // 4. Clear Seat Assignments (Keep Pinned or Clear All)
    if (action === "CLEAR_SEATS") {
      const layoutId = String(body.layoutId || "").trim();
      const keepPinned = body.keepPinned !== false;
      const layout = await ClassroomLayout.findById(layoutId);
      if (!layout) return NextResponse.json({ error: "Layout not found." }, { status: 404 });

      const currentSeats = normalizeSeatsInput(layout.seats);
      const clearedSeats = currentSeats.map((s) => {
        if (keepPinned && s.isPinned) return s;
        return {
          ...s,
          isPinned: keepPinned ? s.isPinned : false,
          assignedRollNo: null,
          assignedSevakId: null,
        };
      });

      layout.set("seats", clearedSeats);
      layout.history.push({
        action: keepPinned ? "Cleared unpinned seat assignments" : "Cleared all seat assignments",
        updatedBy: adminName,
      });
      await layout.save();

      await recordAuditLog({
        session,
        req,
        action: "UPDATE",
        module: "SEATING",
        targetId: String(layout._id),
        targetLabel: String(layout.name || layoutId),
        talimBatch: String(layout.talimBatch || ""),
        description: `${keepPinned ? "Cleared unpinned seats" : "Cleared all seats"} in "${layout.name}"`,
        severity: "WARNING",
      });

      return NextResponse.json(layout);
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err: unknown) {
    console.error("POST /api/seating error:", err);
    return formatSeatingApiError(err, "Failed to save seating data.");
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const layoutId = String(body.layoutId || "").trim();
    if (!layoutId) return NextResponse.json({ error: "Layout ID is required." }, { status: 400 });

    const layout = await ClassroomLayout.findById(layoutId);
    if (!layout) return NextResponse.json({ error: "Layout not found." }, { status: 404 });

    const adminName = String(session.user?.name || session.user?.email || "Admin");
    const nextName = String(body.name ?? layout.name ?? "").trim();
    if (!nextName || nextName.length < 2) {
      return NextResponse.json(
        { error: "Classroom name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const duplicate = await ClassroomLayout.findOne({
      _id: { $ne: layout._id },
      talimBatch: layout.talimBatch,
      name: { $regex: `^${escapeRegex(nextName)}$`, $options: "i" },
    }).lean();
    if (duplicate) {
      return NextResponse.json(
        { error: `Another classroom named "${nextName}" already exists in Batch ${layout.talimBatch}.` },
        { status: 400 }
      );
    }

    layout.name = nextName;
    if (body.notes !== undefined) {
      layout.notes = String(body.notes || "").trim();
    }

    if (body.rows !== undefined && body.sectionsCount !== undefined) {
      const nextSections = Math.max(1, Math.min(6, Number(body.sectionsCount)));
      const nextRows = sanitizeRows(body.rows, nextSections);
      if (nextRows.length === 0) {
        return NextResponse.json({ error: "At least one row is required." }, { status: 400 });
      }
      const existingSeats = normalizeSeatsInput(layout.seats);
      const rebuiltSeats = buildSeatsFromRows(nextRows, existingSeats);
      layout.sectionsCount = nextSections;
      layout.set("rows", nextRows);
      layout.set("seats", rebuiltSeats);
    }

    layout.history.push({
      action: `Updated classroom details (${nextName})`,
      updatedBy: adminName,
    });
    await layout.save();
    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "SEATING",
      targetId: String(layout._id),
      targetLabel: nextName,
      talimBatch: String(layout.talimBatch || ""),
      description: `Updated classroom layout configuration "${nextName}"`,
    });
    return NextResponse.json(layout);
  } catch (err: unknown) {
    console.error("PATCH /api/seating error:", err);
    return formatSeatingApiError(err, "Failed to update classroom.");
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await auth();
    const role = (session?.user as { role?: string } | undefined)?.role;
    if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required to delete classrooms." },
        { status: 403 }
      );
    }

    await connectDB();
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get("id") || "").trim();
    if (!id) return NextResponse.json({ error: "Layout ID is required." }, { status: 400 });

    const deleted = await ClassroomLayout.findByIdAndDelete(id);
    if (!deleted) return NextResponse.json({ error: "Layout not found." }, { status: 404 });

    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "SEATING",
      targetId: String(deleted._id),
      targetLabel: String(deleted.name || id),
      talimBatch: String(deleted.talimBatch || ""),
      description: `Deleted classroom layout "${deleted.name || id}"`,
      severity: "WARNING",
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("DELETE /api/seating error:", err);
    return formatSeatingApiError(err, "Failed to delete classroom.");
  }
}
