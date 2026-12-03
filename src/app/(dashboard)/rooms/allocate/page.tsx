"use client";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import {
  ROOM_ALLOCATION_CRITERIA,
  pickNextVyavasthaNumber,
} from "@/lib/engines/roomAllocator";
import {
  downloadRoomListPdf,
  ROOM_PDF_COLUMN_DEFS,
  SEVAK_PDF_COLUMN_DEFS,
  type RoomPdfColumnKey,
  type SevakPdfColumnKey,
} from "@/lib/roomPdf";
import { Pagination } from "@/components/ui/Pagination";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MasterStringSelect } from "@/components/ui/MasterStringSelect";
import { AppSelect } from "@/components/ui/AppSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { RoomBoardSkeleton, TableRowsSkeleton } from "@/components/ui/PageSkeletons";
import {
  downloadFormattedExcel,
  downloadFormattedPdfTable,
} from "@/lib/exportUtils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  BedDouble,
  Upload,
  Wand2,
  UserCheck,
  History,
  Trash2,
  Plus,
  Pencil,
  X,
  Loader2,
  UserMinus,
  Search,
  Users,
  Download,
  FileText,
  ChevronDown,
  Check,
  GripVertical,
  RotateCcw,
  Save,
  ArrowLeftRight,
} from "lucide-react";

const DEFAULT_SIDES = ["Left Wing", "Right Wing"];
const PAGE_SIZE = 10;

interface SevakSummary {
  _id: string;
  ytkId: string;
  rollNumber?: number;
  talimBatch?: string;
  status?: string;
  personal?: {
    firstName?: string;
    lastName?: string;
    latestPhotoUrl?: string;
    sevakPhotoUrl?: string;
  };
}

interface RoomOccupant {
  _id: string;
  sevakId: SevakSummary | null;
  sleepingType: "Bed" | "Bedding" | string;
  vyavasthaNumber?: number | null;
  allocationType: string;
}

interface ActiveLeaderInfo {
  sevakId?: string;
  sevakName?: string;
  sevakYtkId?: string;
}

interface RoomRow {
  _id: string;
  roomConfiguration?: string;
  floor: string;
  side?: string;
  roomNumber: string;
  roomOccupancy: number;
  bedCount: number;
  beddingCount: number;
  totalSleepingCapacity: number;
  occupiedCount?: number;
  availableBeds: number;
  availableBedding: number;
  occupants?: RoomOccupant[];
  activeLeader?: ActiveLeaderInfo | null;
}

interface AllocationHistoryRow {
  _id: string;
  talimBatch?: string;
  sevakName: string;
  sevakYtkId: string;
  previousRoom?: string;
  previousSleepingType?: string;
  previousVyavasthaNumber?: number | null;
  newRoom: string;
  newSleepingType: string;
  newVyavasthaNumber?: number | null;
  allocationType: string;
  allocationDate?: string;
  createdAt?: string;
  updatedBy: string;
}

interface MasterOptionRow {
  name?: string;
}

type TabId = "master" | "allocate" | "roomwise" | "history";

interface BoardAssignment {
  roomId: string;
  sleepingType: "Bed" | "Bedding";
  vyavasthaNumber: number | null;
  isLeader?: boolean;
}

const DEFAULT_PDF_ROOM_COLS: RoomPdfColumnKey[] = [
  "srNo",
  "floor",
  "roomNumber",
  "side",
  "bedCount",
  "beddingCount",
  "occupiedCount",
  "activeLeader",
];

const DEFAULT_PDF_SEVAK_COLS: SevakPdfColumnKey[] = [
  "vyavasthaNumber",
  "rollNumber",
  "ytkId",
  "sevakName",
  "sleepingType",
];

function SevakAvatar({
  sevak,
  size = "md",
}: {
  sevak: SevakSummary;
  size?: "sm" | "md" | "lg";
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const avatarUrl = sevak.personal?.latestPhotoUrl || sevak.personal?.sevakPhotoUrl || "";
  const fullName =
    `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim() ||
    sevak.ytkId;
  const initial = (sevak.personal?.firstName?.[0] || sevak.ytkId?.[0] || "S").toUpperCase();
  const dim =
    size === "lg"
      ? "w-10 h-10 text-sm"
      : size === "md"
      ? "w-8 h-8 text-xs"
      : "w-7 h-7 text-[11px]";

  if (avatarUrl && failedUrl !== avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={fullName}
        onError={() => setFailedUrl(avatarUrl)}
        className={`${dim} rounded-full object-cover object-top border border-slate-200 bg-slate-100 shrink-0`}
      />
    );
  }

  return (
    <div
      title={fullName}
      className={`${dim} rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 font-bold flex items-center justify-center shrink-0`}
    >
      {initial}
    </div>
  );
}

export default function RoomManagementPage() {
  const { selectedBatch } = useBatch();
  const [tab, setTab] = useState<TabId>("master");
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [sevaks, setSevaks] = useState<SevakSummary[]>([]);
  const [allocHistory, setAllocHistory] = useState<AllocationHistoryRow[]>([]);
  const [floorOptions, setFloorOptions] = useState<string[]>([]);
  const [sideOptions, setSideOptions] = useState<string[]>(DEFAULT_SIDES);
  const [configOptions, setConfigOptions] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [allocHistoryPage, setAllocHistoryPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    action: (() => Promise<void>) | null;
  }>({ open: false, title: "", description: "", confirmLabel: "Confirm", action: null });
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Room Master Form & Edit state
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [savingRoom, setSavingRoom] = useState(false);
  const [uploadingBulk, setUploadingBulk] = useState(false);
  const [roomForm, setRoomForm] = useState({
    roomConfiguration: "",
    floor: "",
    side: "Left Wing",
    roomNumber: "",
    roomOccupancy: 6,
    bedCount: 4,
    beddingCount: 2,
  });

  // Interactive Room Allocation Board State
  const [manualRoomId, setManualRoomId] = useState("");
  const [boardDraft, setBoardDraft] = useState<Record<string, BoardAssignment> | null>(null);
  const [savingBoard, setSavingBoard] = useState(false);
  const [autoPanelOpen, setAutoPanelOpen] = useState(true);
  const [boardSevakSearch, setBoardSevakSearch] = useState("");
  const [boardRoomSearch, setBoardRoomSearch] = useState("");
  const [boardFloorFilter, setBoardFloorFilter] = useState("");
  const [boardSideFilter, setBoardSideFilter] = useState("");
  const [unassignedSelectedIds, setUnassignedSelectedIds] = useState<string[]>([]);
  const [draggedBoardSevakId, setDraggedBoardSevakId] = useState<string | null>(null);
  const [dragOverBoardRoomId, setDragOverBoardRoomId] = useState<string | null>(null);
  const [dragOverBoardSevakId, setDragOverBoardSevakId] = useState<string | null>(null);
  const [dragOverBoardUnassigned, setDragOverBoardUnassigned] = useState(false);

  // PDF Export Customization Modal State
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfTitle, setPdfTitle] = useState("Yuva Talim Kendra — Room List");
  const [pdfOrientation, setPdfOrientation] = useState<"portrait" | "landscape">("landscape");
  const [pdfRoomStatus, setPdfRoomStatus] = useState<"ALL" | "OCCUPIED" | "VACANCY">("ALL");
  const [pdfFloor, setPdfFloor] = useState("");
  const [pdfSide, setPdfSide] = useState("");
  const [pdfRoomColumns, setPdfRoomColumns] = useState<RoomPdfColumnKey[]>(DEFAULT_PDF_ROOM_COLS);
  const [pdfIncludeSevaks, setPdfIncludeSevaks] = useState(true);
  const [pdfSevakColumns, setPdfSevakColumns] =
    useState<SevakPdfColumnKey[]>(DEFAULT_PDF_SEVAK_COLS);

  // Vyavastha update loading & edit state
  const [updatingVyavasthaId, setUpdatingVyavasthaId] = useState<string | null>(null);
  const [editingVyavasthaSevakId, setEditingVyavasthaSevakId] = useState<string | null>(null);
  const [vyavasthaDraft, setVyavasthaDraft] = useState<number | "">("");

  // Auto Allocation State (No duration)
  const [allocatingAuto, setAllocatingAuto] = useState(false);
  const [selectedCriteria, setSelectedCriteria] = useState<string[]>([
    "Different from Previous Roommates",
    "Room Vyavastha (Bed / Bedding)",
    "Kshetra",
  ]);
  const [excludedRoomIds, setExcludedRoomIds] = useState<string[]>([]);
  const [excludeDropdownOpen, setExcludeDropdownOpen] = useState(false);
  const [excludeRoomSearch, setExcludeRoomSearch] = useState("");
  const excludeDropdownRef = useRef<HTMLDivElement>(null);
  const [reshuffleAll, setReshuffleAll] = useState(false);

  // History Filters
  const [allocSearch, setAllocSearch] = useState("");
  const [allocRoomFilter, setAllocRoomFilter] = useState("");
  const [allocModeFilter, setAllocModeFilter] = useState("");
  const [allocTypeFilter, setAllocTypeFilter] = useState("");

  // Room-wise Sevaks & Inline Leader Assignment State
  const [roomwiseFloor, setRoomwiseFloor] = useState("");
  const [roomwiseSide, setRoomwiseSide] = useState("");
  const [selectedRoomwiseId, setSelectedRoomwiseId] = useState("");
  const [roomwiseAllSearch, setRoomwiseAllSearch] = useState("");
  const [showUnoccupiedPanel, setShowUnoccupiedPanel] = useState(false);
  const [unoccupiedTab, setUnoccupiedTab] = useState<"EMPTY" | "VACANT">("EMPTY");
  const [selectedLeaderSevakId, setSelectedLeaderSevakId] = useState("");
  const [savingLeader, setSavingLeader] = useState(false);

  const fetchAllSevaks = useCallback(async (batch: string): Promise<SevakSummary[]> => {
    const batchQuery = batch ? `&batch=${encodeURIComponent(batch)}` : "";
    const firstRes = await fetch(`/api/sevaks?page=1&limit=100${batchQuery}`);
    if (!firstRes.ok) return [];
    const firstData = (await firstRes.json()) as {
      sevaks?: SevakSummary[];
      totalPages?: number;
    };
    const collected: SevakSummary[] = Array.isArray(firstData.sevaks)
      ? [...firstData.sevaks]
      : [];
    const totalPages = Number(firstData.totalPages || 1);
    if (totalPages > 1) {
      const rest = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, idx) =>
          fetch(`/api/sevaks?page=${idx + 2}&limit=100${batchQuery}`).then((r) =>
            r.ok ? (r.json() as Promise<{ sevaks?: SevakSummary[] }>) : { sevaks: [] }
          )
        )
      );
      for (const pageData of rest) {
        if (Array.isArray(pageData?.sevaks)) collected.push(...pageData.sevaks);
      }
    }
    return collected.sort((a, b) => (a.rollNumber || 0) - (b.rollNumber || 0));
  }, []);

  const loadRoomBundle = useCallback(async () => {
    const batchParam = selectedBatch ? `?batch=${encodeURIComponent(selectedBatch)}` : "";
    const [rRes, sList, ahRes] = await Promise.all([
      fetch(`/api/room${batchParam}`).then(async (r) => (r.ok ? r.json() : [])),
      fetchAllSevaks(selectedBatch),
      fetch(`/api/room/allocate${batchParam}`).then(async (r) => (r.ok ? r.json() : [])),
    ]);
    return {
      rooms: Array.isArray(rRes) ? (rRes as RoomRow[]) : [],
      sevaks: Array.isArray(sList) ? sList : [],
      allocHistory: Array.isArray(ahRes) ? (ahRes as AllocationHistoryRow[]) : [],
    };
  }, [fetchAllSevaks, selectedBatch]);

  const refreshAll = useCallback(async () => {
    try {
      const data = await loadRoomBundle();
      setRooms(data.rooms);
      setSevaks(data.sevaks);
      setAllocHistory(data.allocHistory);
      if (selectedRoomwiseId) {
        const updatedRoom = data.rooms.find((r) => r._id === selectedRoomwiseId);
        setSelectedLeaderSevakId(
          updatedRoom?.activeLeader?.sevakId
            ? String(updatedRoom.activeLeader.sevakId)
            : ""
        );
      }
    } catch {
      toast.error("Failed to load room data.");
    } finally {
      setLoading(false);
    }
  }, [loadRoomBundle, selectedRoomwiseId]);

  useEffect(() => {
    let active = true;
    loadRoomBundle()
      .then((data) => {
        if (!active) return;
        setRooms(data.rooms);
        setSevaks(data.sevaks);
        setAllocHistory(data.allocHistory);
        setBoardDraft(null);
        setUnassignedSelectedIds([]);
        setAllocHistoryPage(1);
      })
      .catch(() => {
        if (active) toast.error("Failed to load room data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadRoomBundle]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/masters/FLOOR").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/masters/SIDE_WING").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/masters/ROOM_CONFIGURATION").then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([floors, sides, configs]) => {
        if (!active) return;
        if (Array.isArray(floors)) {
          setFloorOptions(
            (floors as MasterOptionRow[]).map((f) => f.name || "").filter(Boolean)
          );
        }
        if (Array.isArray(sides)) {
          const masterSides = (sides as MasterOptionRow[])
            .map((s) => s.name || "")
            .filter(Boolean);
          setSideOptions(Array.from(new Set([...DEFAULT_SIDES, ...masterSides])));
        }
        if (Array.isArray(configs)) {
          setConfigOptions(
            (configs as MasterOptionRow[]).map((c) => c.name || "").filter(Boolean)
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const resetRoomForm = () => {
    setEditingRoomId(null);
    setRoomForm({
      roomConfiguration: "",
      floor: "",
      side: sideOptions[0] || "Left Wing",
      roomNumber: "",
      roomOccupancy: 6,
      bedCount: 4,
      beddingCount: 2,
    });
  };

  const handleCapacityFieldChange = (field: "bedCount" | "beddingCount", value: number) => {
    const safeVal = Number.isNaN(value) ? 0 : Math.max(0, value);
    setRoomForm((prev) => {
      const prevTotal = prev.bedCount + prev.beddingCount;
      const nextBed = field === "bedCount" ? safeVal : prev.bedCount;
      const nextBedding = field === "beddingCount" ? safeVal : prev.beddingCount;
      const nextTotal = nextBed + nextBedding;
      return {
        ...prev,
        [field]: safeVal,
        roomOccupancy:
          prev.roomOccupancy === prevTotal && nextTotal >= 1 ? nextTotal : prev.roomOccupancy,
      };
    });
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRoom) return;

    const floor = roomForm.floor.trim();
    const roomNumber = roomForm.roomNumber.trim();
    const totalCap = roomForm.bedCount + roomForm.beddingCount;

    if (!floor || !roomNumber) {
      toast.error("Floor and Room Number are required.");
      return;
    }
    if (totalCap < 1) {
      toast.error("Total Sleeping Capacity (Bed + Bedding) must be at least 1.");
      return;
    }
    if (roomForm.roomOccupancy < 1) {
      toast.error("Max Occupancy must be at least 1.");
      return;
    }

    setSavingRoom(true);
    try {
      const res = await fetch("/api/room", {
        method: editingRoomId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingRoomId
            ? { id: editingRoomId, ...roomForm, floor, roomNumber }
            : { ...roomForm, floor, roomNumber }
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        roomNumber?: string;
      };
      if (!res.ok) {
        toast.error(data?.error || "Failed to save room.");
        return;
      }

      toast.success(
        editingRoomId
          ? `Room ${data.roomNumber || roomNumber} updated.`
          : `Room ${data.roomNumber || roomNumber} saved.`
      );
      if (editingRoomId) {
        resetRoomForm();
      } else {
        setRoomForm((prev) => ({ ...prev, roomNumber: "" }));
      }
      await refreshAll();
    } catch {
      toast.error("Network error while saving room.");
    } finally {
      setSavingRoom(false);
    }
  };

  const startEditRoom = (room: RoomRow) => {
    setEditingRoomId(room._id);
    setRoomForm({
      roomConfiguration: room.roomConfiguration || "",
      floor: room.floor || "",
      side: room.side || sideOptions[0] || "Left Wing",
      roomNumber: room.roomNumber || "",
      roomOccupancy: Number(room.roomOccupancy ?? 1),
      bedCount: Number(room.bedCount ?? 0),
      beddingCount: Number(room.beddingCount ?? 0),
    });
  };

  // Bulk CSV / Excel Upload Parser
  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingBulk(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

      if (!Array.isArray(rows) || rows.length === 0) {
        toast.error("No rows found in the uploaded file.");
        return;
      }

      const res = await fetch("/api/room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bulkRooms: rows }),
      });
      const result = (await res.json().catch(() => ({}))) as {
        error?: string;
        insertedCount?: number;
        errors?: string[];
      };
      if (!res.ok) {
        toast.error(result?.error || "Bulk upload failed.");
        return;
      }

      toast.success(`Imported ${result.insertedCount || 0} rooms.`);
      if (result.errors?.length) {
        toast.warning(`Skipped ${result.errors.length} row(s): ${result.errors[0]}`);
      }
      await refreshAll();
    } catch {
      toast.error("Failed to read or upload file.");
    } finally {
      setUploadingBulk(false);
    }
  };

  const handleDeleteRoom = (room: RoomRow) => {
    setConfirmState({
      open: true,
      title: `Delete Room ${room.roomNumber}?`,
      description: `Are you sure you want to delete Room ${room.roomNumber}? Any allocations in this room will be cleared.`,
      confirmLabel: "Delete Room",
      action: async () => {
        try {
          const res = await fetch(`/api/room?id=${room._id}`, { method: "DELETE" });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) {
            toast.error(data?.error || "Failed to delete room.");
            return;
          }
          if (editingRoomId === room._id) resetRoomForm();
          if (selectedRoomwiseId === room._id) {
            setSelectedRoomwiseId("");
            setSelectedLeaderSevakId("");
          }
          toast.success(`Room ${room.roomNumber} deleted.`);
          await refreshAll();
        } catch {
          toast.error("Network error while deleting room.");
        }
      },
    });
  };

  // Compute live allocation lookup per Sevak in active batch
  const sevakAllocationMap = useMemo(() => {
    const map: Record<
      string,
      {
        roomId: string;
        roomNumber: string;
        floor: string;
        sleepingType: string;
        vyavasthaNumber?: number | null;
        allocationType: string;
      }
    > = {};
    for (const r of rooms) {
      for (const occ of r.occupants || []) {
        const sid = occ.sevakId?._id;
        if (sid) {
          map[String(sid)] = {
            roomId: r._id,
            roomNumber: r.roomNumber,
            floor: r.floor,
            sleepingType: occ.sleepingType,
            vyavasthaNumber: occ.vyavasthaNumber ?? null,
            allocationType: occ.allocationType,
          };
        }
      }
    }
    return map;
  }, [rooms]);

  // Interactive Room Allocation Board state derivations & handlers
  const serverBoardMap = useMemo(() => {
    const map: Record<string, BoardAssignment> = {};
    for (const r of rooms) {
      const leaderId = r.activeLeader?.sevakId ? String(r.activeLeader.sevakId) : "";
      for (const occ of r.occupants || []) {
        const sid = occ.sevakId?._id ? String(occ.sevakId._id) : "";
        if (!sid) continue;
        map[sid] = {
          roomId: r._id,
          sleepingType: occ.sleepingType === "Bedding" ? "Bedding" : "Bed",
          vyavasthaNumber: occ.vyavasthaNumber ?? null,
          isLeader: Boolean(leaderId && leaderId === sid),
        };
      }
    }
    return map;
  }, [rooms]);

  const effectiveBoard = useMemo(
    () => boardDraft ?? serverBoardMap,
    [boardDraft, serverBoardMap]
  );

  const boardChangeCount = useMemo(() => {
    if (!boardDraft) return 0;
    const allIds = new Set([...Object.keys(serverBoardMap), ...Object.keys(boardDraft)]);
    let changes = 0;
    for (const id of allIds) {
      const prev = serverBoardMap[id];
      const next = boardDraft[id];
      if (!prev && !next) continue;
      if (
        !prev ||
        !next ||
        prev.roomId !== next.roomId ||
        prev.sleepingType !== next.sleepingType ||
        (prev.vyavasthaNumber ?? null) !== (next.vyavasthaNumber ?? null)
      ) {
        changes++;
      }
    }
    return changes;
  }, [boardDraft, serverBoardMap]);

  const roomsById = useMemo(() => {
    const map: Record<string, RoomRow> = {};
    for (const r of rooms) map[r._id] = r;
    return map;
  }, [rooms]);

  const sevaksById = useMemo(() => {
    const map: Record<string, SevakSummary> = {};
    for (const s of sevaks) map[s._id] = s;
    return map;
  }, [sevaks]);

  const sortedBoardRooms = useMemo(
    () =>
      [...rooms].sort((a, b) =>
        a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true })
      ),
    [rooms]
  );

  const boardOccupantsByRoom = useMemo(() => {
    const map: Record<string, { sevak: SevakSummary; assignment: BoardAssignment }[]> = {};
    for (const r of rooms) map[r._id] = [];

    for (const [sid, assignment] of Object.entries(effectiveBoard)) {
      const sevak = sevaksById[sid];
      if (!sevak || !map[assignment.roomId]) continue;
      map[assignment.roomId].push({ sevak, assignment });
    }

    for (const rId of Object.keys(map)) {
      map[rId].sort((a, b) => {
        const va = a.assignment.vyavasthaNumber ?? 9999;
        const vb = b.assignment.vyavasthaNumber ?? 9999;
        if (va !== vb) return va - vb;
        return (a.sevak.rollNumber || 0) - (b.sevak.rollNumber || 0);
      });
    }
    return map;
  }, [effectiveBoard, rooms, sevaksById]);

  const unassignedBoardSevaks = useMemo(() => {
    const q = boardSevakSearch.trim().toLowerCase();
    return sevaks.filter((s) => {
      if (effectiveBoard[s._id]) return false;
      if (!q) return true;
      const fullName = `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.toLowerCase();
      return (
        s.ytkId.toLowerCase().includes(q) ||
        fullName.includes(q) ||
        String(s.rollNumber || "").includes(q)
      );
    });
  }, [sevaks, effectiveBoard, boardSevakSearch]);

  const filteredBoardRooms = useMemo(() => {
    const q = boardRoomSearch.trim().toLowerCase();
    return sortedBoardRooms.filter((r) => {
      if (boardFloorFilter && r.floor !== boardFloorFilter) return false;
      if (boardSideFilter && (r.side || "") !== boardSideFilter) return false;
      if (!q) return true;
      if (
        r.roomNumber.toLowerCase().includes(q) ||
        r.floor.toLowerCase().includes(q) ||
        (r.side || "").toLowerCase().includes(q)
      ) {
        return true;
      }
      const occs = boardOccupantsByRoom[r._id] || [];
      return occs.some(({ sevak }) => {
        const fullName = `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.toLowerCase();
        return (
          sevak.ytkId.toLowerCase().includes(q) ||
          fullName.includes(q) ||
          String(sevak.rollNumber || "").includes(q)
        );
      });
    });
  }, [sortedBoardRooms, boardRoomSearch, boardFloorFilter, boardSideFilter, boardOccupantsByRoom]);

  const clearBoardDragState = () => {
    setDraggedBoardSevakId(null);
    setDragOverBoardRoomId(null);
    setDragOverBoardSevakId(null);
    setDragOverBoardUnassigned(false);
  };

  const assignSevakIntoDraft = useCallback(
    (
      draft: Record<string, BoardAssignment>,
      sevakId: string,
      targetRoomId: string
    ): { ok: true; changed: boolean } | { ok: false; error: string } => {
      const room = roomsById[targetRoomId];
      if (!room) return { ok: false, error: "Selected room was not found." };
      if (draft[sevakId]?.roomId === targetRoomId) {
        return { ok: true, changed: false };
      }

      const existingOccs = Object.entries(draft)
        .filter(([id, entry]) => entry.roomId === targetRoomId && id !== sevakId)
        .map(([, entry]) => entry);

      if (existingOccs.length >= room.roomOccupancy) {
        return {
          ok: false,
          error: `Room ${room.roomNumber} is full (${room.roomOccupancy}/${room.roomOccupancy}).`,
        };
      }

      const usedBeds = existingOccs.filter((o) => o.sleepingType === "Bed").length;
      const usedBedding = existingOccs.filter((o) => o.sleepingType === "Bedding").length;
      let sleepingType: "Bed" | "Bedding" = "Bed";
      if (usedBeds < room.bedCount) {
        sleepingType = "Bed";
      } else if (usedBedding < room.beddingCount) {
        sleepingType = "Bedding";
      } else {
        return {
          ok: false,
          error: `Room ${room.roomNumber} has no free Bed or Bedding slots left.`,
        };
      }

      const usedSet = new Set<number>(
        existingOccs
          .map((o) => Number(o.vyavasthaNumber || 0))
          .filter((n) => Number.isFinite(n) && n >= 1)
      );
      const vyavasthaNumber = pickNextVyavasthaNumber(room, sleepingType, usedSet);
      draft[sevakId] = {
        roomId: targetRoomId,
        sleepingType,
        vyavasthaNumber,
        isLeader: false,
      };
      return { ok: true, changed: true };
    },
    [roomsById]
  );

  const moveSevakOnBoard = (sevakId: string, targetRoomId: string) => {
    const base = boardDraft ?? serverBoardMap;
    const next: Record<string, BoardAssignment> = { ...base };

    if (!targetRoomId) {
      if (!next[sevakId]) return;
      delete next[sevakId];
      setBoardDraft(next);
      return;
    }

    const prevRoomId = next[sevakId]?.roomId;
    if (prevRoomId === targetRoomId) return;

    const result = assignSevakIntoDraft(next, sevakId, targetRoomId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (!result.changed) return;

    setBoardDraft(next);
    setUnassignedSelectedIds((prev) => prev.filter((id) => id !== sevakId));

    if (prevRoomId) {
      const sevakName =
        sevaksById[sevakId]?.personal?.firstName ||
        sevaksById[sevakId]?.ytkId ||
        "Sevak";
      const fromRoomNum = roomsById[prevRoomId]?.roomNumber || "?";
      const toRoomNum = roomsById[targetRoomId]?.roomNumber || "?";
      toast.success(
        `Moved ${sevakName} from Room ${fromRoomNum} to Room ${toRoomNum}.`
      );
    }
  };

  const swapSevaksOnBoard = (srcSevakId: string, dstSevakId: string) => {
    if (!srcSevakId || !dstSevakId || srcSevakId === dstSevakId) return;
    const base = boardDraft ?? serverBoardMap;
    const dst = base[dstSevakId];
    const src = base[srcSevakId];
    if (!dst || !src) return;

    const sameRoom = src.roomId === dst.roomId;
    const next: Record<string, BoardAssignment> = { ...base };
    const srcName = sevaksById[srcSevakId]?.personal?.firstName || sevaksById[srcSevakId]?.ytkId || "Sevak";
    const dstName = sevaksById[dstSevakId]?.personal?.firstName || sevaksById[dstSevakId]?.ytkId || "Sevak";

    next[srcSevakId] = {
      roomId: dst.roomId,
      sleepingType: dst.sleepingType,
      vyavasthaNumber: dst.vyavasthaNumber,
      isLeader: sameRoom ? src.isLeader : false,
    };
    next[dstSevakId] = {
      roomId: src.roomId,
      sleepingType: src.sleepingType,
      vyavasthaNumber: src.vyavasthaNumber,
      isLeader: sameRoom ? dst.isLeader : false,
    };

    if (sameRoom) {
      toast.success(`Swapped Vyavastha positions for ${srcName} and ${dstName}.`);
    } else {
      const srcRoomNum = roomsById[src.roomId]?.roomNumber || "?";
      const dstRoomNum = roomsById[dst.roomId]?.roomNumber || "?";
      toast.success(
        `Swapped ${srcName} (to Rm ${dstRoomNum}) and ${dstName} (to Rm ${srcRoomNum}).`
      );
    }

    setBoardDraft(next);
  };

  const toggleUnassignedCheck = (sevakId: string) => {
    setUnassignedSelectedIds((prev) =>
      prev.includes(sevakId) ? prev.filter((id) => id !== sevakId) : [...prev, sevakId]
    );
  };

  const handleBulkAssignUnassigned = () => {
    if (!manualRoomId) {
      toast.error("Please choose a destination room.");
      return;
    }
    const targetRoom = roomsById[manualRoomId];
    if (!targetRoom) {
      toast.error("Destination room not found.");
      return;
    }
    const idsToMove = unassignedSelectedIds.filter((id) => !effectiveBoard[id]);
    if (idsToMove.length === 0) {
      toast.error("Select at least one unassigned Sevak.");
      return;
    }

    const base = boardDraft ?? serverBoardMap;
    const next: Record<string, BoardAssignment> = { ...base };
    let moved = 0;

    for (const sid of idsToMove) {
      const res = assignSevakIntoDraft(next, sid, manualRoomId);
      if (!res.ok) {
        if (moved === 0) {
          toast.error(res.error);
          return;
        }
        toast.warning(
          `Moved ${moved} Sevak(s) to Room ${targetRoom.roomNumber}. Remaining ${idsToMove.length - moved} could not fit (room full).`
        );
        break;
      }
      if (res.changed) moved++;
    }

    if (moved > 0) {
      setBoardDraft(next);
      setUnassignedSelectedIds((prev) => prev.filter((id) => !next[id]));
      if (moved === idsToMove.length) {
        toast.success(`Assigned ${moved} Sevak(s) to Room ${targetRoom.roomNumber}. Click Save Changes to apply.`);
      }
    }
  };

  const handleDiscardBoardChanges = () => {
    setBoardDraft(null);
    setUnassignedSelectedIds([]);
    toast.info("Pending room board changes discarded.");
  };

  const handleSaveBoardChanges = async () => {
    if (savingBoard || boardChangeCount === 0) return;
    setSavingBoard(true);
    try {
      const allocations = Object.entries(effectiveBoard).map(([sevakId, entry]) => ({
        sevakId,
        roomId: entry.roomId,
        vyavasthaNumber: entry.vyavasthaNumber,
        sleepingType: entry.sleepingType,
      }));
      const res = await fetch("/api/room/allocate", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          talimBatch: selectedBatch,
          allocations,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        updatedCount?: number;
        removedCount?: number;
      };
      if (!res.ok) {
        toast.error(data?.error || "Failed to save room changes.");
        return;
      }
      toast.success(
        `Saved room changes (${data.updatedCount || 0} updated, ${data.removedCount || 0} unassigned).`
      );
      setBoardDraft(null);
      setUnassignedSelectedIds([]);
      await refreshAll();
    } catch {
      toast.error("Network error while saving room changes.");
    } finally {
      setSavingBoard(false);
    }
  };

  const handleAutoAllocate = async () => {
    if (allocatingAuto) return;
    setAllocatingAuto(true);
    try {
      const res = await fetch("/api/room/allocate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "Automatic",
          selectedCriteria,
          excludedRoomIds,
          reshuffleAll,
          talimBatch: selectedBatch,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        allocatedCount?: number;
      };
      if (!res.ok) {
        toast.error(data?.error || "Automatic allocation failed.");
        return;
      }
      toast.success(`Automatically allocated ${data.allocatedCount || 0} Sevaks. You can now fine-tune rooms below!`);
      setBoardDraft(null);
      setUnassignedSelectedIds([]);
      setAutoPanelOpen(false);
      await refreshAll();
    } catch {
      toast.error("Network error during automatic allocation.");
    } finally {
      setAllocatingAuto(false);
    }
  };

  const handleUpdateVyavastha = async (
    sevakId: string,
    roomId: string,
    vyavasthaNumber: number
  ) => {
    if (!sevakId || !roomId || updatingVyavasthaId) return;
    setUpdatingVyavasthaId(sevakId);
    try {
      const res = await fetch("/api/room/allocate", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sevakId,
          roomId,
          vyavasthaNumber,
          talimBatch: selectedBatch,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        swapped?: boolean;
      };
      if (!res.ok) {
        toast.error(data?.error || "Failed to update Vyavastha Number.");
        return;
      }
      toast.success(
        data?.swapped
          ? `Swapped Vyavastha ${vyavasthaNumber} successfully.`
          : `Vyavastha ${vyavasthaNumber} saved.`
      );
      setEditingVyavasthaSevakId(null);
      setVyavasthaDraft("");
      await refreshAll();
    } catch {
      toast.error("Network error while updating Vyavastha Number.");
    } finally {
      setUpdatingVyavasthaId(null);
    }
  };

  const handleUnallocateSevak = (sevakId: string, label: string) => {
    setConfirmState({
      open: true,
      title: "Remove Room Allocation?",
      description: `Are you sure you want to remove ${label} from this room?`,
      confirmLabel: "Remove",
      action: async () => {
        try {
          const res = await fetch(`/api/room/allocate?sevakId=${sevakId}`, {
            method: "DELETE",
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) {
            toast.error(data?.error || "Failed to remove allocation.");
            return;
          }
          toast.success(`${label} removed from room.`);
          await refreshAll();
        } catch {
          toast.error("Network error while removing allocation.");
        }
      },
    });
  };

  const handleSaveRoomLeader = async (roomId: string, sevakId: string) => {
    if (!roomId || savingLeader) return;
    setSavingLeader(true);
    try {
      const res = await fetch("/api/room/leader", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId,
          sevakId,
          talimBatch: selectedBatch,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        toast.error(data?.error || "Failed to update Room Leader.");
        return;
      }
      toast.success(data?.message || "Room Leader updated.");
      setSelectedLeaderSevakId(sevakId);
      await refreshAll();
    } catch {
      toast.error("Network error while updating Room Leader.");
    } finally {
      setSavingLeader(false);
    }
  };

  const selectRoomForRoomwise = (roomId: string) => {
    setSelectedRoomwiseId(roomId);
    if (roomId) setShowUnoccupiedPanel(false);
    setEditingVyavasthaSevakId(null);
    setVyavasthaDraft("");
    if (roomId === "__ALL__" || !roomId) {
      setSelectedLeaderSevakId("");
      return;
    }
    const found = rooms.find((r) => r._id === roomId);
    setSelectedLeaderSevakId(
      found?.activeLeader?.sevakId ? String(found.activeLeader.sevakId) : ""
    );
  };

  const allocatedCountInBatch = useMemo(
    () => sevaks.filter((s) => Boolean(sevakAllocationMap[s._id])).length,
    [sevaks, sevakAllocationMap]
  );

  // Room Master pagination
  const totalPages = Math.max(1, Math.ceil(rooms.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedRooms = rooms.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Filtered & Paginated History (10 per page)
  const allocHistoryRooms = useMemo(
    () =>
      Array.from(
        new Set(
          allocHistory
            .flatMap((h) => [h.newRoom, h.previousRoom || ""])
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [allocHistory]
  );

  const filteredAllocHistory = useMemo(() => {
    const q = allocSearch.trim().toLowerCase();
    return allocHistory.filter((h) => {
      if (allocRoomFilter && h.newRoom !== allocRoomFilter && h.previousRoom !== allocRoomFilter) {
        return false;
      }
      if (allocModeFilter && h.allocationType !== allocModeFilter) return false;
      if (allocTypeFilter && h.newSleepingType !== allocTypeFilter) return false;
      if (!q) return true;
      return (
        h.sevakName.toLowerCase().includes(q) ||
        h.sevakYtkId.toLowerCase().includes(q) ||
        h.newRoom.toLowerCase().includes(q) ||
        (h.previousRoom || "").toLowerCase().includes(q) ||
        h.updatedBy.toLowerCase().includes(q)
      );
    });
  }, [allocHistory, allocSearch, allocRoomFilter, allocModeFilter, allocTypeFilter]);

  const allocTotalPages = Math.max(1, Math.ceil(filteredAllocHistory.length / PAGE_SIZE));
  const currentAllocPage = Math.min(allocHistoryPage, allocTotalPages);
  const paginatedAllocHistory = filteredAllocHistory.slice(
    (currentAllocPage - 1) * PAGE_SIZE,
    currentAllocPage * PAGE_SIZE
  );

  const distinctFloors = useMemo(
    () =>
      Array.from(new Set(rooms.map((r) => r.floor).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [rooms]
  );

  const distinctSides = useMemo(
    () =>
      Array.from(new Set(rooms.map((r) => r.side || "").filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [rooms]
  );

  const filteredRoomsForDropdown = useMemo(() => {
    return rooms.filter((r) => {
      if (roomwiseFloor && r.floor !== roomwiseFloor) return false;
      if (roomwiseSide && (r.side || "") !== roomwiseSide) return false;
      return true;
    });
  }, [rooms, roomwiseFloor, roomwiseSide]);

  const quickRoomsPreview = useMemo(() => {
    const occupiedFirst = [...filteredRoomsForDropdown].sort(
      (a, b) => (b.occupants || []).length - (a.occupants || []).length
    );
    return occupiedFirst.slice(0, 6);
  }, [filteredRoomsForDropdown]);

  const activeRoomwiseRoom = useMemo(
    () =>
      selectedRoomwiseId && selectedRoomwiseId !== "__ALL__"
        ? rooms.find((r) => r._id === selectedRoomwiseId) || null
        : null,
    [rooms, selectedRoomwiseId]
  );

  const activeRoomwiseOccupants = useMemo(() => {
    if (!activeRoomwiseRoom) return [];
    return (activeRoomwiseRoom.occupants || [])
      .filter((o): o is RoomOccupant & { sevakId: SevakSummary } => Boolean(o.sevakId))
      .sort((a, b) => {
        const av =
          typeof a.vyavasthaNumber === "number"
            ? a.vyavasthaNumber
            : Number.MAX_SAFE_INTEGER;
        const bv =
          typeof b.vyavasthaNumber === "number"
            ? b.vyavasthaNumber
            : Number.MAX_SAFE_INTEGER;
        if (av !== bv) return av - bv;
        return (a.sevakId.rollNumber || 0) - (b.sevakId.rollNumber || 0);
      });
  }, [activeRoomwiseRoom]);

  const allRoomsOccupants = useMemo(() => {
    const q = roomwiseAllSearch.trim().toLowerCase();
    const list: {
      room: RoomRow;
      occ: RoomOccupant & { sevakId: SevakSummary };
    }[] = [];

    for (const r of filteredRoomsForDropdown) {
      const occs = (r.occupants || [])
        .filter((o): o is RoomOccupant & { sevakId: SevakSummary } => Boolean(o.sevakId))
        .sort((a, b) => {
          const av =
            typeof a.vyavasthaNumber === "number"
              ? a.vyavasthaNumber
              : Number.MAX_SAFE_INTEGER;
          const bv =
            typeof b.vyavasthaNumber === "number"
              ? b.vyavasthaNumber
              : Number.MAX_SAFE_INTEGER;
          if (av !== bv) return av - bv;
          return (a.sevakId.rollNumber || 0) - (b.sevakId.rollNumber || 0);
        });

      for (const occ of occs) {
        if (q) {
          const s = occ.sevakId;
          const fullName =
            `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.toLowerCase();
          const match =
            r.roomNumber.toLowerCase().includes(q) ||
            r.floor.toLowerCase().includes(q) ||
            s.ytkId.toLowerCase().includes(q) ||
            fullName.includes(q) ||
            String(s.rollNumber || "").includes(q);
          if (!match) continue;
        }
        list.push({ room: r, occ });
      }
    }
    return list;
  }, [filteredRoomsForDropdown, roomwiseAllSearch]);

  const unoccupiedRooms = useMemo(
    () =>
      filteredRoomsForDropdown.filter(
        (r) => (r.occupants || []).filter((o) => Boolean(o.sevakId)).length === 0
      ),
    [filteredRoomsForDropdown]
  );

  const partiallyVacantRooms = useMemo(
    () =>
      filteredRoomsForDropdown.filter((r) => {
        const count = (r.occupants || []).filter((o) => Boolean(o.sevakId)).length;
        return count > 0 && count < r.roomOccupancy;
      }),
    [filteredRoomsForDropdown]
  );

  const buildRoomwiseExportRows = () => {
    if (selectedRoomwiseId === "__ALL__") {
      return allRoomsOccupants.map(({ room, occ }) => {
        const s = occ.sevakId;
        const isLeader = room.activeLeader?.sevakId === s._id;
        return [
          room.floor,
          room.roomNumber,
          room.side || "",
          room.roomOccupancy,
          room.activeLeader?.sevakName || "",
          s.rollNumber ?? "",
          s.ytkId,
          `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.trim() +
            (isLeader ? " (Leader)" : ""),
          occ.sleepingType,
          occ.allocationType,
        ];
      });
    }

    if (!activeRoomwiseRoom) return [];
    if (activeRoomwiseOccupants.length === 0) {
      return [
        [
          activeRoomwiseRoom.floor,
          activeRoomwiseRoom.roomNumber,
          activeRoomwiseRoom.side || "",
          activeRoomwiseRoom.roomOccupancy,
          activeRoomwiseRoom.activeLeader?.sevakName || "",
          "",
          "",
          "(Empty Room)",
          "",
          "",
        ],
      ];
    }
    return activeRoomwiseOccupants.map((occ) => {
      const s = occ.sevakId;
      const isLeader = activeRoomwiseRoom.activeLeader?.sevakId === s._id;
      return [
        activeRoomwiseRoom.floor,
        activeRoomwiseRoom.roomNumber,
        activeRoomwiseRoom.side || "",
        activeRoomwiseRoom.roomOccupancy,
        activeRoomwiseRoom.activeLeader?.sevakName || "",
        s.rollNumber ?? "",
        s.ytkId,
        `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.trim() +
          (isLeader ? " (Leader)" : ""),
        occ.sleepingType,
        occ.allocationType,
      ];
    });
  };

  const ROOMWISE_HEADERS = [
    "Floor",
    "Room No",
    "Wing",
    "Max Occupancy",
    "Room Leader",
    "Roll No",
    "YTK ID",
    "Sevak Name",
    "Sleeping Type",
    "Mode",
  ];

  const handleExportRoomwise = () => {
    if (selectedRoomwiseId === "__ALL__") {
      downloadFormattedExcel({
        fileName: `All-Rooms-Sevaks${selectedBatch ? `-${selectedBatch}` : ""}.xlsx`,
        sheetName: "All Rooms Sevaks",
        title: "All Rooms — Sevak Occupancy List",
        subtitle: `${roomwiseFloor || "All Floors"} · ${roomwiseSide || "All Wings"}${
          selectedBatch ? ` · Batch ${selectedBatch}` : ""
        }`,
        headers: ROOMWISE_HEADERS,
        rows: buildRoomwiseExportRows(),
      });
      toast.success("Exported All Rooms Sevaks to Excel.");
      return;
    }

    if (!activeRoomwiseRoom) {
      toast.error("Please select a room first to export.");
      return;
    }
    downloadFormattedExcel({
      fileName: `Room-${activeRoomwiseRoom.roomNumber}-Sevaks${
        selectedBatch ? `-${selectedBatch}` : ""
      }.xlsx`,
      sheetName: `Room ${activeRoomwiseRoom.roomNumber}`,
      title: `Room ${activeRoomwiseRoom.roomNumber} Occupancy List`,
      subtitle: `${activeRoomwiseRoom.floor}${
        activeRoomwiseRoom.side ? ` · ${activeRoomwiseRoom.side}` : ""
      }${selectedBatch ? ` · Batch ${selectedBatch}` : ""}`,
      headers: ROOMWISE_HEADERS,
      rows: buildRoomwiseExportRows(),
    });
    toast.success(`Exported Room ${activeRoomwiseRoom.roomNumber} to Excel.`);
  };

  const handleExportRoomwisePdf = () => {
    if (selectedRoomwiseId === "__ALL__") {
      downloadFormattedPdfTable({
        fileName: `All-Rooms-Sevaks${selectedBatch ? `-${selectedBatch}` : ""}.pdf`,
        title: "All Rooms — Sevak Occupancy List",
        subtitle: `${roomwiseFloor || "All Floors"} · ${roomwiseSide || "All Wings"}${
          selectedBatch ? ` · Batch ${selectedBatch}` : ""
        }`,
        headers: [
          "Room No",
          "Floor",
          "Roll No",
          "YTK ID",
          "Sevak Name",
          "Type",
          "Leader",
        ],
        rows: buildRoomwiseExportRows().map((r) => [
          r[1],
          r[0],
          r[5],
          r[6],
          r[7],
          r[8],
          r[4],
        ]),
        orientation: "landscape",
      });
      toast.success("Downloaded All Rooms Sevaks PDF.");
      return;
    }

    if (!activeRoomwiseRoom) {
      toast.error("Please select a room first to export.");
      return;
    }
    downloadFormattedPdfTable({
      fileName: `Room-${activeRoomwiseRoom.roomNumber}-Sevaks${
        selectedBatch ? `-${selectedBatch}` : ""
      }.pdf`,
      title: `Room ${activeRoomwiseRoom.roomNumber} Occupants`,
      subtitle: `${activeRoomwiseRoom.floor}${
        activeRoomwiseRoom.side ? ` · ${activeRoomwiseRoom.side}` : ""
      }${selectedBatch ? ` · Batch ${selectedBatch}` : ""}`,
      headers: [
        "Roll No",
        "YTK ID",
        "Sevak Name",
        "Sleeping Type",
        "Mode",
        "Room Leader",
      ],
      rows: buildRoomwiseExportRows().map((r) => [
        r[5],
        r[6],
        r[7],
        r[8],
        r[9],
        r[4],
      ]),
      orientation: "portrait",
    });
    toast.success(`Downloaded Room ${activeRoomwiseRoom.roomNumber} PDF.`);
  };

  useEffect(() => {
    if (!excludeDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        excludeDropdownRef.current &&
        !excludeDropdownRef.current.contains(e.target as Node)
      ) {
        setExcludeDropdownOpen(false);
        setExcludeRoomSearch("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [excludeDropdownOpen]);

  const filteredExcludeRooms = useMemo(() => {
    const q = excludeRoomSearch.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.roomNumber.toLowerCase().includes(q) ||
        r.floor.toLowerCase().includes(q) ||
        (r.side || "").toLowerCase().includes(q)
    );
  }, [rooms, excludeRoomSearch]);

  const excludedRoomObjects = useMemo(
    () => rooms.filter((r) => excludedRoomIds.includes(r._id)),
    [rooms, excludedRoomIds]
  );

  const filteredPdfRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (pdfFloor && r.floor !== pdfFloor) return false;
      if (pdfSide && (r.side || "") !== pdfSide) return false;
      const occCount = (r.occupants || []).filter((o) => Boolean(o.sevakId)).length;
      if (pdfRoomStatus === "OCCUPIED" && occCount === 0) return false;
      if (pdfRoomStatus === "VACANCY" && occCount >= r.roomOccupancy) return false;
      return true;
    });
  }, [rooms, pdfFloor, pdfSide, pdfRoomStatus]);

  const filteredPdfSevakCount = useMemo(
    () =>
      filteredPdfRooms.reduce(
        (sum, r) => sum + (r.occupants || []).filter((o) => Boolean(o.sevakId)).length,
        0
      ),
    [filteredPdfRooms]
  );

  const togglePdfRoomCol = (key: RoomPdfColumnKey) => {
    setPdfRoomColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const togglePdfSevakCol = (key: SevakPdfColumnKey) => {
    setPdfSevakColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleDownloadPdf = () => {
    if (filteredPdfRooms.length === 0) {
      toast.error("No rooms match your PDF filter criteria.");
      return;
    }
    if (pdfRoomColumns.length === 0) {
      toast.error("Please select at least one Room field to include in the PDF.");
      return;
    }
    if (pdfIncludeSevaks && pdfSevakColumns.length === 0) {
      toast.error("Please select at least one Sevak field or uncheck Include Allocated Sevaks.");
      return;
    }

    const filterParts = [
      pdfFloor || "All Floors",
      pdfSide || "All Wings",
      pdfRoomStatus === "OCCUPIED"
        ? "Occupied Only"
        : pdfRoomStatus === "VACANCY"
        ? "Has Vacancy"
        : "All Statuses",
    ];

    downloadRoomListPdf({
      title: pdfTitle.trim() || "Yuva Talim Kendra — Room List",
      batchLabel: selectedBatch ? `Batch ${selectedBatch}` : "All Batches",
      filterSummary: filterParts.join(" · "),
      orientation: pdfOrientation,
      rooms: filteredPdfRooms,
      roomColumns: pdfRoomColumns,
      includeSevaks: pdfIncludeSevaks,
      sevakColumns: pdfSevakColumns,
    });
    toast.success("Room list PDF downloaded.");
    setPdfDialogOpen(false);
  };

  const tabs: { id: TabId; label: string; icon: typeof BedDouble }[] = [
    { id: "master", label: "1. Room Master & Bulk Upload", icon: BedDouble },
    { id: "allocate", label: "2. Room Allocation & Auto", icon: Wand2 },
    { id: "roomwise", label: "3. Room-wise Sevaks", icon: Users },
    { id: "history", label: "4. Allocation History", icon: History },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Room Master & Allocation</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure Bed/Bedding capacities, assign Vyavastha numbers, export custom PDFs, and manage Room Leaders.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPdfDialogOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs cursor-pointer transition"
        >
          <FileText className="w-3.5 h-3.5" />
          Export Room List PDF
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === t.id
                  ? "bg-blue-600 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ROOM MASTER */}
      {tab === "master" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleSaveRoom}
              className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {editingRoomId ? "Edit Room" : "Add Room Manually"}
                </h2>
                {editingRoomId ? (
                  <button
                    type="button"
                    onClick={resetRoomForm}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Cancel
                  </button>
                ) : (
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 cursor-pointer hover:underline">
                    {uploadingBulk ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {uploadingBulk ? "Importing..." : "Bulk CSV/XLSX"}
                    <input
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      disabled={uploadingBulk}
                      onChange={handleBulkUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <MasterStringSelect
                    label="Floor"
                    category="FLOOR"
                    required
                    placeholder="3rd Floor"
                    extraOptions={floorOptions}
                    value={roomForm.floor}
                    onChange={(val) => setRoomForm({ ...roomForm, floor: val })}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Room Number *</label>
                  <input
                    required
                    placeholder="301"
                    value={roomForm.roomNumber}
                    onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <MasterStringSelect
                    label="Side / Wing"
                    category="SIDE_WING"
                    placeholder="Select Side / Wing"
                    extraOptions={sideOptions}
                    value={roomForm.side}
                    onChange={(val) => setRoomForm({ ...roomForm, side: val })}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Max Occupancy *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={roomForm.roomOccupancy}
                    onChange={(e) =>
                      setRoomForm({
                        ...roomForm,
                        roomOccupancy: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Bed Count *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={roomForm.bedCount}
                    onChange={(e) =>
                      handleCapacityFieldChange("bedCount", Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Bedding Count *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={roomForm.beddingCount}
                    onChange={(e) =>
                      handleCapacityFieldChange("beddingCount", Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Room Configuration (Optional)
                  </label>
                  <input
                    list="room-config-options"
                    placeholder="Leave blank if not needed"
                    value={roomForm.roomConfiguration}
                    onChange={(e) =>
                      setRoomForm({ ...roomForm, roomConfiguration: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <datalist id="room-config-options">
                    {configOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-blue-50 text-blue-800 text-xs font-semibold flex justify-between">
                <span>Total Sleeping Capacity (Bed + Bedding):</span>
                <span>{roomForm.bedCount + roomForm.beddingCount}</span>
              </div>

              <button
                type="submit"
                disabled={savingRoom}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {savingRoom ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {savingRoom
                  ? "Saving..."
                  : editingRoomId
                  ? "Update Room"
                  : "Save Room"}
              </button>
            </form>

            {/* Room List Table */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="py-3 px-4">Sr. No</th>
                      <th className="py-3 px-4">Floor</th>
                      <th className="py-3 px-4">Room No</th>
                      <th className="py-3 px-4">Side</th>
                      <th className="py-3 px-4">Beds (Avail/Tot)</th>
                      <th className="py-3 px-4">Bedding (Avail/Tot)</th>
                      <th className="py-3 px-4">Occupied / Max</th>
                      <th className="py-3 px-4">Leader</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {loading ? (
                      <TableRowsSkeleton rows={6} cols={9} />
                    ) : paginatedRooms.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          No rooms configured yet. Add a room on the left or upload CSV/XLSX.
                        </td>
                      </tr>
                    ) : (
                      paginatedRooms.map((r, i) => (
                        <tr key={r._id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4">{(currentPage - 1) * PAGE_SIZE + i + 1}</td>
                          <td className="py-3 px-4 font-medium">{r.floor}</td>
                          <td className="py-3 px-4 font-bold text-blue-600">{r.roomNumber}</td>
                          <td className="py-3 px-4">{r.side || "—"}</td>
                          <td className="py-3 px-4">
                            {r.availableBeds} / {r.bedCount}
                          </td>
                          <td className="py-3 px-4">
                            {r.availableBedding} / {r.beddingCount}
                          </td>
                          <td className="py-3 px-4 font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                selectRoomForRoomwise(r._id);
                                setTab("roomwise");
                              }}
                              title="View Sevaks in this room"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 cursor-pointer transition"
                            >
                              {(r.occupants || []).length} / {r.roomOccupancy}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-emerald-700 font-medium">
                            {r.activeLeader?.sevakName || "—"}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditRoom(r)}
                                title="Edit Room"
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRoom(r)}
                                title="Delete Room"
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={currentPage}
                totalPages={totalPages}
                totalItems={rooms.length}
                onPageChange={setPage}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUTOMATIC ALLOCATION + INTERACTIVE DRAG-AND-DROP & DROPDOWN BOARD */}
      {tab === "allocate" && (
        <div className="space-y-5">
          {/* Collapsible 16-Criteria Automatic Allocation */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => setAutoPanelOpen((prev) => !prev)}
              className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                  <Wand2 className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    2.1 Automatic Room Allocation (16 Criteria)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {selectedCriteria.length} criteria enabled · {excludedRoomIds.length} excluded ·{" "}
                    {sevaks.length - allocatedCountInBatch} unallocated Sevaks
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                  {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    autoPanelOpen ? "rotate-180" : ""
                  }`}
                />
              </div>
            </button>

            {autoPanelOpen && (
              <div className="px-5 pb-5 pt-4 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column: 16 Criteria Grid */}
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Selection Criteria ({selectedCriteria.length}/{ROOM_ALLOCATION_CRITERIA.length})
                    </span>
                    <div className="flex items-center gap-2 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setSelectedCriteria([...ROOM_ALLOCATION_CRITERIA])}
                        className="text-blue-600 hover:underline cursor-pointer"
                      >
                        Select All
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCriteria([
                            "Different from Previous Roommates",
                            "Room Vyavastha (Bed / Bedding)",
                            "Kshetra",
                          ])
                        }
                        className="text-slate-600 hover:underline cursor-pointer"
                      >
                        Recommended
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => setSelectedCriteria([])}
                        className="text-rose-600 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ROOM_ALLOCATION_CRITERIA.map((crit) => {
                      const checked = selectedCriteria.includes(crit);
                      return (
                        <label
                          key={crit}
                          className={`flex items-start gap-2.5 px-3 py-2 rounded-xl border text-xs cursor-pointer transition ${
                            checked
                              ? "bg-blue-50/70 border-blue-200 text-blue-950 font-medium"
                              : "bg-slate-50/60 border-slate-200/80 text-slate-700 hover:bg-white"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedCriteria((prev) =>
                                checked ? prev.filter((c) => c !== crit) : [...prev, crit]
                              )
                            }
                            className="mt-0.5 rounded border-slate-300 text-blue-600 shrink-0"
                          />
                          <span className="leading-snug">{crit}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Room Exclusions, Reshuffle & Run CTA */}
                <div className="lg:col-span-5 space-y-4 rounded-2xl border border-slate-200/90 bg-slate-50/60 p-4">
                  {/* Searchable Dropdown for Rooms Excluded from Auto Allocation */}
                  <div ref={excludeDropdownRef} className="space-y-2 relative">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-800">
                        Exclude Rooms (Reserved / Skip)
                      </label>
                      <span className="text-[11px] text-slate-500">
                        {excludedRoomIds.length} excluded ·{" "}
                        {Math.max(0, rooms.length - excludedRoomIds.length)} active
                      </span>
                    </div>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setExcludeDropdownOpen((prev) => !prev)}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-left flex items-center justify-between gap-2 hover:border-slate-400 focus:border-blue-600 focus:outline-none cursor-pointer"
                      >
                        <span
                          className={
                            excludedRoomIds.length > 0
                              ? "font-semibold text-rose-700 truncate"
                              : "text-slate-400 truncate"
                          }
                        >
                          {excludedRoomIds.length > 0
                            ? `${excludedRoomIds.length} room(s) excluded`
                            : "Select rooms to exclude..."}
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          {excludedRoomIds.length > 0 && (
                            <span
                              role="button"
                              tabIndex={0}
                              title="Clear excluded rooms"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExcludedRoomIds([]);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setExcludedRoomIds([]);
                                }
                              }}
                              className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </span>
                          )}
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 transition-transform ${
                              excludeDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </span>
                      </button>

                      {excludeDropdownOpen && (
                        <div className="absolute z-40 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-1.5">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                            <input
                              type="text"
                              autoFocus
                              value={excludeRoomSearch}
                              onChange={(e) => setExcludeRoomSearch(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  setExcludeDropdownOpen(false);
                                  setExcludeRoomSearch("");
                                }
                              }}
                              placeholder="Search room number, floor, wing..."
                              className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs focus:bg-white focus:border-blue-600 focus:outline-none"
                            />
                          </div>

                          <div className="max-h-48 overflow-y-auto space-y-0.5">
                            {filteredExcludeRooms.length === 0 ? (
                              <div className="px-3 py-3 text-center text-xs text-slate-400">
                                No matching rooms found.
                              </div>
                            ) : (
                              filteredExcludeRooms.map((r) => {
                                const isExcluded = excludedRoomIds.includes(r._id);
                                return (
                                  <button
                                    key={r._id}
                                    type="button"
                                    onClick={() =>
                                      setExcludedRoomIds((prev) =>
                                        isExcluded
                                          ? prev.filter((id) => id !== r._id)
                                          : [...prev, r._id]
                                      )
                                    }
                                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                                      isExcluded
                                        ? "bg-rose-50 text-rose-800 font-semibold"
                                        : "text-slate-700 hover:bg-slate-50"
                                    }`}
                                  >
                                    <span className="truncate">
                                      Room {r.roomNumber} — {r.floor}
                                      {r.side ? ` (${r.side})` : ""}
                                    </span>
                                    {isExcluded && (
                                      <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                    )}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {excludedRoomObjects.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {excludedRoomObjects.map((r) => (
                          <span
                            key={r._id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold"
                          >
                            Rm {r.roomNumber}
                            <button
                              type="button"
                              onClick={() =>
                                setExcludedRoomIds((prev) => prev.filter((id) => id !== r._id))
                              }
                              title={`Include Room ${r.roomNumber}`}
                              className="hover:text-rose-950 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 space-y-1.5">
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-900 cursor-pointer">
                      <span className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={reshuffleAll}
                          onChange={(e) => setReshuffleAll(e.target.checked)}
                          className="rounded border-amber-300 text-amber-600"
                        />
                        Reshuffle All Active Rooms
                      </span>
                      <span className="text-[11px] font-medium text-amber-700">
                        {sevaks.length - allocatedCountInBatch} unallocated
                      </span>
                    </label>
                    <p className="text-[11px] text-amber-800/80 pl-5">
                      Leave unchecked to keep existing allocations and only place unallocated Sevaks.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={allocatingAuto || rooms.length - excludedRoomIds.length === 0}
                    onClick={handleAutoAllocate}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shadow-xs transition"
                  >
                    {allocatingAuto ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Wand2 className="w-4 h-4" />
                    )}
                    {allocatingAuto ? "Allocating Rooms..." : "Run Automatic Room Allocation"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 2.2 Interactive Drag-and-Drop & Dropdown Room Board */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
            {/* Board Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  2.2 Room Allocation Board (Assign &amp; Remove)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Drag &amp; drop any Sevak directly between rooms, from Unassigned into a room, or back to Unassigned. Drag onto a Sevak in the same room (or a full room) to swap, then click Save Changes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {boardChangeCount > 0 && (
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                    {boardChangeCount} pending change{boardChangeCount > 1 ? "s" : ""}
                  </span>
                )}
                {boardChangeCount > 0 && (
                  <button
                    type="button"
                    disabled={savingBoard}
                    onClick={handleDiscardBoardChanges}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Discard
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingBoard || boardChangeCount === 0}
                  onClick={handleSaveBoardChanges}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-45"
                >
                  {savingBoard ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {savingBoard
                    ? "Saving..."
                    : boardChangeCount > 0
                    ? `Save Changes (${boardChangeCount})`
                    : "All Saved"}
                </button>
              </div>
            </div>

            {/* Room Filter Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={boardRoomSearch}
                  onChange={(e) => setBoardRoomSearch(e.target.value)}
                  placeholder="Filter rooms or Sevak inside..."
                  className="w-full h-9 rounded-lg border border-slate-300 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <AppSelect
                value={boardFloorFilter}
                onValueChange={setBoardFloorFilter}
                aria-label="Filter board by floor"
                className="w-full h-9 rounded-lg text-xs"
                options={[
                  { value: "", label: "All Floors" },
                  ...Array.from(new Set(rooms.map((r) => r.floor).filter(Boolean))).map(
                    (f) => ({ value: f, label: f })
                  ),
                ]}
              />

              <AppSelect
                value={boardSideFilter}
                onValueChange={setBoardSideFilter}
                aria-label="Filter board by side or wing"
                className="w-full h-9 rounded-lg text-xs"
                options={[
                  { value: "", label: "All Sides / Wings" },
                  ...Array.from(
                    new Set(rooms.map((r) => r.side || "").filter(Boolean))
                  ).map((s) => ({ value: s, label: s })),
                ]}
              />

              <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-end gap-2">
                <span className="px-2 py-1 rounded-md bg-slate-100 font-medium">
                  Allocated: {Object.keys(effectiveBoard).length}/{sevaks.length}
                </span>
                <span className="px-2 py-1 rounded-md bg-amber-50 text-amber-800 font-medium">
                  Unassigned: {Math.max(0, sevaks.length - Object.keys(effectiveBoard).length)}
                </span>
              </div>
            </div>

            {/* 2-Column Interactive Drag & Drop Workspace */}
            {loading && rooms.length === 0 ? (
              <RoomBoardSkeleton />
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left Sticky Pool: Unassigned Sevaks */}
              <div
                onDragOver={(e) => {
                  if (!draggedBoardSevakId) return;
                  if (effectiveBoard[draggedBoardSevakId]) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDragOverBoardUnassigned(true);
                    setDragOverBoardRoomId(null);
                    setDragOverBoardSevakId(null);
                  }
                }}
                onDragLeave={(e) => {
                  const related = e.relatedTarget as Node | null;
                  if (related && e.currentTarget.contains(related)) return;
                  setDragOverBoardUnassigned(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sid = e.dataTransfer.getData("text/plain") || draggedBoardSevakId;
                  if (sid) moveSevakOnBoard(sid, "");
                  clearBoardDragState();
                }}
                className={`xl:col-span-4 xl:sticky xl:top-4 rounded-2xl border p-4 space-y-3 transition ${
                  dragOverBoardUnassigned
                    ? "border-amber-400 bg-amber-50/70 ring-2 ring-amber-300"
                    : "border-slate-200 bg-slate-50/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Unassigned Sevaks ({unassignedBoardSevaks.length})
                    </h3>
                    <p className="text-[10px] text-slate-500">
                      Drag to a room, pick room dropdown, or drop here to unassign
                    </p>
                  </div>
                  {unassignedBoardSevaks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = unassignedBoardSevaks.map((s) => s._id);
                        const allSelected = visibleIds.every((id) =>
                          unassignedSelectedIds.includes(id)
                        );
                        setUnassignedSelectedIds(allSelected ? [] : visibleIds);
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer shrink-0"
                    >
                      {unassignedBoardSevaks.every((s) => unassignedSelectedIds.includes(s._id))
                        ? "Deselect All"
                        : "Select All"}
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={boardSevakSearch}
                    onChange={(e) => setBoardSevakSearch(e.target.value)}
                    placeholder="Search unassigned YTK ID, Roll No, Name..."
                    className="w-full h-8 rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {/* Bulk Move Selected Unassigned Sevaks */}
                <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-200">
                  <AppSelect
                    value={manualRoomId}
                    onValueChange={setManualRoomId}
                    aria-label="Bulk target room"
                    className="flex-1 min-w-0 h-8 rounded-lg px-2 text-[11px]"
                    options={[
                      { value: "", label: "Bulk target room..." },
                      ...sortedBoardRooms.map((r) => {
                        const occ = (boardOccupantsByRoom[r._id] || []).length;
                        const free = Math.max(0, r.roomOccupancy - occ);
                        return {
                          value: r._id,
                          disabled: free === 0,
                          label: `Rm ${r.roomNumber} (${occ}/${r.roomOccupancy}${
                            free === 0 ? " — Full" : ` — ${free} free`
                          })`,
                        };
                      }),
                    ]}
                  />
                  <button
                    type="button"
                    disabled={!manualRoomId || unassignedSelectedIds.length === 0}
                    onClick={handleBulkAssignUnassigned}
                    className="h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    Move ({unassignedSelectedIds.length})
                  </button>
                </div>

                <div className="max-h-[580px] overflow-y-auto space-y-2 pr-0.5">
                  {unassignedBoardSevaks.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-white">
                      {Object.keys(effectiveBoard).length === sevaks.length
                        ? "All Sevaks are assigned to rooms."
                        : "No matching unassigned Sevaks."}
                    </div>
                  ) : (
                    unassignedBoardSevaks.map((s) => {
                      const fullName =
                        `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.trim();
                      const checked = unassignedSelectedIds.includes(s._id);
                      const isDragging = draggedBoardSevakId === s._id;
                      return (
                        <div
                          key={s._id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", s._id);
                            e.dataTransfer.effectAllowed = "move";
                            setDraggedBoardSevakId(s._id);
                          }}
                          onDragEnd={clearBoardDragState}
                          className={`p-2.5 rounded-xl border bg-white text-xs space-y-2 transition cursor-grab active:cursor-grabbing ${
                            isDragging
                              ? "opacity-45 border-blue-400"
                              : checked
                              ? "border-blue-400 bg-blue-50/50"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleUnassignedCheck(s._id)}
                              className="rounded border-slate-300 text-blue-600 shrink-0 cursor-pointer"
                            />
                            <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <SevakAvatar sevak={s} size="lg" />
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-slate-900 leading-snug break-words">
                                {fullName || s.ytkId}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {s.ytkId}
                                {s.rollNumber ? ` · Roll #${s.rollNumber}` : ""}
                              </div>
                            </div>
                          </div>
<<<<<<< HEAD

                          <select
                            aria-label={`Assign ${fullName || s.ytkId} to room`}
=======
                          <AppSelect
                            size="sm"
>>>>>>> 94ab153aae2572675cfb2643272c93f1996af3f4
                            value=""
                            onValueChange={(v) => {
                              if (v) moveSevakOnBoard(s._id, v);
                            }}
<<<<<<< HEAD
                            title="Assign to room"
                            className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white px-2.5 text-[11px] font-medium text-slate-700 cursor-pointer focus:border-blue-600 focus:outline-none"
                          >
                            <option value="">Assign to Room...</option>
                            {sortedBoardRooms.map((r) => {
                              const occ = (boardOccupantsByRoom[r._id] || []).length;
                              const free = Math.max(0, r.roomOccupancy - occ);
                              return (
                                <option key={r._id} value={r._id} disabled={free === 0}>
                                  Room {r.roomNumber} · {r.floor} ({occ}/{r.roomOccupancy}
                                  {free === 0 ? " — Full" : ` — ${free} free`})
                                </option>
                              );
                            })}
                          </select>
=======
                            title="Quick assign to room"
                            aria-label={`Assign ${fullName || s.ytkId} to room`}
                            align="end"
                            className="w-28 h-7 rounded-md border-slate-200 bg-slate-50 px-1.5 text-[10px] font-semibold text-slate-700 shrink-0"
                            options={[
                              { value: "", label: "Assign Rm..." },
                              ...sortedBoardRooms.map((r) => {
                                const occ = (boardOccupantsByRoom[r._id] || []).length;
                                const free = Math.max(0, r.roomOccupancy - occ);
                                return {
                                  value: r._id,
                                  disabled: free === 0,
                                  label: `Rm ${r.roomNumber} (${occ}/${r.roomOccupancy}${
                                    free === 0 ? " Full" : ""
                                  })`,
                                };
                              }),
                            ]}
                          />
>>>>>>> 94ab153aae2572675cfb2643272c93f1996af3f4
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Room Cards Grid */}
              <div className="xl:col-span-8">
                {filteredBoardRooms.length === 0 ? (
                  <div className="py-14 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                    No active rooms match your current filter.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredBoardRooms.map((r) => {
                      const occs = boardOccupantsByRoom[r._id] || [];
                      const isFull = occs.length >= r.roomOccupancy;
                      const freeSlots = Math.max(0, r.roomOccupancy - occs.length);
                      const usedBeds = occs.filter(
                        (o) => o.assignment.sleepingType === "Bed"
                      ).length;
                      const usedBedding = occs.filter(
                        (o) => o.assignment.sleepingType === "Bedding"
                      ).length;
                      const isDragOverRoom = dragOverBoardRoomId === r._id;
                      const isTargetHighlight = manualRoomId === r._id;

                      return (
                        <div
                          key={r._id}
                          onDragOver={(e) => {
                            if (!draggedBoardSevakId) return;
                            if (effectiveBoard[draggedBoardSevakId]?.roomId === r._id) {
                              return;
                            }
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            if (dragOverBoardRoomId !== r._id) setDragOverBoardRoomId(r._id);
                            if (dragOverBoardSevakId) setDragOverBoardSevakId(null);
                            setDragOverBoardUnassigned(false);
                          }}
                          onDragLeave={(e) => {
                            const related = e.relatedTarget as Node | null;
                            if (related && e.currentTarget.contains(related)) return;
                            if (dragOverBoardRoomId === r._id) setDragOverBoardRoomId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const sid =
                              e.dataTransfer.getData("text/plain") || draggedBoardSevakId;
                            if (sid) moveSevakOnBoard(sid, r._id);
                            clearBoardDragState();
                          }}
                          className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                            isDragOverRoom
                              ? isFull
                                ? "border-amber-400 bg-amber-50/40 ring-2 ring-amber-200"
                                : "border-blue-500 bg-blue-50/40 ring-2 ring-blue-200"
                              : isTargetHighlight
                              ? "border-blue-400 bg-blue-50/15"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          {/* Room Card Header */}
                          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-slate-900">
                                  Room {r.roomNumber}
                                </span>
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                  {r.floor}
                                  {r.side ? ` · ${r.side}` : ""}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                Bed {usedBeds}/{r.bedCount} · Bedding {usedBedding}/{r.beddingCount}
                              </p>
                            </div>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                occs.length === 0
                                  ? "bg-slate-100 text-slate-600"
                                  : isFull
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-blue-50 text-blue-700 border border-blue-200"
                              }`}
                            >
                              {occs.length} / {r.roomOccupancy}
                            </span>
                          </div>

                          {/* Occupants inside Room */}
                          <div className="space-y-1.5">
                            {occs.length === 0 ? (
                              <div className="py-5 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                                Empty room — drop Sevaks here
                              </div>
                            ) : (
                              occs.map(({ sevak, assignment }) => {
                                const fullName =
                                  `${sevak.personal?.firstName || ""} ${sevak.personal?.lastName || ""}`.trim();
                                const isDragging = draggedBoardSevakId === sevak._id;
                                const isSwapTarget =
                                  dragOverBoardSevakId === sevak._id &&
                                  draggedBoardSevakId !== sevak._id;
                                const orig = serverBoardMap[sevak._id];
                                const isModified =
                                  !orig ||
                                  orig.roomId !== assignment.roomId ||
                                  (orig.vyavasthaNumber ?? null) !==
                                    (assignment.vyavasthaNumber ?? null);

                                return (
                                  <div
                                    key={sevak._id}
                                    draggable
                                    onDragStart={(e) => {
                                      e.dataTransfer.setData("text/plain", sevak._id);
                                      e.dataTransfer.effectAllowed = "move";
                                      setDraggedBoardSevakId(sevak._id);
                                    }}
                                    onDragEnd={clearBoardDragState}
                                    onDragOver={(e) => {
                                      if (
                                        !draggedBoardSevakId ||
                                        draggedBoardSevakId === sevak._id
                                      ) {
                                        return;
                                      }
                                      const srcAssignment = effectiveBoard[draggedBoardSevakId];
                                      const canSameRoomSwap = srcAssignment?.roomId === r._id;
                                      const canCrossRoomSwap =
                                        Boolean(srcAssignment) &&
                                        srcAssignment.roomId !== r._id &&
                                        isFull;
                                      if (!canSameRoomSwap && !canCrossRoomSwap) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.stopPropagation();
                                      e.dataTransfer.dropEffect = "move";
                                      if (dragOverBoardSevakId !== sevak._id) {
                                        setDragOverBoardSevakId(sevak._id);
                                        setDragOverBoardRoomId(null);
                                      }
                                    }}
                                    onDragLeave={(e) => {
                                      const related = e.relatedTarget as Node | null;
                                      if (related && e.currentTarget.contains(related)) return;
                                      e.stopPropagation();
                                      if (dragOverBoardSevakId === sevak._id) {
                                        setDragOverBoardSevakId(null);
                                      }
                                    }}
                                    onDrop={(e) => {
                                      const srcId =
                                        e.dataTransfer.getData("text/plain") ||
                                        draggedBoardSevakId;
                                      if (!srcId || srcId === sevak._id) {
                                        clearBoardDragState();
                                        return;
                                      }
                                      const base = boardDraft ?? serverBoardMap;
                                      const srcAssignment = base[srcId];
                                      const canSameRoomSwap = srcAssignment?.roomId === r._id;
                                      const canCrossRoomSwap =
                                        Boolean(srcAssignment) &&
                                        srcAssignment.roomId !== r._id &&
                                        isFull;
                                      if (!canSameRoomSwap && !canCrossRoomSwap) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.stopPropagation();
                                      swapSevaksOnBoard(srcId, sevak._id);
                                      clearBoardDragState();
                                    }}
                                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-xs transition cursor-grab active:cursor-grabbing ${
                                      isDragging
                                        ? "opacity-45 border-blue-400 bg-blue-50"
                                        : isSwapTarget
                                        ? "border-violet-500 bg-violet-50 ring-2 ring-violet-300"
                                        : isModified
                                        ? "border-amber-300 bg-amber-50/50"
                                        : "border-slate-200 bg-slate-50/50 hover:bg-white"
                                    }`}
                                  >
                                    <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span
                                      className={`w-6 h-6 rounded-lg text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                        assignment.sleepingType === "Bed"
                                          ? "bg-blue-100 text-blue-800"
                                          : "bg-slate-200 text-slate-700"
                                      }`}
                                      title={`Vyavastha ${assignment.vyavasthaNumber ?? "-"} (${assignment.sleepingType})`}
                                    >
                                      {assignment.vyavasthaNumber ?? "-"}
                                    </span>
                                    <SevakAvatar sevak={sevak} size="sm" />

                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1 min-w-0">
                                        <span className="font-semibold text-slate-800 truncate">
                                          {fullName || sevak.ytkId}
                                        </span>
                                        {assignment.isLeader && (
                                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 shrink-0">
                                            Leader
                                          </span>
                                        )}
                                        {isSwapTarget && (
                                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-violet-700 shrink-0">
                                            <ArrowLeftRight className="w-2.5 h-2.5" />
                                            {draggedBoardSevakId &&
                                            effectiveBoard[draggedBoardSevakId]?.roomId !== r._id
                                              ? "Swap Rooms"
                                              : "Swap"}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-slate-500 truncate">
                                        {sevak.ytkId}
                                        {sevak.rollNumber ? ` · #${sevak.rollNumber}` : ""}
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => moveSevakOnBoard(sevak._id, "")}
                                      title="Remove from room (move to Unassigned)"
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-rose-600 bg-rose-50/70 hover:bg-rose-100 cursor-pointer shrink-0 transition"
                                    >
                                      <X className="w-3 h-3" />
                                      Remove
                                    </button>
                                  </div>
                                );
                              })
                            )}

                            {occs.length > 0 && freeSlots > 0 && (
                              <div className="py-1.5 text-center text-[10px] text-slate-400 border border-dashed border-slate-200 rounded-lg">
                                + Drop Sevak here ({freeSlots} slot{freeSlots > 1 ? "s" : ""} free)
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ROOM-WISE SEVAKS + INLINE ROOM LEADER ASSIGNMENT */}
      {tab === "roomwise" && (
        <div className="space-y-5">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-400">Active Rooms</p>
              {loading && rooms.length === 0 ? (
                <Skeleton className="h-7 w-12 mt-1 rounded-md bg-slate-200/80" />
              ) : (
                <p className="text-xl font-bold text-slate-900 mt-0.5">{rooms.length}</p>
              )}
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-400">Occupied Rooms</p>
              {loading && rooms.length === 0 ? (
                <Skeleton className="h-7 w-12 mt-1 rounded-md bg-blue-100" />
              ) : (
                <p className="text-xl font-bold text-blue-600 mt-0.5">
                  {rooms.filter((r) => (r.occupants || []).length > 0).length}
                </p>
              )}
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-400">
                Allocated Sevaks
              </p>
              {loading && rooms.length === 0 ? (
                <Skeleton className="h-7 w-12 mt-1 rounded-md bg-emerald-100" />
              ) : (
                <p className="text-xl font-bold text-emerald-600 mt-0.5">
                  {allocatedCountInBatch}
                </p>
              )}
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-400">
                Available Capacity
              </p>
              {loading && rooms.length === 0 ? (
                <Skeleton className="h-7 w-12 mt-1 rounded-md bg-amber-100" />
              ) : (
                <p className="text-xl font-bold text-amber-600 mt-0.5">
                  {rooms.reduce(
                    (acc, r) =>
                      acc + Math.max(0, r.roomOccupancy - (r.occupants || []).length),
                    0
                  )}
                </p>
              )}
            </div>
          </div>

          {/* Room Selector & Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 min-w-0 w-full sm:min-w-[260px]">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Filter by Floor
                  </label>
                  <AppSelect
                    value={roomwiseFloor}
                    onValueChange={setRoomwiseFloor}
                    aria-label="Filter roomwise by floor"
                    className="w-full h-9 rounded-lg text-xs"
                    options={[
                      { value: "", label: "All Floors" },
                      ...distinctFloors.map((f) => ({ value: f, label: f })),
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Filter by Wing
                  </label>
                  <AppSelect
                    value={roomwiseSide}
                    onValueChange={setRoomwiseSide}
                    aria-label="Filter roomwise by wing"
                    className="w-full h-9 rounded-lg text-xs"
                    options={[
                      { value: "", label: "All Wings" },
                      ...distinctSides.map((s) => ({ value: s, label: s })),
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Select Room *
                  </label>
                  <AppSelect
                    value={selectedRoomwiseId}
                    onValueChange={selectRoomForRoomwise}
                    aria-label="Select room to view Sevaks"
                    className="w-full h-9 rounded-lg border-blue-300 bg-blue-50/40 px-3 text-xs font-semibold text-slate-900"
                    options={[
                      { value: "", label: "Choose a Room to view Sevaks..." },
                      {
                        value: "__ALL__",
                        label: `All Rooms — View All Sevaks (${allocatedCountInBatch})`,
                      },
                      ...filteredRoomsForDropdown.map((r) => ({
                        value: r._id,
                        label: `Room ${r.roomNumber} (${r.floor}${
                          r.side ? ` • ${r.side}` : ""
                        }) — ${(r.occupants || []).length}/${r.roomOccupancy}`,
                      })),
                    ]}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowUnoccupiedPanel((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                    showUnoccupiedPanel
                      ? "bg-amber-600 text-white border-amber-600"
                      : unoccupiedRooms.length > 0
                      ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <BedDouble className="w-3.5 h-3.5" />
                  Unoccupied Rooms ({unoccupiedRooms.length})
                </button>

                {(activeRoomwiseRoom || selectedRoomwiseId === "__ALL__") && (
                  <>
                    <button
                      type="button"
                      onClick={handleExportRoomwise}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={handleExportRoomwisePdf}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Download PDF
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Quick-pick for All Rooms + a few individual rooms */}
            {quickRoomsPreview.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                <span className="text-[11px] font-medium text-slate-500">Quick select:</span>
                <button
                  type="button"
                  onClick={() => selectRoomForRoomwise("__ALL__")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                    selectedRoomwiseId === "__ALL__" && !showUnoccupiedPanel
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  All Rooms ({allocatedCountInBatch})
                </button>
                {quickRoomsPreview.map((r) => {
                  const isSelected = r._id === selectedRoomwiseId && !showUnoccupiedPanel;
                  return (
                    <button
                      key={r._id}
                      type="button"
                      onClick={() => selectRoomForRoomwise(r._id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        isSelected
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      Rm {r.roomNumber} ({(r.occupants || []).length}/{r.roomOccupancy})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Separate Unoccupied / Vacant Rooms Section */}
          {showUnoccupiedPanel && (
            <div className="bg-white rounded-2xl border border-amber-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-sm font-bold text-amber-950">
                    Unoccupied &amp; Vacant Rooms
                  </h3>
                  <div className="inline-flex rounded-lg border border-amber-200 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setUnoccupiedTab("EMPTY")}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        unoccupiedTab === "EMPTY"
                          ? "bg-amber-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Unoccupied ({unoccupiedRooms.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUnoccupiedTab("VACANT")}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        unoccupiedTab === "VACANT"
                          ? "bg-amber-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Partially Vacant ({partiallyVacantRooms.length})
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUnoccupiedPanel(false)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Close
                </button>
              </div>

              {(() => {
                const targetList =
                  unoccupiedTab === "EMPTY" ? unoccupiedRooms : partiallyVacantRooms;
                if (targetList.length === 0) {
                  return (
                    <div className="py-8 text-center text-xs text-slate-400">
                      {unoccupiedTab === "EMPTY"
                        ? "All filtered rooms currently have at least one Sevak allocated."
                        : "No partially vacant rooms found."}
                    </div>
                  );
                }
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4">Sr. No</th>
                          <th className="py-2.5 px-4">Floor</th>
                          <th className="py-2.5 px-4">Room No</th>
                          <th className="py-2.5 px-4">Wing</th>
                          <th className="py-2.5 px-4">Beds (Avail/Tot)</th>
                          <th className="py-2.5 px-4">Bedding (Avail/Tot)</th>
                          <th className="py-2.5 px-4">Occupied / Max</th>
                          <th className="py-2.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {targetList.map((r, idx) => (
                          <tr key={r._id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 text-slate-500">{idx + 1}</td>
                            <td className="py-2.5 px-4 font-medium">{r.floor}</td>
                            <td className="py-2.5 px-4 font-bold text-blue-600">
                              {r.roomNumber}
                            </td>
                            <td className="py-2.5 px-4">{r.side || "—"}</td>
                            <td className="py-2.5 px-4">
                              {r.availableBeds} / {r.bedCount}
                            </td>
                            <td className="py-2.5 px-4">
                              {r.availableBedding} / {r.beddingCount}
                            </td>
                            <td className="py-2.5 px-4 font-semibold">
                              {(r.occupants || []).length} / {r.roomOccupancy}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setManualRoomId(r._id);
                                    setTab("allocate");
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  Assign Sevaks
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}

          {/* ALL ROOMS SEVAKS VIEW OR SINGLE SELECTED ROOM VIEW */}
          {selectedRoomwiseId === "__ALL__" ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    All Rooms — Allocated Sevaks ({allRoomsOccupants.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Showing Sevaks across {filteredRoomsForDropdown.length} active room(s).
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={roomwiseAllSearch}
                    onChange={(e) => setRoomwiseAllSearch(e.target.value)}
                    placeholder="Filter by Room, Name, YTK ID..."
                    className="w-full h-8 rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs"
                  />
                </div>
              </div>

              {loading && rooms.length === 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4">Sr. No</th>
                        <th className="py-2.5 px-4">Room No</th>
                        <th className="py-2.5 px-4">Floor</th>
                        <th className="py-2.5 px-4">Vyavastha No</th>
                        <th className="py-2.5 px-4">Roll No</th>
                        <th className="py-2.5 px-4">YTK ID</th>
                        <th className="py-2.5 px-4">Sevak Name</th>
                        <th className="py-2.5 px-4">Sleeping Type</th>
                        <th className="py-2.5 px-4">Mode</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <TableRowsSkeleton rows={5} cols={10} />
                    </tbody>
                  </table>
                </div>
              ) : allRoomsOccupants.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-slate-400">
                  {roomwiseAllSearch.trim()
                    ? "No allocated Sevaks match your search."
                    : "No Sevaks are currently allocated to any room."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4">Sr. No</th>
                        <th className="py-2.5 px-4">Room No</th>
                        <th className="py-2.5 px-4">Floor</th>
                        <th className="py-2.5 px-4">Vyavastha No</th>
                        <th className="py-2.5 px-4">Roll No</th>
                        <th className="py-2.5 px-4">YTK ID</th>
                        <th className="py-2.5 px-4">Sevak Name</th>
                        <th className="py-2.5 px-4">Sleeping Type</th>
                        <th className="py-2.5 px-4">Mode</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {allRoomsOccupants.map(({ room, occ }, idx) => {
                        const s = occ.sevakId;
                        const name =
                          `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.trim();
                        const hasActiveLeader = Boolean(room.activeLeader?.sevakId);
                        const isLeader = room.activeLeader?.sevakId === s._id;
                        const totalSlots = Math.max(
                          room.roomOccupancy,
                          room.bedCount + room.beddingCount
                        );
                        return (
                          <tr key={occ._id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 text-slate-500">{idx + 1}</td>
                            <td className="py-2.5 px-4">
                              <button
                                type="button"
                                onClick={() => selectRoomForRoomwise(room._id)}
                                title={`Open Room ${room.roomNumber}`}
                                className="font-bold text-blue-600 hover:underline cursor-pointer"
                              >
                                {room.roomNumber}
                              </button>
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">{room.floor}</td>
                            <td className="py-2.5 px-4">
                              {editingVyavasthaSevakId === s._id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <AppSelect
                                    size="sm"
                                    value={vyavasthaDraft === "" ? "" : String(vyavasthaDraft)}
                                    disabled={updatingVyavasthaId === s._id}
                                    onValueChange={(v) =>
                                      setVyavasthaDraft(v ? Number(v) : "")
                                    }
                                    aria-label={`Edit Vyavastha number for ${s.ytkId}`}
                                    className="h-7 rounded-md border-blue-400 px-2 text-xs font-semibold"
                                    options={[
                                      { value: "", label: "Select" },
                                      ...Array.from({ length: totalSlots }, (_, slotIdx) => {
                                        const num = slotIdx + 1;
                                        return { value: String(num), label: String(num) };
                                      }),
                                    ]}
                                  />
                                  <button
                                    type="button"
                                    disabled={
                                      updatingVyavasthaId === s._id || !vyavasthaDraft
                                    }
                                    onClick={() => {
                                      if (vyavasthaDraft) {
                                        handleUpdateVyavastha(
                                          s._id,
                                          room._id,
                                          Number(vyavasthaDraft)
                                        );
                                      }
                                    }}
                                    className="h-7 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                                  >
                                    {updatingVyavasthaId === s._id ? "Saving..." : "Save"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={updatingVyavasthaId === s._id}
                                    onClick={() => {
                                      setEditingVyavasthaSevakId(null);
                                      setVyavasthaDraft("");
                                    }}
                                    title="Cancel"
                                    className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  <span className="font-semibold text-slate-800">
                                    {typeof occ.vyavasthaNumber === "number"
                                      ? occ.vyavasthaNumber
                                      : "—"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingVyavasthaSevakId(s._id);
                                      setVyavasthaDraft(occ.vyavasthaNumber ?? "");
                                    }}
                                    title="Edit Vyavastha No"
                                    className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">
                              {s.rollNumber ?? "—"}
                            </td>
                            <td className="py-2.5 px-4 font-mono font-semibold text-blue-600">
                              {s.ytkId}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-slate-800">
                              {name}
                              {isLeader && (
                                <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Room Leader
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4">{occ.sleepingType}</td>
                            <td className="py-2.5 px-4">{occ.allocationType}</td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                {!hasActiveLeader && (
                                  <button
                                    type="button"
                                    disabled={savingLeader}
                                    onClick={() => handleSaveRoomLeader(room._id, s._id)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Set Leader
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUnallocateSevak(s._id, `${s.ytkId} ${name}`.trim())
                                  }
                                  title="Remove from room"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : !activeRoomwiseRoom ? (
            !showUnoccupiedPanel && (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500">
                Select <strong>All Rooms</strong> or a specific room from the dropdown above to view Sevaks, or click <strong>Unoccupied Rooms</strong> to check empty rooms.
              </div>
            )
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              {/* Room Header */}
              <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-base font-bold text-blue-600">
                    Room {activeRoomwiseRoom.roomNumber}
                  </span>
                  <span className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                    {activeRoomwiseRoom.floor}
                  </span>
                  {activeRoomwiseRoom.side && (
                    <span className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                      {activeRoomwiseRoom.side}
                    </span>
                  )}
                  <span className="text-xs text-slate-600">
                    Beds: <strong>{activeRoomwiseRoom.availableBeds}</strong>/
                    {activeRoomwiseRoom.bedCount} • Bedding:{" "}
                    <strong>{activeRoomwiseRoom.availableBedding}</strong>/
                    {activeRoomwiseRoom.beddingCount} • Occupied:{" "}
                    <strong>
                      {activeRoomwiseOccupants.length}/{activeRoomwiseRoom.roomOccupancy}
                    </strong>
                    {activeRoomwiseRoom.bedCount > 0 && activeRoomwiseRoom.beddingCount > 0 && (
                      <span className="ml-2 text-[11px] text-slate-500">
                        (Vyavastha 1-{activeRoomwiseRoom.bedCount}: Bed,{" "}
                        {activeRoomwiseRoom.bedCount + 1}-
                        {activeRoomwiseRoom.bedCount + activeRoomwiseRoom.beddingCount}: Bedding)
                      </span>
                    )}
                  </span>
                </div>

                {/* Inline Room Leader Assignment */}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Room Leader:
                  </label>
                  <AppSelect
                    value={selectedLeaderSevakId}
                    onValueChange={setSelectedLeaderSevakId}
                    disabled={activeRoomwiseOccupants.length === 0 || savingLeader}
                    aria-label="Select Room Leader"
                    className="h-8 rounded-lg px-2.5 text-xs min-w-0 w-full sm:w-auto sm:min-w-[200px]"
                    options={[
                      { value: "", label: "-- No Active Leader --" },
                      ...activeRoomwiseOccupants.map((occ) => ({
                        value: occ.sevakId._id,
                        label: `${occ.sevakId.ytkId} - ${occ.sevakId.personal?.firstName || ""} ${
                          occ.sevakId.personal?.lastName || ""
                        } (${occ.sleepingType})`,
                      })),
                    ]}
                  />
                  <button
                    type="button"
                    disabled={activeRoomwiseOccupants.length === 0 || savingLeader}
                    onClick={() =>
                      handleSaveRoomLeader(activeRoomwiseRoom._id, selectedLeaderSevakId)
                    }
                    className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    {savingLeader ? "Saving..." : "Save Leader"}
                  </button>
                </div>
              </div>

              {/* Selected Room's Sevaks Table */}
              {activeRoomwiseOccupants.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-slate-400 space-y-2">
                  <p>No Sevaks allocated to Room {activeRoomwiseRoom.roomNumber} yet.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setManualRoomId(activeRoomwiseRoom._id);
                      setTab("allocate");
                    }}
                    className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Allocate Sevaks to Room {activeRoomwiseRoom.roomNumber}
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4">Sr. No</th>
                        <th className="py-2.5 px-4">Vyavastha No</th>
                        <th className="py-2.5 px-4">Roll No</th>
                        <th className="py-2.5 px-4">YTK ID</th>
                        <th className="py-2.5 px-4">Sevak Name</th>
                        <th className="py-2.5 px-4">Sleeping Type</th>
                        <th className="py-2.5 px-4">Mode</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeRoomwiseOccupants.map((occ, idx) => {
                        const s = occ.sevakId;
                        const name =
                          `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.trim();
                        const hasActiveLeader = Boolean(activeRoomwiseRoom.activeLeader?.sevakId);
                        const isLeader = activeRoomwiseRoom.activeLeader?.sevakId === s._id;
                        const totalSlots = Math.max(
                          activeRoomwiseRoom.roomOccupancy,
                          activeRoomwiseRoom.bedCount + activeRoomwiseRoom.beddingCount
                        );
                        return (
                          <tr key={occ._id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 text-slate-500">{idx + 1}</td>
                            <td className="py-2.5 px-4">
                              {editingVyavasthaSevakId === s._id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <AppSelect
                                    size="sm"
                                    value={vyavasthaDraft === "" ? "" : String(vyavasthaDraft)}
                                    disabled={updatingVyavasthaId === s._id}
                                    onValueChange={(v) =>
                                      setVyavasthaDraft(v ? Number(v) : "")
                                    }
                                    aria-label={`Edit Vyavastha number for ${s.ytkId}`}
                                    className="h-7 rounded-md border-blue-400 px-2 text-xs font-semibold"
                                    options={[
                                      { value: "", label: "Select" },
                                      ...Array.from({ length: totalSlots }, (_, slotIdx) => {
                                        const num = slotIdx + 1;
                                        return { value: String(num), label: String(num) };
                                      }),
                                    ]}
                                  />
                                  <button
                                    type="button"
                                    disabled={
                                      updatingVyavasthaId === s._id || !vyavasthaDraft
                                    }
                                    onClick={() => {
                                      if (vyavasthaDraft) {
                                        handleUpdateVyavastha(
                                          s._id,
                                          activeRoomwiseRoom._id,
                                          Number(vyavasthaDraft)
                                        );
                                      }
                                    }}
                                    className="h-7 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                                  >
                                    {updatingVyavasthaId === s._id ? "Saving..." : "Save"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={updatingVyavasthaId === s._id}
                                    onClick={() => {
                                      setEditingVyavasthaSevakId(null);
                                      setVyavasthaDraft("");
                                    }}
                                    title="Cancel"
                                    className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  <span className="font-semibold text-slate-800">
                                    {typeof occ.vyavasthaNumber === "number"
                                      ? occ.vyavasthaNumber
                                      : "—"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingVyavasthaSevakId(s._id);
                                      setVyavasthaDraft(occ.vyavasthaNumber ?? "");
                                    }}
                                    title="Edit Vyavastha No"
                                    className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">
                              {s.rollNumber ?? "—"}
                            </td>
                            <td className="py-2.5 px-4 font-mono font-semibold text-blue-600">
                              {s.ytkId}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-slate-800">
                              {name}
                              {isLeader && (
                                <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Room Leader
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4">{occ.sleepingType}</td>
                            <td className="py-2.5 px-4">{occ.allocationType}</td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                {!hasActiveLeader && (
                                  <button
                                    type="button"
                                    disabled={savingLeader}
                                    onClick={() =>
                                      handleSaveRoomLeader(activeRoomwiseRoom._id, s._id)
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Set Leader
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUnallocateSevak(s._id, `${s.ytkId} ${name}`.trim())
                                  }
                                  title="Remove from room"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ALLOCATION & LEADER AUDIT HISTORY (10 per page with filters & Next/Previous) */}
      {tab === "history" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="font-bold text-sm text-slate-900">
                Room Allocation Audit Log{" "}
                {selectedBatch ? `(Batch ${selectedBatch})` : "(All Batches)"}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-0 w-full sm:min-w-[200px] sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={allocSearch}
                    onChange={(e) => {
                      setAllocSearch(e.target.value);
                      setAllocHistoryPage(1);
                    }}
                    placeholder="Search Sevak, YTK ID, Room, Admin..."
                    className="w-full h-8 rounded-lg border border-slate-300 pl-8 pr-3 text-xs"
                  />
                </div>
                <AppSelect
                  value={allocRoomFilter}
                  onValueChange={(v) => {
                    setAllocRoomFilter(v);
                    setAllocHistoryPage(1);
                  }}
                  aria-label="Filter allocation history by room"
                  className="h-8 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All Rooms" },
                    ...allocHistoryRooms.map((rm) => ({
                      value: rm,
                      label: `Room ${rm}`,
                    })),
                  ]}
                />
                <AppSelect
                  value={allocModeFilter}
                  onValueChange={(v) => {
                    setAllocModeFilter(v);
                    setAllocHistoryPage(1);
                  }}
                  aria-label="Filter allocation history by mode"
                  className="h-8 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All Modes" },
                    { value: "Manual", label: "Manual" },
                    { value: "Automatic", label: "Automatic" },
                  ]}
                />
                <AppSelect
                  value={allocTypeFilter}
                  onValueChange={(v) => {
                    setAllocTypeFilter(v);
                    setAllocHistoryPage(1);
                  }}
                  aria-label="Filter allocation history by sleeping type"
                  className="h-8 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All Sleeping Types" },
                    { value: "Bed", label: "Bed" },
                    { value: "Bedding", label: "Bedding" },
                  ]}
                />
                {(allocSearch || allocRoomFilter || allocModeFilter || allocTypeFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAllocSearch("");
                      setAllocRoomFilter("");
                      setAllocModeFilter("");
                      setAllocTypeFilter("");
                      setAllocHistoryPage(1);
                    }}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Sevak</th>
                    <th className="py-2.5 px-4">Previous Room / Type</th>
                    <th className="py-2.5 px-4">New Room / Type</th>
                    <th className="py-2.5 px-4">Mode</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Updated By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedAllocHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        {allocSearch || allocRoomFilter || allocModeFilter || allocTypeFilter
                          ? "No allocation history matches the selected filters."
                          : "No room allocation history yet."}
                      </td>
                    </tr>
                  ) : (
                    paginatedAllocHistory.map((h) => {
                      const rawDate = h.allocationDate || h.createdAt;
                      const dateLabel = rawDate
                        ? format(new Date(rawDate), "dd MMM yyyy, hh:mm a")
                        : "—";
                      return (
                        <tr key={h._id}>
                          <td className="py-2.5 px-4 font-medium">
                            {h.sevakName} ({h.sevakYtkId})
                          </td>
                          <td className="py-2.5 px-4 text-slate-500">
                            {h.previousRoom
                              ? `${h.previousRoom} (${
                                  typeof h.previousVyavasthaNumber === "number"
                                    ? h.previousVyavasthaNumber
                                    : h.previousSleepingType
                                })`
                              : "—"}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-blue-600">
                            {h.newRoom} (
                            {typeof h.newVyavasthaNumber === "number"
                              ? h.newVyavasthaNumber
                              : h.newSleepingType}
                            )
                          </td>
                          <td className="py-2.5 px-4">{h.allocationType}</td>
                          <td className="py-2.5 px-4 text-slate-500">{dateLabel}</td>
                          <td className="py-2.5 px-4 text-slate-500">{h.updatedBy}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={currentAllocPage}
              totalPages={allocTotalPages}
              totalItems={filteredAllocHistory.length}
              onPageChange={setAllocHistoryPage}
            />
          </div>
        </div>
      )}

      {/* CUSTOMIZE ROOM LIST PDF MODAL */}
      <Dialog open={pdfDialogOpen} onOpenChange={setPdfDialogOpen}>
        <DialogContent className="sm:max-w-2xl rounded-2xl bg-white p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              Export Room List PDF
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Choose which rooms, room details, and Sevak fields to include in your PDF.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {/* Title & Orientation */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  PDF Document Title
                </label>
                <input
                  type="text"
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Page Orientation
                </label>
                <AppSelect
                  value={pdfOrientation}
                  onValueChange={(v) =>
                    setPdfOrientation(v as "portrait" | "landscape")
                  }
                  aria-label="PDF Page Orientation"
                  className="w-full h-9 rounded-lg px-3 text-xs"
                  options={[
                    { value: "landscape", label: "Landscape (Wide)" },
                    { value: "portrait", label: "Portrait" },
                  ]}
                />
              </div>
            </div>

            {/* Room Filter Scope */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Floor Filter
                </label>
                <AppSelect
                  value={pdfFloor}
                  onValueChange={setPdfFloor}
                  aria-label="PDF Floor Filter"
                  className="w-full h-8 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All Floors" },
                    ...distinctFloors.map((f) => ({ value: f, label: f })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Wing Filter
                </label>
                <AppSelect
                  value={pdfSide}
                  onValueChange={setPdfSide}
                  aria-label="PDF Wing Filter"
                  className="w-full h-8 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All Wings" },
                    ...distinctSides.map((s) => ({ value: s, label: s })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Room Occupancy
                </label>
                <AppSelect
                  value={pdfRoomStatus}
                  onValueChange={(v) =>
                    setPdfRoomStatus(v as "ALL" | "OCCUPIED" | "VACANCY")
                  }
                  aria-label="PDF Room Occupancy"
                  className="w-full h-8 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "ALL", label: "All Rooms" },
                    { value: "OCCUPIED", label: "Occupied Only" },
                    { value: "VACANCY", label: "Rooms with Vacancy" },
                  ]}
                />
              </div>
            </div>

            {/* Choose Room Fields */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Room Details to Include ({pdfRoomColumns.length} selected)
                </span>
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setPdfRoomColumns(ROOM_PDF_COLUMN_DEFS.map((c) => c.key))
                    }
                    className="text-blue-600 font-semibold hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfRoomColumns(DEFAULT_PDF_ROOM_COLS)}
                    className="text-slate-500 font-semibold hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ROOM_PDF_COLUMN_DEFS.map((col) => {
                  const checked = pdfRoomColumns.includes(col.key);
                  return (
                    <label
                      key={col.key}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                        checked
                          ? "bg-blue-50 border-blue-200 text-blue-900 font-medium"
                          : "bg-white border-slate-200 text-slate-600"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePdfRoomCol(col.key)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>{col.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Choose Sevak Fields */}
            <div className="space-y-2 pt-1 border-t border-slate-200">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pdfIncludeSevaks}
                  onChange={(e) => setPdfIncludeSevaks(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Include Allocated Sevaks List inside each Room
              </label>

              {pdfIncludeSevaks && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pl-1">
                  {SEVAK_PDF_COLUMN_DEFS.map((col) => {
                    const checked = pdfSevakColumns.includes(col.key);
                    return (
                      <label
                        key={col.key}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900 font-medium"
                            : "bg-white border-slate-200 text-slate-600"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePdfSevakCol(col.key)}
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        <span>{col.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-blue-50/70 border border-blue-200/70 px-3.5 py-2 text-xs text-blue-900 flex items-center justify-between">
              <span>
                Ready to export <strong>{filteredPdfRooms.length}</strong> room(s)
                {pdfIncludeSevaks && (
                  <>
                    {" "}
                    with <strong>{filteredPdfSevakCount}</strong> allocated Sevak(s)
                  </>
                )}
              </span>
              <span className="text-[11px] font-semibold">
                {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
              </span>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPdfDialogOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmState.open}
        onOpenChange={(open) => setConfirmState((prev) => ({ ...prev, open }))}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        loading={confirmLoading}
        onConfirm={async () => {
          if (!confirmState.action) return;
          setConfirmLoading(true);
          try {
            await confirmState.action();
            setConfirmState((prev) => ({ ...prev, open: false }));
          } finally {
            setConfirmLoading(false);
          }
        }}
      />
    </div>
  );
}
