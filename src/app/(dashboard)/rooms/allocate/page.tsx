"use client";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import { ROOM_ALLOCATION_CRITERIA } from "@/lib/engines/roomAllocator";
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

interface LeaderHistoryRow {
  _id: string;
  roomNumber: string;
  previousLeaderName?: string;
  sevakName: string;
  sevakYtkId: string;
  isActive: boolean;
  updatedBy: string;
}

interface MasterOptionRow {
  name?: string;
}

type TabId = "master" | "allocate" | "roomwise" | "history";
type DefaultSleepingMode = "AUTO" | "Bed" | "Bedding";

interface SelectedSevakEntry {
  sleepingType: "Bed" | "Bedding";
  vyavasthaNumber: number | null;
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

export default function RoomManagementPage() {
  const { selectedBatch } = useBatch();
  const [tab, setTab] = useState<TabId>("master");
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [sevaks, setSevaks] = useState<SevakSummary[]>([]);
  const [allocHistory, setAllocHistory] = useState<AllocationHistoryRow[]>([]);
  const [leaderHistory, setLeaderHistory] = useState<LeaderHistoryRow[]>([]);
  const [floorOptions, setFloorOptions] = useState<string[]>([]);
  const [sideOptions, setSideOptions] = useState<string[]>(DEFAULT_SIDES);
  const [configOptions, setConfigOptions] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [allocHistoryPage, setAllocHistoryPage] = useState(1);
  const [leaderHistoryPage, setLeaderHistoryPage] = useState(1);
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

  // Multi-Sevak Manual Allocation State (No duration)
  const [allocatingManual, setAllocatingManual] = useState(false);
  const [manualRoomId, setManualRoomId] = useState("");
  const [defaultSleepingMode, setDefaultSleepingMode] = useState<DefaultSleepingMode>("AUTO");
  const [sevakSearch, setSevakSearch] = useState("");
  const [onlyUnallocatedPicker, setOnlyUnallocatedPicker] = useState(false);
  const [selectedSevakMap, setSelectedSevakMap] = useState<
    Record<string, SelectedSevakEntry>
  >({});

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

  const [leaderSearch, setLeaderSearch] = useState("");
  const [leaderRoomFilter, setLeaderRoomFilter] = useState("");
  const [leaderStatusFilter, setLeaderStatusFilter] = useState<"" | "ACTIVE" | "ENDED">("");

  // Room-wise Sevaks & Inline Leader Assignment State
  const [roomwiseFloor, setRoomwiseFloor] = useState("");
  const [roomwiseSide, setRoomwiseSide] = useState("");
  const [selectedRoomwiseId, setSelectedRoomwiseId] = useState("");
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
    const [rRes, sList, ahRes, lhRes] = await Promise.all([
      fetch(`/api/room${batchParam}`).then(async (r) => (r.ok ? r.json() : [])),
      fetchAllSevaks(selectedBatch),
      fetch(`/api/room/allocate${batchParam}`).then(async (r) => (r.ok ? r.json() : [])),
      fetch(`/api/room/leader${batchParam}`).then(async (r) => (r.ok ? r.json() : [])),
    ]);
    return {
      rooms: Array.isArray(rRes) ? (rRes as RoomRow[]) : [],
      sevaks: Array.isArray(sList) ? sList : [],
      allocHistory: Array.isArray(ahRes) ? (ahRes as AllocationHistoryRow[]) : [],
      leaderHistory: Array.isArray(lhRes) ? (lhRes as LeaderHistoryRow[]) : [],
    };
  }, [fetchAllSevaks, selectedBatch]);

  const refreshAll = useCallback(async () => {
    try {
      const data = await loadRoomBundle();
      setRooms(data.rooms);
      setSevaks(data.sevaks);
      setAllocHistory(data.allocHistory);
      setLeaderHistory(data.leaderHistory);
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
        setLeaderHistory(data.leaderHistory);
        setSelectedSevakMap({});
        setAllocHistoryPage(1);
        setLeaderHistoryPage(1);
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

  const selectedManualRoom = useMemo(
    () => rooms.find((r) => r._id === manualRoomId) || null,
    [rooms, manualRoomId]
  );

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

  // Compute remaining capacity of selected room accounting for selected Sevaks already in that room
  const selectedRoomCapacity = useMemo(() => {
    if (!selectedManualRoom) return null;
    const selectedIds = new Set(Object.keys(selectedSevakMap));
    const existingOthers = (selectedManualRoom.occupants || []).filter(
      (o) => o.sevakId?._id && !selectedIds.has(o.sevakId._id)
    );
    const otherBeds = existingOthers.filter((o) => o.sleepingType === "Bed").length;
    const otherBedding = existingOthers.filter((o) => o.sleepingType === "Bedding").length;

    const chosenBeds = Object.values(selectedSevakMap).filter(
      (v) => v.sleepingType === "Bed"
    ).length;
    const chosenBedding = Object.values(selectedSevakMap).filter(
      (v) => v.sleepingType === "Bedding"
    ).length;

    return {
      availOcc: Math.max(0, selectedManualRoom.roomOccupancy - existingOthers.length),
      availBeds: Math.max(0, selectedManualRoom.bedCount - otherBeds),
      availBedding: Math.max(0, selectedManualRoom.beddingCount - otherBedding),
      chosenTotal: selectedIds.size,
      chosenBeds,
      chosenBedding,
    };
  }, [selectedManualRoom, selectedSevakMap]);

  const pickSleepingTypeForNext = useCallback(
    (currentMap: Record<string, SelectedSevakEntry>): "Bed" | "Bedding" => {
      if (defaultSleepingMode === "Bed" || defaultSleepingMode === "Bedding") {
        return defaultSleepingMode;
      }
      if (!selectedManualRoom) return "Bed";
      const chosenIds = new Set(Object.keys(currentMap));
      const otherOccupants = (selectedManualRoom.occupants || []).filter(
        (o) => o.sevakId?._id && !chosenIds.has(o.sevakId._id)
      );
      const usedBeds =
        otherOccupants.filter((o) => o.sleepingType === "Bed").length +
        Object.values(currentMap).filter((v) => v.sleepingType === "Bed").length;
      return usedBeds < selectedManualRoom.bedCount ? "Bed" : "Bedding";
    },
    [defaultSleepingMode, selectedManualRoom]
  );

  const toggleSevakSelection = (sevakId: string) => {
    setSelectedSevakMap((prev) => {
      if (prev[sevakId]) {
        const next = { ...prev };
        delete next[sevakId];
        return next;
      }
      const nextType = pickSleepingTypeForNext(prev);
      return {
        ...prev,
        [sevakId]: { sleepingType: nextType, vyavasthaNumber: null },
      };
    });
  };

  const setSelectedSevakSleepingType = (sevakId: string, type: "Bed" | "Bedding") => {
    setSelectedSevakMap((prev) => {
      const current = prev[sevakId];
      const keepVyavastha =
        current?.vyavasthaNumber &&
        selectedManualRoom &&
        ((type === "Bed" && current.vyavasthaNumber <= selectedManualRoom.bedCount) ||
          (type === "Bedding" && current.vyavasthaNumber > selectedManualRoom.bedCount))
          ? current.vyavasthaNumber
          : null;
      return {
        ...prev,
        [sevakId]: { sleepingType: type, vyavasthaNumber: keepVyavastha },
      };
    });
  };

  const setSelectedSevakVyavastha = (sevakId: string, vyav: number | null) => {
    setSelectedSevakMap((prev) => {
      const current = prev[sevakId];
      if (!current) return prev;
      let nextType = current.sleepingType;
      if (vyav !== null && selectedManualRoom) {
        nextType = vyav <= selectedManualRoom.bedCount ? "Bed" : "Bedding";
      }
      return {
        ...prev,
        [sevakId]: { sleepingType: nextType, vyavasthaNumber: vyav },
      };
    });
  };

  const handleDefaultSleepingModeChange = (mode: DefaultSleepingMode) => {
    setDefaultSleepingMode(mode);
    if (mode === "Bed" || mode === "Bedding") {
      setSelectedSevakMap((prev) => {
        const next: Record<string, SelectedSevakEntry> = {};
        for (const sid of Object.keys(prev)) {
          next[sid] = { sleepingType: mode, vyavasthaNumber: null };
        }
        return next;
      });
    }
  };

  const filteredPickerSevaks = useMemo(() => {
    const q = sevakSearch.trim().toLowerCase();
    return sevaks.filter((s) => {
      if (onlyUnallocatedPicker && sevakAllocationMap[s._id]) return false;
      if (!q) return true;
      const fullName = `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.toLowerCase();
      return (
        s.ytkId.toLowerCase().includes(q) ||
        fullName.includes(q) ||
        String(s.rollNumber || "").includes(q)
      );
    });
  }, [sevaks, sevakSearch, onlyUnallocatedPicker, sevakAllocationMap]);

  const handleManualAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (allocatingManual) return;

    const entries = Object.entries(selectedSevakMap).map(([sevakId, cfg]) => ({
      sevakId,
      sleepingType: cfg.sleepingType,
      vyavasthaNumber: cfg.vyavasthaNumber,
    }));

    if (!manualRoomId) {
      toast.error("Please select a Room.");
      return;
    }
    if (entries.length === 0) {
      toast.error("Please select at least one Sevak.");
      return;
    }

    setAllocatingManual(true);
    try {
      const res = await fetch("/api/room/allocate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "Manual",
          roomId: manualRoomId,
          talimBatch: selectedBatch,
          allocations: entries,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        allocatedCount?: number;
      };
      if (!res.ok) {
        toast.error(data?.error || "Failed to allocate room.");
        return;
      }
      toast.success(`Allocated ${data.allocatedCount || entries.length} Sevak(s) to room.`);
      setSelectedSevakMap({});
      await refreshAll();
    } catch {
      toast.error("Network error while allocating room.");
    } finally {
      setAllocatingManual(false);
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
      toast.success(`Automatically allocated ${data.allocatedCount || 0} Sevaks.`);
      await refreshAll();
    } catch {
      toast.error("Network error during automatic allocation.");
    } finally {
      setAllocatingAuto(false);
    }
  };

<<<<<<< HEAD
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

  const handleUnallocateSevak = async (sevakId: string, label: string) => {
    if (!confirm(`Remove ${label} from this room?`)) return;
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
=======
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
>>>>>>> f7106900f11e5f1f852bbd37d2cf9d359d1caa67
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
    setEditingVyavasthaSevakId(null);
    setVyavasthaDraft("");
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

  const leaderHistoryRooms = useMemo(
    () =>
      Array.from(new Set(leaderHistory.map((lh) => lh.roomNumber).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [leaderHistory]
  );

  const filteredLeaderHistory = useMemo(() => {
    const q = leaderSearch.trim().toLowerCase();
    return leaderHistory.filter((lh) => {
      if (leaderRoomFilter && lh.roomNumber !== leaderRoomFilter) return false;
      if (leaderStatusFilter === "ACTIVE" && !lh.isActive) return false;
      if (leaderStatusFilter === "ENDED" && lh.isActive) return false;
      if (!q) return true;
      return (
        lh.roomNumber.toLowerCase().includes(q) ||
        lh.sevakName.toLowerCase().includes(q) ||
        lh.sevakYtkId.toLowerCase().includes(q) ||
        (lh.previousLeaderName || "").toLowerCase().includes(q) ||
        lh.updatedBy.toLowerCase().includes(q)
      );
    });
  }, [leaderHistory, leaderSearch, leaderRoomFilter, leaderStatusFilter]);

  const leaderTotalPages = Math.max(1, Math.ceil(filteredLeaderHistory.length / PAGE_SIZE));
  const currentLeaderPage = Math.min(leaderHistoryPage, leaderTotalPages);
  const paginatedLeaderHistory = filteredLeaderHistory.slice(
    (currentLeaderPage - 1) * PAGE_SIZE,
    currentLeaderPage * PAGE_SIZE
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
    () => rooms.find((r) => r._id === selectedRoomwiseId) || null,
    [rooms, selectedRoomwiseId]
  );

  const activeRoomwiseOccupants = useMemo(() => {
    if (!activeRoomwiseRoom) return [];
    return (activeRoomwiseRoom.occupants || [])
      .filter((o): o is RoomOccupant & { sevakId: SevakSummary } => Boolean(o.sevakId))
      .sort((a, b) => (a.sevakId.rollNumber || 0) - (b.sevakId.rollNumber || 0));
  }, [activeRoomwiseRoom]);

  const buildRoomwiseExportRows = () => {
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
    { id: "allocate", label: "2. Manual & Auto Allocation", icon: Wand2 },
    { id: "roomwise", label: "3. Room-wise Sevaks", icon: Users },
    { id: "history", label: "4. Allocation & Leader History", icon: History },
  ];

  const selectedCount = Object.keys(selectedSevakMap).length;
  const isOverCapacity =
    Boolean(selectedRoomCapacity) &&
    (selectedRoomCapacity!.chosenTotal > selectedRoomCapacity!.availOcc ||
      selectedRoomCapacity!.chosenBeds > selectedRoomCapacity!.availBeds ||
      selectedRoomCapacity!.chosenBedding > selectedRoomCapacity!.availBedding);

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
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          Loading rooms...
                        </td>
                      </tr>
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

      {/* TAB 2: MANUAL & AUTO ALLOCATION (No full Sevak list below) */}
      {tab === "allocate" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Multi-Sevak Manual Room Selection */}
          <form
            onSubmit={handleManualAllocate}
            className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                2.1 Manual Room Selection (Multi-Sevak)
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700">
                {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Select Room *</label>
                <select
                  required
                  value={manualRoomId}
                  onChange={(e) => setManualRoomId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs mt-1"
                >
                  <option value="">Choose Room...</option>
                  {rooms.map((r) => (
                    <option key={r._id} value={r._id}>
                      Room {r.roomNumber} ({r.floor}) — Avail: {r.availableBeds} Bed,{" "}
                      {r.availableBedding} Bedding
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Default Sleeping Type
                </label>
                <select
                  value={defaultSleepingMode}
                  onChange={(e) =>
                    handleDefaultSleepingModeChange(e.target.value as DefaultSleepingMode)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs mt-1"
                >
                  <option value="AUTO">Auto (Beds first, then Bedding)</option>
                  <option value="Bed">All Bed</option>
                  <option value="Bedding">All Bedding</option>
                </select>
              </div>
            </div>

            {selectedManualRoom && selectedRoomCapacity && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 border ${
                  isOverCapacity
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-blue-50/70 border-blue-200/70 text-blue-900"
                }`}
              >
                <span>
                  Room <strong>{selectedManualRoom.roomNumber}</strong> Available:{" "}
                  <strong>{selectedRoomCapacity.availBeds}</strong> Bed,{" "}
                  <strong>{selectedRoomCapacity.availBedding}</strong> Bedding (Max{" "}
                  {selectedRoomCapacity.availOcc} slots)
                </span>
                <span className="font-semibold">
                  Selected: {selectedRoomCapacity.chosenTotal} (
                  {selectedRoomCapacity.chosenBeds} Bed,{" "}
                  {selectedRoomCapacity.chosenBedding} Bedding)
                </span>
              </div>
            )}

            {/* Searchable Multi-Select Sevak Checklist */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Select Sevaks ({selectedCount} selected) *
                </label>
                <div className="flex items-center gap-3 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyUnallocatedPicker}
                      onChange={(e) => setOnlyUnallocatedPicker(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Unallocated only
                  </label>
                  {selectedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedSevakMap({})}
                      className="text-rose-600 font-semibold hover:underline cursor-pointer"
                    >
                      Clear ({selectedCount})
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={sevakSearch}
                  onChange={(e) => setSevakSearch(e.target.value)}
                  placeholder="Search Sevak by YTK ID, Roll No, or Name..."
                  className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
                />
              </div>

              <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/40">
                {filteredPickerSevaks.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No Sevaks match your filter.
                  </div>
                ) : (
                  filteredPickerSevaks.map((s) => {
                    const chosenConfig = selectedSevakMap[s._id];
                    const checked = Boolean(chosenConfig);
                    const chosenType = chosenConfig?.sleepingType;
                    const chosenVyav = chosenConfig?.vyavasthaNumber ?? null;
                    const currentAlloc = sevakAllocationMap[s._id];
                    const fullName =
                      `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.trim();
                    const manualTotalSlots = selectedManualRoom
                      ? Math.max(
                          selectedManualRoom.roomOccupancy,
                          selectedManualRoom.bedCount + selectedManualRoom.beddingCount
                        )
                      : 0;

                    return (
                      <div
                        key={s._id}
                        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs transition ${
                          checked ? "bg-blue-50/70" : "hover:bg-white"
                        }`}
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSevakSelection(s._id)}
                            className="rounded border-slate-300 text-blue-600 shrink-0"
                          />
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-slate-800">{s.ytkId}</span>
                            {s.rollNumber ? (
                              <span className="text-slate-400 ml-1">(#{s.rollNumber})</span>
                            ) : null}
                            <span className="text-slate-700 ml-1.5">{fullName}</span>
                          </div>
                        </label>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {currentAlloc && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              Rm {currentAlloc.roomNumber} ·{" "}
                              {typeof currentAlloc.vyavasthaNumber === "number"
                                ? currentAlloc.vyavasthaNumber
                                : currentAlloc.sleepingType}
                            </span>
                          )}
                          {checked && (
                            <>
                              {selectedManualRoom && manualTotalSlots > 0 && (
                                <select
                                  value={chosenVyav ?? ""}
                                  onChange={(e) =>
                                    setSelectedSevakVyavastha(
                                      s._id,
                                      e.target.value ? Number(e.target.value) : null
                                    )
                                  }
                                  title="Select Vyavastha Number"
                                  className="h-6 rounded-md border border-slate-300 bg-white px-1.5 text-[10px] font-semibold text-slate-700"
                                >
                                  <option value="">Vyav: Auto</option>
                                  {Array.from({ length: manualTotalSlots }, (_, idx) => {
                                    const num = idx + 1;
                                    const takenByOtherOccupant = (
                                      selectedManualRoom.occupants || []
                                    ).some(
                                      (o) =>
                                        o.sevakId?._id &&
                                        !selectedSevakMap[o.sevakId._id] &&
                                        o.vyavasthaNumber === num
                                    );
                                    const takenByOtherSelected = Object.entries(
                                      selectedSevakMap
                                    ).some(
                                      ([otherId, cfg]) =>
                                        otherId !== s._id && cfg.vyavasthaNumber === num
                                    );
                                    const taken = takenByOtherOccupant || takenByOtherSelected;
                                    return (
                                      <option key={num} value={num} disabled={taken}>
                                        {num}
                                        {taken ? " (Taken)" : ""}
                                      </option>
                                    );
                                  })}
                                </select>
                              )}
                              <div className="inline-flex rounded-md border border-slate-300 bg-white overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => setSelectedSevakSleepingType(s._id, "Bed")}
                                  className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                    chosenType === "Bed"
                                      ? "bg-blue-600 text-white"
                                      : "text-slate-600 hover:bg-slate-50"
                                  }`}
                                >
                                  Bed
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedSevakSleepingType(s._id, "Bedding")}
                                  className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                    chosenType === "Bedding"
                                      ? "bg-blue-600 text-white"
                                      : "text-slate-600 hover:bg-slate-50"
                                  }`}
                                >
                                  Bedding
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={allocatingManual || selectedCount === 0 || !manualRoomId || isOverCapacity}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {allocatingManual
                ? "Allocating..."
                : `Allocate Selected Sevaks (${selectedCount})`}
            </button>
          </form>

          {/* 16-Criteria Automatic Allocation (No duration) */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                2.2 Automatic Room Allocation (16 Criteria)
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto p-3 rounded-xl bg-slate-50 border border-slate-200">
              {ROOM_ALLOCATION_CRITERIA.map((crit) => {
                const checked = selectedCriteria.includes(crit);
                return (
                  <label
                    key={crit}
                    className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedCriteria((prev) =>
                          checked ? prev.filter((c) => c !== crit) : [...prev, crit]
                        )
                      }
                      className="mt-0.5 rounded border-slate-300 text-blue-600"
                    />
                    <span>{crit}</span>
                  </label>
                );
              })}
            </div>

            {/* Searchable Dropdown for Rooms Excluded from Auto Allocation */}
            <div ref={excludeDropdownRef} className="space-y-2 relative">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Exclude Rooms (Will NOT be used for Sevaks)
                </label>
                <span className="text-[11px] text-slate-500">
                  {excludedRoomIds.length} excluded •{" "}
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
                      ? `${excludedRoomIds.length} room(s) excluded from auto allocation`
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

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reshuffleAll}
                  onChange={(e) => setReshuffleAll(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600"
                />
                Reshuffle All Active Rooms
              </label>
              <span className="text-[11px] text-slate-500">
                {sevaks.length - allocatedCountInBatch} unallocated Sevaks
              </span>
            </div>

            <button
              type="button"
              disabled={allocatingAuto || rooms.length - excludedRoomIds.length === 0}
              onClick={handleAutoAllocate}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {allocatingAuto ? "Allocating..." : "Run Automatic Room Allocation"}
            </button>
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
              <p className="text-xl font-bold text-slate-900 mt-0.5">{rooms.length}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-400">Occupied Rooms</p>
              <p className="text-xl font-bold text-blue-600 mt-0.5">
                {rooms.filter((r) => (r.occupants || []).length > 0).length}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-400">
                Allocated Sevaks
              </p>
              <p className="text-xl font-bold text-emerald-600 mt-0.5">
                {allocatedCountInBatch}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-400">
                Available Capacity
              </p>
              <p className="text-xl font-bold text-amber-600 mt-0.5">
                {rooms.reduce(
                  (acc, r) =>
                    acc + Math.max(0, r.roomOccupancy - (r.occupants || []).length),
                  0
                )}
              </p>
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
                  <select
                    value={roomwiseFloor}
                    onChange={(e) => setRoomwiseFloor(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white"
                  >
                    <option value="">All Floors</option>
                    {distinctFloors.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Filter by Wing
                  </label>
                  <select
                    value={roomwiseSide}
                    onChange={(e) => setRoomwiseSide(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white"
                  >
                    <option value="">All Wings</option>
                    {distinctSides.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Select Room *
                  </label>
                  <select
                    value={selectedRoomwiseId}
                    onChange={(e) => selectRoomForRoomwise(e.target.value)}
                    className="w-full h-9 rounded-lg border border-blue-300 bg-blue-50/40 px-3 text-xs font-semibold text-slate-900"
                  >
                    <option value="">Choose a Room to view Sevaks...</option>
                    {filteredRoomsForDropdown.map((r) => (
                      <option key={r._id} value={r._id}>
                        Room {r.roomNumber} ({r.floor}
                        {r.side ? ` • ${r.side}` : ""}) — {(r.occupants || []).length}/
                        {r.roomOccupancy}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activeRoomwiseRoom && (
                <div className="flex flex-wrap items-center gap-2">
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
                </div>
              )}
            </div>

            {/* Quick-pick for a few rooms (max 6) */}
            {quickRoomsPreview.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                <span className="text-[11px] font-medium text-slate-500">Quick select:</span>
                {quickRoomsPreview.map((r) => {
                  const isSelected = r._id === selectedRoomwiseId;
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

          {/* Selected Room Detail, Leader Selection & Sevaks List */}
          {!activeRoomwiseRoom ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500">
              Select a room from the dropdown or quick-select buttons above to view its Sevaks and assign its Room Leader.
            </div>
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
                  <select
                    value={selectedLeaderSevakId}
                    onChange={(e) => setSelectedLeaderSevakId(e.target.value)}
                    disabled={activeRoomwiseOccupants.length === 0 || savingLeader}
                    className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs min-w-0 w-full sm:w-auto sm:min-w-[200px]"
                  >
                    <option value="">-- No Active Leader --</option>
                    {activeRoomwiseOccupants.map((occ) => (
                      <option key={occ.sevakId._id} value={occ.sevakId._id}>
                        {occ.sevakId.ytkId} - {occ.sevakId.personal?.firstName}{" "}
                        {occ.sevakId.personal?.lastName} ({occ.sleepingType})
                      </option>
                    ))}
                  </select>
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
                                  <select
                                    value={vyavasthaDraft}
                                    disabled={updatingVyavasthaId === s._id}
                                    onChange={(e) =>
                                      setVyavasthaDraft(
                                        e.target.value ? Number(e.target.value) : ""
                                      )
                                    }
                                    className="h-7 rounded-md border border-blue-400 bg-white px-2 text-xs font-semibold text-slate-800"
                                  >
                                    <option value="">Select</option>
                                    {Array.from({ length: totalSlots }, (_, slotIdx) => {
                                      const num = slotIdx + 1;
                                      return (
                                        <option key={num} value={num}>
                                          {num}
                                        </option>
                                      );
                                    })}
                                  </select>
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
                <select
                  value={allocRoomFilter}
                  onChange={(e) => {
                    setAllocRoomFilter(e.target.value);
                    setAllocHistoryPage(1);
                  }}
                  className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs bg-white"
                >
                  <option value="">All Rooms</option>
                  {allocHistoryRooms.map((rm) => (
                    <option key={rm} value={rm}>
                      Room {rm}
                    </option>
                  ))}
                </select>
                <select
                  value={allocModeFilter}
                  onChange={(e) => {
                    setAllocModeFilter(e.target.value);
                    setAllocHistoryPage(1);
                  }}
                  className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs bg-white"
                >
                  <option value="">All Modes</option>
                  <option value="Manual">Manual</option>
                  <option value="Automatic">Automatic</option>
                </select>
                <select
                  value={allocTypeFilter}
                  onChange={(e) => {
                    setAllocTypeFilter(e.target.value);
                    setAllocHistoryPage(1);
                  }}
                  className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs bg-white"
                >
                  <option value="">All Sleeping Types</option>
                  <option value="Bed">Bed</option>
                  <option value="Bedding">Bedding</option>
                </select>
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

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="font-bold text-sm text-slate-900">
                Room Leader Assignment History{" "}
                {selectedBatch ? `(Batch ${selectedBatch})` : "(All Batches)"}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-0 w-full sm:min-w-[200px] sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={leaderSearch}
                    onChange={(e) => {
                      setLeaderSearch(e.target.value);
                      setLeaderHistoryPage(1);
                    }}
                    placeholder="Search Room No, Leader, YTK ID..."
                    className="w-full h-8 rounded-lg border border-slate-300 pl-8 pr-3 text-xs"
                  />
                </div>
                <select
                  value={leaderRoomFilter}
                  onChange={(e) => {
                    setLeaderRoomFilter(e.target.value);
                    setLeaderHistoryPage(1);
                  }}
                  className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs bg-white"
                >
                  <option value="">All Rooms</option>
                  {leaderHistoryRooms.map((rm) => (
                    <option key={rm} value={rm}>
                      Room {rm}
                    </option>
                  ))}
                </select>
                <select
                  value={leaderStatusFilter}
                  onChange={(e) => {
                    setLeaderStatusFilter(e.target.value as "" | "ACTIVE" | "ENDED");
                    setLeaderHistoryPage(1);
                  }}
                  className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs bg-white"
                >
                  <option value="">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ENDED">Ended</option>
                </select>
                {(leaderSearch || leaderRoomFilter || leaderStatusFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLeaderSearch("");
                      setLeaderRoomFilter("");
                      setLeaderStatusFilter("");
                      setLeaderHistoryPage(1);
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
                    <th className="py-2.5 px-4">Room No</th>
                    <th className="py-2.5 px-4">Previous Leader</th>
                    <th className="py-2.5 px-4">New Leader</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Assigned By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedLeaderHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        {leaderSearch || leaderRoomFilter || leaderStatusFilter
                          ? "No room leader history matches the selected filters."
                          : "No room leader assignments yet."}
                      </td>
                    </tr>
                  ) : (
                    paginatedLeaderHistory.map((lh) => (
                      <tr key={lh._id}>
                        <td className="py-2.5 px-4 font-bold">{lh.roomNumber}</td>
                        <td className="py-2.5 px-4 text-slate-500">
                          {lh.previousLeaderName || "—"}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-emerald-700">
                          {lh.sevakName} ({lh.sevakYtkId})
                        </td>
                        <td className="py-2.5 px-4">{lh.isActive ? "Active" : "Ended"}</td>
                        <td className="py-2.5 px-4 text-slate-500">{lh.updatedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={currentLeaderPage}
              totalPages={leaderTotalPages}
              totalItems={filteredLeaderHistory.length}
              onPageChange={setLeaderHistoryPage}
            />
          </div>
        </div>
      )}

<<<<<<< HEAD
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
                <select
                  value={pdfOrientation}
                  onChange={(e) =>
                    setPdfOrientation(e.target.value as "portrait" | "landscape")
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white"
                >
                  <option value="landscape">Landscape (Wide)</option>
                  <option value="portrait">Portrait</option>
                </select>
              </div>
            </div>

            {/* Room Filter Scope */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Floor Filter
                </label>
                <select
                  value={pdfFloor}
                  onChange={(e) => setPdfFloor(e.target.value)}
                  className="w-full h-8 rounded-lg border border-slate-300 px-2.5 text-xs bg-white"
                >
                  <option value="">All Floors</option>
                  {distinctFloors.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Wing Filter
                </label>
                <select
                  value={pdfSide}
                  onChange={(e) => setPdfSide(e.target.value)}
                  className="w-full h-8 rounded-lg border border-slate-300 px-2.5 text-xs bg-white"
                >
                  <option value="">All Wings</option>
                  {distinctSides.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Room Occupancy
                </label>
                <select
                  value={pdfRoomStatus}
                  onChange={(e) =>
                    setPdfRoomStatus(e.target.value as "ALL" | "OCCUPIED" | "VACANCY")
                  }
                  className="w-full h-8 rounded-lg border border-slate-300 px-2.5 text-xs bg-white"
                >
                  <option value="ALL">All Rooms</option>
                  <option value="OCCUPIED">Occupied Only</option>
                  <option value="VACANCY">Rooms with Vacancy</option>
                </select>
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
=======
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
>>>>>>> f7106900f11e5f1f852bbd37d2cf9d359d1caa67
    </div>
  );
}
