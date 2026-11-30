"use client";

import { useState, useEffect, useMemo } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import {
  SEATING_CRITERIA,
  type RowConfig,
  type SeatSlot,
  type SeatStatus,
} from "@/lib/engines/seatingAllocator";
import { downloadSeatingBlueprintPdf } from "@/lib/seatingPdf";
import { buildAutoColWidths } from "@/lib/exportUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Grid3X3,
  Plus,
  Wand2,
  Save,
  Pin,
  Ban,
  RotateCcw,
  Trash2,
  Pencil,
  Download,
  Printer,
  FileText,
  Search,
  Loader2,
  History,
  Users,
  X,
  Eye,
  Eraser,
} from "lucide-react";

interface SevakOption {
  _id: string;
  ytkId?: string;
  rollNo: number;
  fullName: string;
  height?: number;
  hasGoggles?: boolean;
  status: string;
}

interface HistoryEntry {
  action: string;
  updatedBy: string;
  timestamp: string;
}

interface ClassroomLayoutRecord {
  _id: string;
  name: string;
  talimBatch: string;
  notes?: string;
  sectionsCount: number;
  rows: RowConfig[];
  seats: SeatSlot[];
  negativeRestrictions: number[][];
  activeCriteria?: string[];
  history?: HistoryEntry[];
}

const DEFAULT_ROWS: RowConfig[] = [
  { rowLabel: "A", sectionCounts: [4, 4] },
  { rowLabel: "B", sectionCounts: [4, 4] },
  { rowLabel: "C", sectionCounts: [4, 4] },
];

async function fetchBatchSevaks(
  batch: string,
  signal?: AbortSignal
): Promise<SevakOption[]> {
  const batchQuery = batch ? `&batch=${encodeURIComponent(batch)}` : "";
  const firstRes = await fetch(`/api/sevaks?page=1&limit=100${batchQuery}`, { signal });
  if (!firstRes.ok) return [];
  const firstData = (await firstRes.json()) as {
    sevaks?: Array<Record<string, unknown>>;
    totalPages?: number;
  };
  const rawList = Array.isArray(firstData.sevaks) ? [...firstData.sevaks] : [];
  const totalPages = Number(firstData.totalPages || 1);
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) =>
        fetch(`/api/sevaks?page=${i + 2}&limit=100${batchQuery}`, { signal }).then((r) =>
          r.ok
            ? (r.json() as Promise<{ sevaks?: Array<Record<string, unknown>> }>)
            : { sevaks: [] }
        )
      )
    );
    for (const page of rest) {
      if (Array.isArray(page.sevaks)) rawList.push(...page.sevaks);
    }
  }

  return rawList
    .filter((s) => s.status !== "Not Complete")
    .map((s) => {
      const p = (s.personal || {}) as {
        firstName?: string;
        middleName?: string;
        lastName?: string;
        height?: number;
        hasGoggles?: boolean;
      };
      const fullName = `${p.firstName || ""} ${p.middleName || ""} ${p.lastName || ""}`
        .replace(/\s+/g, " ")
        .trim();
      return {
        _id: String(s._id),
        ytkId: typeof s.ytkId === "string" ? s.ytkId : "",
        rollNo: Number(s.rollNumber ?? s.rollNo ?? 0),
        fullName: fullName || "Sevak",
        height: typeof p.height === "number" ? p.height : undefined,
        hasGoggles: Boolean(p.hasGoggles),
        status: String(s.status || "Not Arrived"),
      };
    })
    .filter((s) => s.rollNo > 0)
    .sort((a, b) => a.rollNo - b.rollNo);
}

export default function SeatingArrangementPage() {
  const { batches, selectedBatch: globalBatch } = useBatch();
  const activeBatch = globalBatch || batches[0]?.code || "";

  const [layouts, setLayouts] = useState<ClassroomLayoutRecord[]>([]);
  const [sevaks, setSevaks] = useState<SevakOption[]>([]);
  const [activeLayoutId, setActiveLayoutId] = useState<string>("");
  const [workingLayout, setWorkingLayout] = useState<ClassroomLayoutRecord | null>(null);
  const [dirty, setDirty] = useState(false);

  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const requestKey = `${globalBatch}::${refreshTick}`;
  const loading = loadedKey !== requestKey;

  // Create / Edit Classroom Modal
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [editingMapId, setEditingMapId] = useState<string | null>(null);
  const [mapName, setMapName] = useState("");
  const [mapNotes, setMapNotes] = useState("");
  const [sectionsCount, setSectionsCount] = useState(2);
  const [defaultBenchesPerBlock, setDefaultBenchesPerBlock] = useState(4);
  const [rows, setRows] = useState<RowConfig[]>(DEFAULT_ROWS);
  const [savingMap, setSavingMap] = useState(false);

  // Delete Classroom Modal
  const [deleteTarget, setDeleteTarget] = useState<ClassroomLayoutRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Allocation & Controls
  const [selectedCriteria, setSelectedCriteria] = useState<string[]>([
    "Height",
    "Lens Number (Spectacles / Vision)",
    "Area / Kshetra",
  ]);
  const [restrictionInput, setRestrictionInput] = useState("");
  const [negativeRestrictions, setNegativeRestrictions] = useState<number[][]>([]);
  const [draggedSeatId, setDraggedSeatId] = useState<string | null>(null);
  const [draggedUnassignedRoll, setDraggedUnassignedRoll] = useState<number | null>(null);
  const [dragOverSeatId, setDragOverSeatId] = useState<string | null>(null);
  const [dragOverUnassigned, setDragOverUnassigned] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Chart Display & Search
  const [showNamesOnChart, setShowNamesOnChart] = useState(true);
  const [seatSearch, setSeatSearch] = useState("");
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch(`/api/seating?batch=${encodeURIComponent(globalBatch)}`, {
        signal: controller.signal,
      }).then((r) => (r.ok ? r.json() : [])),
      fetchBatchSevaks(globalBatch, controller.signal),
    ])
      .then(([lRes, sList]) => {
        const list: ClassroomLayoutRecord[] = Array.isArray(lRes) ? lRes : [];
        setLayouts(list);
        setSevaks(sList);

        setActiveLayoutId((prevId) => {
          const picked =
            (prevId && list.find((l) => l._id === prevId)) || list[0] || null;
          setWorkingLayout(picked);
          setNegativeRestrictions(picked?.negativeRestrictions || []);
          if (picked?.activeCriteria && picked.activeCriteria.length > 0) {
            setSelectedCriteria(picked.activeCriteria);
          }
          setDirty(false);
          return picked?._id || "";
        });
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        toast.error("Failed to load classroom seating data.");
        setLoadedKey(requestKey);
      });

    return () => controller.abort();
  }, [globalBatch, requestKey]);

  const selectLayoutById = (id: string) => {
    const found = layouts.find((l) => l._id === id) || null;
    setActiveLayoutId(id);
    setWorkingLayout(found);
    setNegativeRestrictions(found?.negativeRestrictions || []);
    if (found?.activeCriteria && found.activeCriteria.length > 0) {
      setSelectedCriteria(found.activeCriteria);
    }
    setDirty(false);
  };

  const sevakByRoll = useMemo(() => {
    const map = new Map<number, SevakOption>();
    for (const sv of sevaks) {
      map.set(sv.rollNo, sv);
    }
    return map;
  }, [sevaks]);

  const seatStats = useMemo(() => {
    if (!workingLayout) {
      return { total: 0, occupied: 0, vacant: 0, pinned: 0, blocked: 0 };
    }
    let occupied = 0;
    let vacant = 0;
    let pinned = 0;
    let blocked = 0;
    for (const s of workingLayout.seats) {
      if (s.status !== "Available") {
        blocked += 1;
      } else {
        if (s.assignedRollNo !== null) occupied += 1;
        else vacant += 1;
        if (s.isPinned) pinned += 1;
      }
    }
    return {
      total: workingLayout.seats.length,
      occupied,
      vacant,
      pinned,
      blocked,
    };
  }, [workingLayout]);

  const unassignedSevaks = useMemo(() => {
    const assigned = new Set<number>();
    for (const s of workingLayout?.seats || []) {
      if (s.assignedRollNo !== null) assigned.add(Number(s.assignedRollNo));
    }
    return sevaks.filter((sv) => !assigned.has(sv.rollNo));
  }, [workingLayout, sevaks]);

  const highlightedRolls = useMemo(() => {
    const q = seatSearch.trim().toLowerCase();
    if (!q) return new Set<number>();
    const matches = new Set<number>();
    for (const sv of sevaks) {
      if (
        String(sv.rollNo).includes(q) ||
        sv.fullName.toLowerCase().includes(q) ||
        (sv.ytkId || "").toLowerCase().includes(q)
      ) {
        matches.add(sv.rollNo);
      }
    }
    return matches;
  }, [seatSearch, sevaks]);

  // Modal helpers for Create / Edit Map
  const openCreateModal = () => {
    setEditingMapId(null);
    setMapName("");
    setMapNotes("");
    setSectionsCount(2);
    setDefaultBenchesPerBlock(4);
    setRows(DEFAULT_ROWS.map((r) => ({ ...r, sectionCounts: [...r.sectionCounts] })));
    setMapModalOpen(true);
  };

  const openEditModal = () => {
    if (!workingLayout) return;
    setEditingMapId(workingLayout._id);
    setMapName(workingLayout.name);
    setMapNotes(workingLayout.notes || "");
    setSectionsCount(workingLayout.sectionsCount);
    const firstBlockCount = workingLayout.rows[0]?.sectionCounts?.[0] || 4;
    setDefaultBenchesPerBlock(firstBlockCount);
    setRows(
      workingLayout.rows.map((r) => ({
        rowLabel: r.rowLabel,
        sectionCounts: [...r.sectionCounts],
      }))
    );
    setMapModalOpen(true);
  };

  const handleSectionsChange = (count: number) => {
    const safe = Math.max(1, Math.min(6, count || 1));
    setSectionsCount(safe);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        sectionCounts: Array.from(
          { length: safe },
          (_, idx) => r.sectionCounts[idx] ?? defaultBenchesPerBlock
        ),
      }))
    );
  };

  const handleDefaultBenchesChange = (count: number) => {
    const safe = Math.max(1, Math.min(20, count || 1));
    setDefaultBenchesPerBlock(safe);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        sectionCounts: Array(sectionsCount).fill(safe),
      }))
    );
  };

  const addRow = () => {
    const nextChar = String.fromCharCode(65 + rows.length);
    setRows((prev) => [
      ...prev,
      { rowLabel: nextChar, sectionCounts: Array(sectionsCount).fill(defaultBenchesPerBlock) },
    ]);
  };

  const removeRow = (idx: number) => {
    if (rows.length <= 1) return;
    setRows((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((r, i) => ({ ...r, rowLabel: String.fromCharCode(65 + i) }))
    );
  };

  const updateRowSectionCount = (rIdx: number, sIdx: number, value: number) => {
    const safe = Math.max(1, Math.min(20, value || 1));
    setRows((prev) =>
      prev.map((row, idx) =>
        idx === rIdx
          ? {
              ...row,
              sectionCounts: row.sectionCounts.map((c, j) => (j === sIdx ? safe : c)),
            }
          : row
      )
    );
  };

  const totalModalSeats = useMemo(
    () =>
      rows.reduce(
        (sum, r) => sum + r.sectionCounts.reduce((s, c) => s + (Number(c) || 0), 0),
        0
      ),
    [rows]
  );

  const handleSaveClassroomMap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMap) return;
    if (!editingMapId && !activeBatch) {
      toast.error("Please select or create a Talim Batch from the top bar.");
      return;
    }
    if (!mapName.trim() || mapName.trim().length < 2) {
      toast.error("Classroom name must be at least 2 characters.");
      return;
    }

    setSavingMap(true);
    try {
      const res = await fetch("/api/seating", {
        method: editingMapId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingMapId
            ? {
                layoutId: editingMapId,
                name: mapName.trim(),
                notes: mapNotes.trim(),
                sectionsCount,
                rows,
              }
            : {
                action: "CREATE_MAP",
                name: mapName.trim(),
                notes: mapNotes.trim(),
                talimBatch: activeBatch,
                sectionsCount,
                rows,
              }
        ),
      });
      const data = (await res.json()) as ClassroomLayoutRecord & { error?: string };
      if (!res.ok || !data?._id) {
        toast.error(data?.error || "Failed to save classroom map.");
        return;
      }

      toast.success(
        editingMapId
          ? `Classroom "${data.name}" updated.`
          : `Classroom "${data.name}" (${data.seats.length} seats) created.`
      );
      setActiveLayoutId(data._id);
      setWorkingLayout(data);
      setMapModalOpen(false);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Network error while saving classroom map.");
    } finally {
      setSavingMap(false);
    }
  };

  const handleConfirmDeleteMap = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/seating?id=${encodeURIComponent(deleteTarget._id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data?.error || "Failed to delete classroom.");
        return;
      }
      toast.success(`Classroom "${deleteTarget.name}" deleted.`);
      if (activeLayoutId === deleteTarget._id) {
        setActiveLayoutId("");
        setWorkingLayout(null);
      }
      setDeleteTarget(null);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to delete classroom.");
    } finally {
      setDeleting(false);
    }
  };

  const addRestrictionGroup = () => {
    const rolls = Array.from(
      new Set(
        restrictionInput
          .split(",")
          .map((n) => Number(n.trim()))
          .filter((n) => !Number.isNaN(n) && Number.isInteger(n) && n > 0)
      )
    );
    if (rolls.length < 2) {
      toast.error("Enter at least 2 valid comma-separated roll numbers (e.g. 1, 5).");
      return;
    }
    setNegativeRestrictions((prev) => [...prev, rolls]);
    setRestrictionInput("");
    setDirty(true);
  };

  const handleAutoGenerate = async () => {
    if (!workingLayout || generating) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/seating", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "AUTO_ALLOCATE",
          layoutId: workingLayout._id,
          seats: workingLayout.seats,
          negativeRestrictions,
          selectedCriteria,
        }),
      });
      const updated = (await res.json()) as ClassroomLayoutRecord & { error?: string };
      if (!res.ok || !updated?._id) {
        toast.error(updated?.error || "Auto-allocation failed.");
        return;
      }
      setWorkingLayout(updated);
      setLayouts((prev) => prev.map((l) => (l._id === updated._id ? updated : l)));
      setDirty(false);
      const count = updated.seats.filter((s) => s.assignedRollNo !== null).length;
      toast.success(`Auto-allocated ${count} students and saved to database.`);
    } catch {
      toast.error("Network error during auto-allocation.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveLayout = async () => {
    if (!workingLayout || savingLayout) return;
    setSavingLayout(true);
    try {
      const res = await fetch("/api/seating", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_LAYOUT",
          layoutId: workingLayout._id,
          seats: workingLayout.seats,
          negativeRestrictions,
          selectedCriteria,
        }),
      });
      const updated = (await res.json()) as ClassroomLayoutRecord & { error?: string };
      if (!res.ok || !updated?._id) {
        toast.error(updated?.error || "Failed to save seating layout.");
        return;
      }
      setWorkingLayout(updated);
      setLayouts((prev) => prev.map((l) => (l._id === updated._id ? updated : l)));
      setDirty(false);
      toast.success("Seating layout saved to database.");
    } catch {
      toast.error("Failed to save seating layout.");
    } finally {
      setSavingLayout(false);
    }
  };

  const handleClearUnpinned = async () => {
    if (!workingLayout || clearing) return;
    setClearing(true);
    try {
      const res = await fetch("/api/seating", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CLEAR_SEATS",
          layoutId: workingLayout._id,
          keepPinned: true,
        }),
      });
      const updated = (await res.json()) as ClassroomLayoutRecord & { error?: string };
      if (!res.ok || !updated?._id) {
        toast.error(updated?.error || "Failed to clear seats.");
        return;
      }
      setWorkingLayout(updated);
      setLayouts((prev) => prev.map((l) => (l._id === updated._id ? updated : l)));
      setDirty(false);
      toast.success("Cleared unpinned seat assignments.");
    } catch {
      toast.error("Failed to clear seats.");
    } finally {
      setClearing(false);
    }
  };

  // Drag-and-Drop Seat Swapping + Unassigned Sevak Drop
  const handleDropOnSeat = (targetSeatId: string) => {
    setDragOverSeatId(null);
    if (!workingLayout) {
      setDraggedSeatId(null);
      setDraggedUnassignedRoll(null);
      return;
    }

    // Case A: Dropping an Unassigned Sevak onto an Available seat
    if (draggedUnassignedRoll !== null) {
      const targetSeat = workingLayout.seats.find((s) => s.seatId === targetSeatId);
      if (!targetSeat || targetSeat.status !== "Available") {
        toast.error(`Seat ${targetSeatId} is not available for assignment.`);
        setDraggedUnassignedRoll(null);
        return;
      }
      handleAssignRollToSeat(targetSeatId, String(draggedUnassignedRoll));
      toast.success(`Assigned Roll #${draggedUnassignedRoll} to Seat ${targetSeatId}.`);
      setDraggedUnassignedRoll(null);
      return;
    }

    // Case B: Swapping two seats
    if (!draggedSeatId || draggedSeatId === targetSeatId) {
      setDraggedSeatId(null);
      return;
    }

    const updatedSeats = workingLayout.seats.map((s) => ({ ...s }));
    const srcIdx = updatedSeats.findIndex((s) => s.seatId === draggedSeatId);
    const dstIdx = updatedSeats.findIndex((s) => s.seatId === targetSeatId);
    if (srcIdx === -1 || dstIdx === -1) return;

    if (updatedSeats[dstIdx].status !== "Available") {
      toast.error(`Seat ${targetSeatId} is ${updatedSeats[dstIdx].status} and cannot be assigned.`);
      setDraggedSeatId(null);
      return;
    }

    const tempRoll = updatedSeats[srcIdx].assignedRollNo;
    const tempSevak = updatedSeats[srcIdx].assignedSevakId;
    updatedSeats[srcIdx].assignedRollNo = updatedSeats[dstIdx].assignedRollNo;
    updatedSeats[srcIdx].assignedSevakId = updatedSeats[dstIdx].assignedSevakId;
    updatedSeats[dstIdx].assignedRollNo = tempRoll;
    updatedSeats[dstIdx].assignedSevakId = tempSevak;

    setWorkingLayout({ ...workingLayout, seats: updatedSeats });
    setDraggedSeatId(null);
    setDirty(true);
  };

  // Dragging an occupied Seat back into the Unassigned Sevaks pool unallocates that seat cleanly
  const handleDropOnUnassignedPool = () => {
    setDragOverUnassigned(false);
    if (!draggedSeatId || !workingLayout) {
      setDraggedSeatId(null);
      return;
    }
    const targetSeat = workingLayout.seats.find((s) => s.seatId === draggedSeatId);
    if (!targetSeat || targetSeat.assignedRollNo === null) {
      setDraggedSeatId(null);
      return;
    }
    const unassignedRoll = targetSeat.assignedRollNo;
    const updatedSeats = workingLayout.seats.map((s) =>
      s.seatId === draggedSeatId
        ? { ...s, assignedRollNo: null, assignedSevakId: null, isPinned: false }
        : s
    );
    setWorkingLayout({ ...workingLayout, seats: updatedSeats });
    setDraggedSeatId(null);
    setDirty(true);
    toast.success(`Roll #${unassignedRoll} moved back to Unassigned Sevaks (Seat ${targetSeat.seatId} is now empty).`);
  };

  // Assign or clear a seat (clears student from any prior seat automatically)
  const handleAssignRollToSeat = (seatId: string, rollStr: string) => {
    if (!workingLayout) return;
    const roll = Number(rollStr);
    const sevakObj = roll > 0 ? sevakByRoll.get(roll) : undefined;
    const updatedSeats = workingLayout.seats.map((s) => {
      if (s.seatId === seatId) {
        return {
          ...s,
          assignedRollNo: roll > 0 ? roll : null,
          assignedSevakId: sevakObj?._id || null,
        };
      }
      if (roll > 0 && s.assignedRollNo === roll) {
        return { ...s, assignedRollNo: null, assignedSevakId: null };
      }
      return s;
    });
    setWorkingLayout({ ...workingLayout, seats: updatedSeats });
    setDirty(true);
  };

  const quickAssignToNextOpenSeat = (sevak: SevakOption) => {
    if (!workingLayout) return;
    const nextOpen = [...workingLayout.seats]
      .filter((s) => s.status === "Available" && s.assignedRollNo === null)
      .sort(
        (a, b) =>
          a.rowIndex - b.rowIndex ||
          a.sectionIndex - b.sectionIndex ||
          a.seatIndexInRow - b.seatIndexInRow
      )[0];
    if (!nextOpen) {
      toast.error("No vacant seats left in this classroom.");
      return;
    }
    handleAssignRollToSeat(nextOpen.seatId, String(sevak.rollNo));
    toast.success(`Placed Roll ${sevak.rollNo} in Seat ${nextOpen.seatId}.`);
  };

  const toggleSeatPin = (seatId: string) => {
    if (!workingLayout) return;
    const updatedSeats = workingLayout.seats.map((s) =>
      s.seatId === seatId ? { ...s, isPinned: !s.isPinned } : s
    );
    setWorkingLayout({ ...workingLayout, seats: updatedSeats });
    setDirty(true);
  };

  const cycleSeatStatus = (seatId: string) => {
    if (!workingLayout) return;
    const order: SeatStatus[] = ["Available", "Reserved", "Blocked"];
    const updatedSeats = workingLayout.seats.map((s) => {
      if (s.seatId !== seatId) return s;
      const nextStatus = order[(order.indexOf(s.status) + 1) % order.length];
      return {
        ...s,
        status: nextStatus,
        isPinned: nextStatus === "Available" ? s.isPinned : false,
        assignedRollNo: nextStatus === "Available" ? s.assignedRollNo : null,
        assignedSevakId: nextStatus === "Available" ? s.assignedSevakId : null,
      };
    });
    setWorkingLayout({ ...workingLayout, seats: updatedSeats });
    setDirty(true);
  };

  const handleDownloadSeatingExcel = () => {
    if (!workingLayout) return;

    // Sheet 1: Notice-Board Visual Classroom Matrix
    const sectionHeaderRow: string[] = ["Row"];
    for (let secIdx = 0; secIdx < workingLayout.sectionsCount; secIdx++) {
      if (secIdx > 0) sectionHeaderRow.push("Aisle");
      const maxInBlock = Math.max(
        1,
        ...workingLayout.rows.map((r) => r.sectionCounts[secIdx] || 1)
      );
      for (let b = 0; b < maxInBlock; b++) {
        sectionHeaderRow.push(`Block ${secIdx + 1}`);
      }
    }

    const gridRows: (string | number)[][] = [
      [`Yuva Talim Kendra — Classroom Seating Plan: ${workingLayout.name}`],
      [
        `Batch: ${workingLayout.talimBatch}`,
        `Total Seats: ${seatStats.total}`,
        `Assigned: ${seatStats.occupied}`,
        `Empty: ${seatStats.vacant}`,
        `Generated: ${new Date().toLocaleDateString("en-IN")}`,
      ],
      ["[ FRONT OF CLASSROOM / PODIUM / STAGE ]"],
      [],
      sectionHeaderRow,
    ];

    workingLayout.rows.forEach((r, rIdx) => {
      const line: string[] = [`Row ${r.rowLabel}`];
      for (let secIdx = 0; secIdx < workingLayout.sectionsCount; secIdx++) {
        if (secIdx > 0) line.push("|");
        const maxInBlock = Math.max(
          1,
          ...workingLayout.rows.map((row) => row.sectionCounts[secIdx] || 1)
        );
        const blockSeats = workingLayout.seats
          .filter((s) => s.rowIndex === rIdx && s.sectionIndex === secIdx)
          .sort((a, b) => a.seatIndexInRow - b.seatIndexInRow);
        for (let b = 0; b < maxInBlock; b++) {
          const seat = blockSeats[b];
          if (!seat) {
            line.push("");
          } else if (seat.status !== "Available") {
            line.push(`${seat.seatId} [${seat.status}]`);
          } else if (seat.assignedRollNo !== null) {
            const sv = sevakByRoll.get(seat.assignedRollNo);
            line.push(
              `${seat.seatId}: Roll ${seat.assignedRollNo}${sv ? ` - ${sv.fullName}` : ""}`
            );
          } else {
            line.push(`${seat.seatId}: Empty`);
          }
        }
      }
      gridRows.push(line);
    });

    // Sheet 2: Student Notice Board Seat Lookup (sorted numerically by Roll No, zero ObjectIds)
    const assignedRows = [...workingLayout.seats]
      .filter((seat) => seat.status === "Available" && seat.assignedRollNo !== null)
      .sort((a, b) => (a.assignedRollNo || 0) - (b.assignedRollNo || 0))
      .map((seat) => {
        const sv = sevakByRoll.get(seat.assignedRollNo!);
        return [
          seat.assignedRollNo ?? "",
          sv?.ytkId || "",
          sv?.fullName || "",
          seat.seatId,
          `Row ${seat.rowLabel}`,
          `Block ${seat.sectionIndex + 1}`,
          seat.isPinned ? "Pinned" : "Standard",
          sv?.hasGoggles ? "Yes" : "No",
        ];
      });

    const lookupSheetRows: (string | number)[][] = [
      [`Yuva Talim Kendra — Student Seating Notice Board (${workingLayout.name})`],
      [`Batch: ${workingLayout.talimBatch}`, `Assigned Students: ${assignedRows.length}`],
      [],
      ["Roll No", "YTK ID", "Student Name", "Seat No", "Row", "Block", "Seat Lock", "Goggles"],
      ...assignedRows,
    ];

    const wb = XLSX.utils.book_new();
    const wsGrid = XLSX.utils.aoa_to_sheet(gridRows);
    wsGrid["!cols"] = sectionHeaderRow.map((h) => ({
      wch: h === "Aisle" ? 6 : h === "Row" ? 10 : 24,
    }));
    XLSX.utils.book_append_sheet(wb, wsGrid, "Visual Blueprint");

    const wsLookup = XLSX.utils.aoa_to_sheet(lookupSheetRows);
    wsLookup["!cols"] = buildAutoColWidths(
      ["Roll No", "YTK ID", "Student Name", "Seat No", "Row", "Block", "Seat Lock", "Goggles"],
      assignedRows
    );
    XLSX.utils.book_append_sheet(wb, wsLookup, "Student Seat Lookup");

    const slug = workingLayout.name.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_|_$/g, "");
    XLSX.writeFile(wb, `${slug || "Classroom"}_Seating_${workingLayout.talimBatch}.xlsx`);
    toast.success("Formatted seating arrangement Excel downloaded.");
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold text-slate-900">
              Classroom Seating Arrangement
            </h1>
            <span className="rounded-lg bg-blue-50 border border-blue-200/70 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {globalBatch ? `Batch ${globalBatch}` : "All Batches"}
            </span>
            {dirty && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                Unsaved Changes
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Design hall grids, pin priority seats, avoid restricted pairs, auto-allocate, and drag-and-drop seats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {layouts.length > 0 && (
            <select
              value={activeLayoutId}
              onChange={(e) => selectLayoutById(e.target.value)}
              className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              {layouts.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.name} ({l.seats?.length || 0} seats · Batch {l.talimBatch})
                </option>
              ))}
            </select>
          )}

          {workingLayout && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={openEditModal}
                className="h-9 rounded-xl text-xs cursor-pointer"
                title="Edit Classroom Grid / Rename"
              >
                <Pencil className="w-3.5 h-3.5 mr-1.5" />
                Edit Hall
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(workingLayout)}
                className="h-9 rounded-xl text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                title="Delete Classroom"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </>
          )}

          <Button
            type="button"
            onClick={openCreateModal}
            className="h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            New Classroom
          </Button>
        </div>
      </div>

      {/* Empty or Loading State */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          Loading classroom layouts &amp; batch Sevaks...
        </div>
      ) : !workingLayout ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
          <Grid3X3 className="w-8 h-8 text-slate-400 mx-auto" />
          <div>
            <p className="text-sm font-semibold text-slate-800">
              No classroom layouts configured yet
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Create a classroom grid (rows, aisles, and seats) to start assigning Sevaks.
            </p>
          </div>
          <Button
            type="button"
            onClick={openCreateModal}
            className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Create First Classroom
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 print:hidden">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Total Seats</p>
              <p className="text-xl font-bold text-slate-900 mt-0.5">{seatStats.total}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Occupied</p>
              <p className="text-xl font-bold text-blue-600 mt-0.5">{seatStats.occupied}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Vacant Open</p>
              <p className="text-xl font-bold text-emerald-600 mt-0.5">{seatStats.vacant}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Pinned</p>
              <p className="text-xl font-bold text-amber-600 mt-0.5">{seatStats.pinned}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Reserved / Blocked</p>
              <p className="text-xl font-bold text-rose-600 mt-0.5">{seatStats.blocked}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Unseated Sevaks</p>
              <p className="text-xl font-bold text-slate-900 mt-0.5">{unassignedSevaks.length}</p>
            </div>
          </div>

          {/* Allocation Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 print:hidden">
            {/* Adjacency Restrictions */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Members Not Come Together (Adjacency Restrictions)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Students in the same group will not be placed adjacent during auto-allocation.
                </p>
              </div>
              <div className="flex gap-2">
                <Input
                  value={restrictionInput}
                  onChange={(e) => setRestrictionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addRestrictionGroup();
                    }
                  }}
                  placeholder="Enter comma-separated Roll Nos (e.g. 1, 5, 18)"
                  className="flex-1 h-9 text-xs"
                />
                <Button
                  type="button"
                  onClick={addRestrictionGroup}
                  className="h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs cursor-pointer"
                >
                  Add Pair
                </Button>
              </div>
              {negativeRestrictions.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {negativeRestrictions.map((grp, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[11px] font-medium text-rose-700"
                    >
                      Rolls: {grp.join(", ")}
                      <button
                        type="button"
                        onClick={() => {
                          setNegativeRestrictions((prev) =>
                            prev.filter((_, idx) => idx !== i)
                          );
                          setDirty(true);
                        }}
                        className="rounded-full hover:bg-rose-200/60 p-0.5 cursor-pointer"
                        aria-label="Remove restriction pair"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Smart Distribution Criteria + Actions */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Auto-Allocation Criteria &amp; Actions
                </h2>
                <p className="text-[11px] text-slate-500">
                  Pinned, Reserved, and Blocked seats stay locked when auto-allocating.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SEATING_CRITERIA.map((crit) => {
                  const checked = selectedCriteria.includes(crit);
                  return (
                    <label
                      key={crit}
                      className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelectedCriteria((prev) =>
                            checked ? prev.filter((c) => c !== crit) : [...prev, crit]
                          );
                          setDirty(true);
                        }}
                        className="rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                      {crit}
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  disabled={generating}
                  onClick={handleAutoGenerate}
                  className="h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer"
                >
                  {generating ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  {generating ? "Allocating..." : "Auto-Allocate"}
                </Button>

                <Button
                  type="button"
                  disabled={savingLayout}
                  onClick={handleSaveLayout}
                  className="h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
                >
                  {savingLayout ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  {savingLayout ? "Saving..." : "Save Layout"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={clearing}
                  onClick={handleClearUnpinned}
                  className="h-9 rounded-xl text-xs cursor-pointer"
                  title="Clear all unpinned seats"
                >
                  {clearing ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Eraser className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Clear Unpinned
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDownloadSeatingExcel}
                  className="h-9 rounded-xl text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                  Excel
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (!workingLayout) return;
                    downloadSeatingBlueprintPdf({
                      layout: workingLayout,
                      sevakByRoll,
                      showNames: showNamesOnChart,
                    });
                    toast.success("PDF blueprint downloaded.");
                  }}
                  className="h-9 rounded-xl text-xs cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
                  Download PDF
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => window.print()}
                  className="h-9 rounded-xl text-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5 text-slate-600" />
                  Print
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowHistoryModal(true)}
                  className="h-9 rounded-xl text-xs cursor-pointer"
                >
                  <History className="w-3.5 h-3.5 mr-1.5" />
                  History ({workingLayout.history?.length || 0})
                </Button>
              </div>
            </div>
          </div>

          {/* Visual Interactive Seating Chart */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            {/* Print-only Header */}
            <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Yuva Talim Kendra — Classroom Seating Chart: {workingLayout.name}
              </h2>
              <p className="text-xs text-slate-600">
                Batch {workingLayout.talimBatch} · Total Seats: {seatStats.total} · Occupied:{" "}
                {seatStats.occupied}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Visual Chart — {workingLayout.name}
                  {workingLayout.notes ? (
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      ({workingLayout.notes})
                    </span>
                  ) : null}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Drag seats to swap · Pin locks seat during auto-allocate · Ban cycles Available / Reserved / Blocked.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative w-full sm:w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <Input
                    value={seatSearch}
                    onChange={(e) => setSeatSearch(e.target.value)}
                    placeholder="Find Roll No or Name..."
                    className="pl-8 pr-7 h-8 text-xs"
                  />
                  {seatSearch && (
                    <button
                      type="button"
                      onClick={() => setSeatSearch("")}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowNamesOnChart((v) => !v)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  {showNamesOnChart ? "Roll + Name" : "Roll Only"}
                </button>
              </div>
            </div>

            {/* Front / Stage Indicator */}
            <div className="rounded-xl bg-slate-100 border border-slate-200 py-1.5 text-center text-[11px] font-semibold uppercase tracking-widest text-slate-500">
              Front of Classroom / Stage / Screen
            </div>

            <div className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
              <div className="space-y-2 min-w-max print:min-w-0 print:w-full">
                {workingLayout.rows.map((r, rIdx) => (
                  <div key={r.rowLabel} className="flex items-center gap-3 print:gap-2">
                    <span className="w-5 text-[11px] font-bold text-slate-400 shrink-0">
                      {r.rowLabel}
                    </span>

                    {Array.from({ length: workingLayout.sectionsCount }).map((_, secIdx) => {
                      const blockSeats = workingLayout.seats
                        .filter((s) => s.rowIndex === rIdx && s.sectionIndex === secIdx)
                        .sort((a, b) => a.seatIndexInRow - b.seatIndexInRow);

                      return (
                        <div
                          key={secIdx}
                          className="flex gap-1.5 p-1.5 rounded-lg bg-slate-50 border border-slate-200/70 print:gap-1 print:p-1"
                        >
                          {blockSeats.map((seat) => {
                            const sv =
                              seat.assignedRollNo !== null
                                ? sevakByRoll.get(seat.assignedRollNo)
                                : undefined;
                            const isMatch =
                              seat.assignedRollNo !== null &&
                              highlightedRolls.has(seat.assignedRollNo);
                            const isDragTarget = dragOverSeatId === seat.seatId;

                            return (
                              <div
                                key={seat.seatId}
                                draggable={seat.status === "Available"}
                                onDragStart={() => {
                                  setDraggedUnassignedRoll(null);
                                  setDraggedSeatId(seat.seatId);
                                }}
                                onDragEnd={() => {
                                  setDraggedSeatId(null);
                                  setDragOverSeatId(null);
                                  setDragOverUnassigned(false);
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  if (
                                    (draggedSeatId && draggedSeatId !== seat.seatId) ||
                                    draggedUnassignedRoll !== null
                                  ) {
                                    setDragOverSeatId(seat.seatId);
                                  }
                                }}
                                onDragLeave={() => {
                                  if (dragOverSeatId === seat.seatId) setDragOverSeatId(null);
                                }}
                                onDrop={() => handleDropOnSeat(seat.seatId)}
                                title={
                                  sv
                                    ? `${seat.seatId} · Roll ${sv.rollNo} · ${sv.fullName}${
                                        sv.hasGoggles ? " (Goggles)" : ""
                                      }`
                                    : `${seat.seatId} · ${seat.status}`
                                }
                                className={`w-[72px] rounded-lg border p-1 text-center transition select-none print:w-12 print:p-0.5 ${
                                  isDragTarget
                                    ? "ring-2 ring-blue-500 scale-105 border-blue-400 bg-blue-50"
                                    : isMatch
                                    ? "ring-2 ring-emerald-500 border-emerald-500 bg-emerald-50 text-emerald-900"
                                    : seat.status !== "Available"
                                    ? "bg-rose-50 border-rose-200 text-rose-700"
                                    : seat.isPinned
                                    ? "bg-amber-50 border-amber-400 text-amber-900 cursor-grab"
                                    : seat.assignedRollNo !== null
                                    ? "bg-blue-50 border-blue-300 text-blue-900 cursor-grab"
                                    : "bg-white border-slate-200 text-slate-600"
                                }`}
                              >
                                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                                  <span>{seat.seatId}</span>
                                  <div className="flex gap-1 print:hidden">
                                    {seat.status === "Available" && (
                                      <button
                                        type="button"
                                        title={seat.isPinned ? "Unpin Seat" : "Pin / Lock Seat"}
                                        onClick={() => toggleSeatPin(seat.seatId)}
                                        className={`cursor-pointer ${
                                          seat.isPinned
                                            ? "text-amber-600"
                                            : "text-slate-400 hover:text-slate-700"
                                        }`}
                                      >
                                        <Pin className="w-2.5 h-2.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title="Cycle Available / Reserved / Blocked"
                                      onClick={() => cycleSeatStatus(seat.seatId)}
                                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Ban className="w-2.5 h-2.5" />
                                    </button>
                                  </div>
                                </div>

                                {seat.status !== "Available" ? (
                                  <div className="text-[10px] font-semibold py-1.5">
                                    {seat.status}
                                  </div>
                                ) : seat.assignedRollNo !== null ? (
                                  <div className="space-y-0.5">
                                    <div className="flex items-center justify-center gap-1">
                                      <span className="text-sm font-extrabold font-mono">
                                        {seat.assignedRollNo}
                                      </span>
                                      <button
                                        type="button"
                                        title="Clear Seat"
                                        onClick={() => handleAssignRollToSeat(seat.seatId, "")}
                                        className="text-slate-400 hover:text-rose-600 cursor-pointer print:hidden"
                                      >
                                        <RotateCcw className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                    {showNamesOnChart && sv && (
                                      <div className="text-[10px] font-medium truncate opacity-80">
                                        {sv.fullName}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <select
                                    value=""
                                    onChange={(e) =>
                                      handleAssignRollToSeat(seat.seatId, e.target.value)
                                    }
                                    className="w-full text-[10px] border border-slate-200 rounded bg-slate-50 py-1 px-1 cursor-pointer print:hidden"
                                  >
                                    <option value="">Empty</option>
                                    {unassignedSevaks.map((u) => (
                                      <option key={u._id} value={u.rollNo}>
                                        {u.rollNo} — {u.fullName}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Unassigned Batch Sevaks Panel (Bidirectional Drag & Drop Target) */}
          <div
            onDragOver={(e) => {
              if (draggedSeatId) {
                e.preventDefault();
                setDragOverUnassigned(true);
              }
            }}
            onDragLeave={() => setDragOverUnassigned(false)}
            onDrop={(e) => {
              e.preventDefault();
              handleDropOnUnassignedPool();
            }}
            className={`bg-white dark:bg-[#111] rounded-2xl border p-5 space-y-3 transition print:hidden ${
              dragOverUnassigned
                ? "border-2 border-dashed border-blue-500 bg-blue-50/40 dark:bg-blue-950/20"
                : draggedSeatId
                ? "border-2 border-dashed border-amber-400"
                : "border-slate-200/80 dark:border-zinc-800 shadow-xs"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Unassigned Sevaks ({unassignedSevaks.length})
                </h2>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                {draggedSeatId
                  ? "Drop seated Sevak here to unassign and empty their seat"
                  : "Drag any chip onto a seat, click to auto-place, or drag a seat back here"}
              </span>
            </div>

            {unassignedSevaks.length === 0 ? (
              <p className="text-xs text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 dark:text-emerald-300 rounded-xl px-4 py-2.5 font-medium">
                {draggedSeatId
                  ? "Drop here to unassign this Sevak from their current seat."
                  : "All eligible Sevaks in this batch are assigned seats."}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
                {unassignedSevaks.map((sv) => (
                  <button
                    key={sv._id}
                    type="button"
                    draggable
                    onDragStart={() => {
                      setDraggedSeatId(null);
                      setDraggedUnassignedRoll(sv.rollNo);
                    }}
                    onDragEnd={() => {
                      setDraggedUnassignedRoll(null);
                      setDragOverSeatId(null);
                    }}
                    onClick={() => quickAssignToNextOpenSeat(sv)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#171717] hover:bg-blue-50 hover:border-blue-300 px-3 py-1.5 text-xs transition cursor-grab active:cursor-grabbing"
                  >
                    <span className="font-mono font-bold text-blue-600">#{sv.rollNo}</span>
                    <span className="font-medium text-slate-800 dark:text-zinc-200">{sv.fullName}</span>
                    {sv.hasGoggles && (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                        Specs
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Classroom Map Dialog */}
      <Dialog
        open={mapModalOpen}
        onOpenChange={(open) => {
          if (!open && !savingMap) setMapModalOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              {editingMapId ? "Edit Classroom Grid" : "Define New Classroom Map"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {editingMapId
                ? "Update hall name, notes, aisles, or row capacities. Existing seats matching the same ID stay preserved."
                : `Configure aisles and seats per row for Batch ${activeBatch || "—"}. Total seats: ${totalModalSeats}.`}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveClassroomMap} className="space-y-4 mt-2">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="hall-name" className="text-xs font-medium text-slate-700">
                  Classroom / Hall Name *
                </Label>
                <Input
                  id="hall-name"
                  required
                  value={mapName}
                  onChange={(e) => setMapName(e.target.value)}
                  placeholder="e.g. Main Sabhagruh Hall"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sections-count" className="text-xs font-medium text-slate-700">
                  Sections / Blocks
                </Label>
                <Input
                  id="sections-count"
                  type="number"
                  min={1}
                  max={6}
                  value={sectionsCount}
                  onChange={(e) => handleSectionsChange(Number(e.target.value))}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="benches-per-block" className="text-xs font-medium text-slate-700">
                  Benches / Block
                </Label>
                <Input
                  id="benches-per-block"
                  type="number"
                  min={1}
                  max={20}
                  value={defaultBenchesPerBlock}
                  onChange={(e) => handleDefaultBenchesChange(Number(e.target.value))}
                  title="Sets bench/seat count across all rows and blocks; customize individual blocks below if needed"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hall-notes" className="text-xs font-medium text-slate-700">
                Location / Notes (Optional)
              </Label>
              <Input
                id="hall-notes"
                value={mapNotes}
                onChange={(e) => setMapNotes(e.target.value)}
                placeholder="e.g. Ground Floor, Left Wing"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Rows &amp; Block Seat Counts ({totalModalSeats} total seats)
                </span>
                <button
                  type="button"
                  onClick={addRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row ({String.fromCharCode(65 + rows.length)})
                </button>
              </div>

              <div className="flex flex-wrap gap-3 max-h-60 overflow-y-auto p-1">
                {rows.map((r, rIdx) => (
                  <div
                    key={r.rowLabel}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Row {r.rowLabel}
                      </span>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(rIdx)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          title={`Remove Row ${r.rowLabel}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {r.sectionCounts.map((cnt, sIdx) => (
                        <div key={sIdx}>
                          <span className="block text-[10px] text-slate-500">
                            Block {sIdx + 1}
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={cnt}
                            onChange={(e) =>
                              updateRowSectionCount(rIdx, sIdx, Number(e.target.value))
                            }
                            className="w-14 h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter className="pt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingMap}
                onClick={() => setMapModalOpen(false)}
                className="rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingMap}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
              >
                {savingMap && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                {editingMapId ? "Save Classroom" : "Create Classroom"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Delete Classroom
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900">{deleteTarget?.name}</span>? All
              seating arrangements saved inside this hall will be removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl text-xs cursor-pointer"
            >
              No
            </Button>
            <Button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDeleteMap}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Yes, Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Audit History Dialog */}
      <Dialog open={showHistoryModal} onOpenChange={setShowHistoryModal}>
        <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Classroom Change History
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Saved actions for {workingLayout?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="divide-y divide-slate-100 text-xs mt-2">
            {(workingLayout?.history || []).length === 0 ? (
              <p className="py-6 text-center text-slate-400">No history recorded yet.</p>
            ) : (
              [...(workingLayout?.history || [])].reverse().map((h, i) => (
                <div key={i} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-800">{h.action}</p>
                    <p className="text-[11px] text-slate-500">By {h.updatedBy}</p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {h.timestamp ? new Date(h.timestamp).toLocaleString("en-IN") : ""}
                  </span>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
