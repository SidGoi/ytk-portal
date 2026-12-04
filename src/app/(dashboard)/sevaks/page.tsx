"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import { TableRowsSkeleton } from "@/components/ui/PageSkeletons";
import { FilterSelect, type FilterOption } from "@/components/ui/FilterSelect";
import { AppSelect } from "@/components/ui/AppSelect";
import { ShareRegistrationLinkButton } from "@/components/sevaks/ShareRegistrationLinkButton";
import { BulkPhotoUploadDialog } from "@/components/sevaks/BulkPhotoUploadDialog";
import {
  SevakDirectoryExportDialog,
  type ExportableSevakRow,
} from "@/components/sevaks/SevakDirectoryExportDialog";
import { SevakProfileViewModal } from "@/components/sevaks/SevakProfileViewModal";
import { downloadSevakProfilePdf } from "@/lib/sevakProfilePdf";
import type { FullSevakProfile } from "@/types/sevakProfile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  UserPlus,
  Search,
  Eye,
  FileDown,
  Pencil,
  Trash2,
  Loader2,
  SlidersHorizontal,
  X,
  RotateCcw,
  Hash,
  UserX,
  UserCheck,
} from "lucide-react";

interface RoomOption {
  _id: string;
  roomNumber: string;
  floor: string;
}

interface SevakRow extends ExportableSevakRow {
  personal?: ExportableSevakRow["personal"] & {
    latestPhotoUrl?: string;
    sevakPhotoUrl?: string;
  };
}

interface FilterMeta {
  totalInBatch: number;
  totalActiveInBatch?: number;
  permanentlyInactiveCount?: number;
  rollRange: { min: number; max: number } | null;
  statusCounts: Record<string, number>;
  availabilityCounts?: Record<string, number>;
  cities: FilterOption[];
  cityAreas: FilterOption[];
  districts: FilterOption[];
  talukas: FilterOption[];
  kshetras: FilterOption[];
  bloodGroups: FilterOption[];
  castes: FilterOption[];
  categories: FilterOption[];
  maritalStatuses: FilterOption[];
}

interface FilterState {
  search: string;
  roll: string;
  city: string;
  cityArea: string;
  district: string;
  taluka: string;
  kshetra: string;
  room: string;
  bloodGroup: string;
  caste: string;
  category: string;
  maritalStatus: string;
  hasGoggles: string;
  status: string;
  availabilityStatus: string;
  sort: string;
}

const INITIAL_FILTERS: FilterState = {
  search: "",
  roll: "",
  city: "",
  cityArea: "",
  district: "",
  taluka: "",
  kshetra: "",
  room: "",
  bloodGroup: "",
  caste: "",
  category: "",
  maritalStatus: "",
  hasGoggles: "",
  status: "",
  availabilityStatus: "",
  sort: "roll_asc",
};

export default function SevakDirectoryPage() {
  const { selectedBatch } = useBatch();
  const [sevaks, setSevaks] = useState<SevakRow[]>([]);
  const [kshetraMap, setKshetraMap] = useState<Record<string, string>>({});
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [total, setTotal] = useState(0);

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [debouncedText, setDebouncedText] = useState({ search: "", roll: "" });
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [meta, setMeta] = useState<FilterMeta | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    ytkId?: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [inactiveTarget, setInactiveTarget] = useState<{
    id: string;
    name: string;
    ytkId?: string;
    isCurrentlyInactive: boolean;
    reason?: string;
  } | null>(null);
  const [inactiveReasonInput, setInactiveReasonInput] = useState("");
  const [savingInactive, setSavingInactive] = useState(false);
  const [viewSevakId, setViewSevakId] = useState<string | null>(null);
  const [downloadingRowPdfId, setDownloadingRowPdfId] = useState<string | null>(null);
  const metaLoadedBatchRef = useRef<string | null>(null);

  const handleDownloadRowProfilePdf = async (sevakId: string) => {
    if (downloadingRowPdfId) return;
    setDownloadingRowPdfId(sevakId);
    try {
      const res = await fetch(`/api/sevaks/${sevakId}?mode=profile`);
      const data = (await res.json()) as FullSevakProfile & { error?: string };
      if (!res.ok || !data?._id) {
        toast.error(data?.error || "Failed to load Sevak profile for PDF.");
        return;
      }
      await downloadSevakProfilePdf(data);
      toast.success("Full Sevak Profile PDF downloaded!");
    } catch {
      toast.error("Failed to generate Sevak Profile PDF.");
    } finally {
      setDownloadingRowPdfId(null);
    }
  };

  // Debounce free-text inputs (search & roll)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedText({ search: filters.search, roll: filters.roll });
    }, 220);
    return () => clearTimeout(timer);
  }, [filters.search, filters.roll]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("limit", "all");
    if (selectedBatch) params.set("batch", selectedBatch);
    if (debouncedText.search.trim()) params.set("search", debouncedText.search.trim());
    if (debouncedText.roll.trim()) params.set("roll", debouncedText.roll.trim());
    if (filters.city) params.set("city", filters.city);
    if (filters.cityArea) params.set("cityArea", filters.cityArea);
    if (filters.district) params.set("district", filters.district);
    if (filters.taluka) params.set("taluka", filters.taluka);
    if (filters.kshetra) params.set("kshetra", filters.kshetra);
    if (filters.room) params.set("room", filters.room);
    if (filters.bloodGroup) params.set("bloodGroup", filters.bloodGroup);
    if (filters.caste) params.set("caste", filters.caste);
    if (filters.category) params.set("category", filters.category);
    if (filters.maritalStatus) params.set("maritalStatus", filters.maritalStatus);
    if (filters.hasGoggles) params.set("hasGoggles", filters.hasGoggles);
    if (filters.status) params.set("status", filters.status);
    if (filters.availabilityStatus) params.set("availabilityStatus", filters.availabilityStatus);
    if (filters.sort && filters.sort !== "roll_asc") params.set("sort", filters.sort);
    params.set("view", "directory");
    return params.toString();
  }, [
    selectedBatch,
    debouncedText.search,
    debouncedText.roll,
    filters.city,
    filters.cityArea,
    filters.district,
    filters.taluka,
    filters.kshetra,
    filters.room,
    filters.bloodGroup,
    filters.caste,
    filters.category,
    filters.maritalStatus,
    filters.hasGoggles,
    filters.status,
    filters.availabilityStatus,
    filters.sort,
  ]);

  const requestKey = `${queryString}::${refreshTick}`;
  const [loadedKey, setLoadedKey] = useState("");
  const loading = loadedKey !== requestKey;

  const updateFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearAllFilters = () => {
    setFilters(INITIAL_FILTERS);
    setDebouncedText({ search: "", roll: "" });
  };

  useEffect(() => {
    const controller = new AbortController();
    const shouldFetchMeta =
      metaLoadedBatchRef.current !== selectedBatch || refreshTick > 0;
    const url = `/api/sevaks?${queryString}${shouldFetchMeta ? "&includeMeta=1" : ""}`;

    fetch(url, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        setSevaks(data.sevaks || []);
        setTotal(data.total || 0);
        if (data.meta) {
          setMeta(data.meta);
          metaLoadedBatchRef.current = selectedBatch;
        }
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        toast.error("Failed to load Sevaks.");
        setLoadedKey(requestKey);
      });

    return () => controller.abort();
  }, [queryString, requestKey, selectedBatch, refreshTick]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/masters?categoryKey=KSHETRA&includeUsage=0").then((r) =>
        r.ok ? r.json() : []
      ),
      fetch("/api/room").then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([kshetraRes, roomItems]) => {
        if (!active) return;
        const items = Array.isArray(kshetraRes?.items)
          ? kshetraRes.items
          : Array.isArray(kshetraRes)
          ? kshetraRes
          : [];
        const map: Record<string, string> = {};
        for (const item of items) {
          if (item?._id && item?.name) map[String(item._id)] = item.name;
        }
        setKshetraMap(map);

        if (Array.isArray(roomItems)) {
          setRooms(roomItems as RoomOption[]);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const filteredCityAreas = useMemo(() => {
    const allAreas = meta?.cityAreas || [];
    if (!filters.city) return allAreas;
    const cityLower = filters.city.toLowerCase();
    return allAreas.filter(
      (a) => !a.extra || a.extra.toLowerCase() === cityLower
    );
  }, [meta?.cityAreas, filters.city]);

  const advancedActiveCount = useMemo(() => {
    return [
      filters.kshetra,
      filters.room,
      filters.district,
      filters.taluka,
      filters.bloodGroup,
      filters.caste,
      filters.category,
      filters.maritalStatus,
      filters.hasGoggles,
      filters.availabilityStatus,
    ].filter(Boolean).length;
  }, [filters]);

  const activeChips = useMemo(() => {
    const chips: { key: keyof FilterState; label: string; value: string }[] = [];
    if (filters.search.trim()) chips.push({ key: "search", label: "Search", value: filters.search.trim() });
    if (filters.roll.trim()) chips.push({ key: "roll", label: "Roll No", value: filters.roll.trim() });
    if (filters.city) chips.push({ key: "city", label: "City", value: filters.city });
    if (filters.cityArea) chips.push({ key: "cityArea", label: "City Area", value: filters.cityArea });
    if (filters.status) chips.push({ key: "status", label: "Status", value: filters.status });
    if (filters.availabilityStatus) {
      chips.push({ key: "availabilityStatus", label: "Availability", value: filters.availabilityStatus });
    }
    if (filters.room) {
      const roomLbl =
        filters.room === "UNALLOCATED"
          ? "Unallocated"
          : rooms.find((r) => r._id === filters.room)?.roomNumber
          ? `Room ${rooms.find((r) => r._id === filters.room)?.roomNumber}`
          : filters.room;
      chips.push({ key: "room", label: "Room", value: roomLbl });
    }
    if (filters.kshetra) {
      const lbl =
        meta?.kshetras.find((k) => k.value === filters.kshetra)?.label ||
        kshetraMap[filters.kshetra] ||
        filters.kshetra;
      chips.push({ key: "kshetra", label: "Kshetra", value: lbl });
    }
    if (filters.district) chips.push({ key: "district", label: "District", value: filters.district });
    if (filters.taluka) chips.push({ key: "taluka", label: "Taluka", value: filters.taluka });
    if (filters.bloodGroup) {
      const lbl =
        meta?.bloodGroups.find((b) => b.value === filters.bloodGroup)?.label || filters.bloodGroup;
      chips.push({ key: "bloodGroup", label: "Blood Group", value: lbl });
    }
    if (filters.caste) {
      const lbl = meta?.castes.find((c) => c.value === filters.caste)?.label || filters.caste;
      chips.push({ key: "caste", label: "Caste", value: lbl });
    }
    if (filters.category) {
      const lbl =
        meta?.categories.find((c) => c.value === filters.category)?.label || filters.category;
      chips.push({ key: "category", label: "Category", value: lbl });
    }
    if (filters.maritalStatus) {
      const lbl =
        meta?.maritalStatuses.find((m) => m.value === filters.maritalStatus)?.label ||
        filters.maritalStatus;
      chips.push({ key: "maritalStatus", label: "Marital", value: lbl });
    }
    if (filters.hasGoggles) {
      chips.push({
        key: "hasGoggles",
        label: "Goggles",
        value: filters.hasGoggles === "true" ? "With Goggles" : "Without Goggles",
      });
    }
    return chips;
  }, [filters, meta, kshetraMap, rooms]);

  const hasAnyFilter = activeChips.length > 0 || filters.sort !== "roll_asc";

  const updateStatus = async (id: string, status: string, prevStatus: string) => {
    if (status === prevStatus) return;
    setSevaks((prev) => prev.map((s) => (s._id === id ? { ...s, status } : s)));
    try {
      const res = await fetch(`/api/sevaks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update status.");
      }
      setMeta((prev) => {
        if (!prev) return prev;
        const counts = { ...prev.statusCounts };
        if (prevStatus) counts[prevStatus] = Math.max(0, (counts[prevStatus] || 0) - 1);
        counts[status] = (counts[status] || 0) + 1;
        return { ...prev, statusCounts: counts };
      });
      toast.success(`Status updated to "${status}".`);
    } catch (err: unknown) {
      setSevaks((prev) =>
        prev.map((s) => (s._id === id ? { ...s, status: prevStatus } : s))
      );
      const message = err instanceof Error ? err.message : "Failed to update status.";
      toast.error(message);
    }
  };

  const updateAvailability = async (
    id: string,
    availabilityStatus: string,
    prevAvailability: string
  ) => {
    if (availabilityStatus === prevAvailability) return;
    setSevaks((prev) =>
      prev.map((s) => (s._id === id ? { ...s, availabilityStatus } : s))
    );
    try {
      const res = await fetch(`/api/sevaks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availabilityStatus }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update availability.");
      }
      setMeta((prev) => {
        if (!prev?.availabilityCounts) return prev;
        const counts = { ...prev.availabilityCounts };
        const prevKey = prevAvailability || "Available";
        counts[prevKey] = Math.max(0, (counts[prevKey] || 0) - 1);
        counts[availabilityStatus] = (counts[availabilityStatus] || 0) + 1;
        return { ...prev, availabilityCounts: counts };
      });
      toast.success(`Availability updated to "${availabilityStatus}".`);
    } catch (err: unknown) {
      setSevaks((prev) =>
        prev.map((s) =>
          s._id === id ? { ...s, availabilityStatus: prevAvailability } : s
        )
      );
      const message =
        err instanceof Error ? err.message : "Failed to update availability.";
      toast.error(message);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/sevaks/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data?.error || "Failed to delete Sevak.");
        return;
      }
      toast.success(`${deleteTarget.name} deleted successfully.`);
      setDeleteTarget(null);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to delete Sevak.");
    } finally {
      setDeleting(false);
    }
  };

  const confirmTogglePermanentlyInactive = async () => {
    if (!inactiveTarget || savingInactive) return;
    setSavingInactive(true);
    const nextInactive = !inactiveTarget.isCurrentlyInactive;
    try {
      const res = await fetch(`/api/sevaks/${inactiveTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isPermanentlyInactive: nextInactive,
          ...(nextInactive ? { inactiveReason: inactiveReasonInput.trim() } : {}),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        releasedRoom?: string;
        releasedSeatsCount?: number;
      };
      if (!res.ok) {
        toast.error(data?.error || "Failed to update Sevak status.");
        return;
      }

      if (nextInactive) {
        const extras: string[] = [];
        if (data.releasedRoom) extras.push(`Room ${data.releasedRoom} freed`);
        if (data.releasedSeatsCount) extras.push(`${data.releasedSeatsCount} seat(s) freed`);
        toast.success(
          `${inactiveTarget.name} marked Permanently Inactive${
            extras.length ? ` (${extras.join(", ")})` : ""
          }.`
        );
      } else {
        toast.success(`${inactiveTarget.name} restored to Active program.`);
      }
      setInactiveTarget(null);
      setInactiveReasonInput("");
      metaLoadedBatchRef.current = null;
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to update Sevak status.");
    } finally {
      setSavingInactive(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="bg-white/95 dark:bg-[#111216] rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 p-5 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">Sevak Directory</h1>
            <span className="rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/60 px-3 py-0.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
              {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
            </span>
            {meta && (
              <span className="rounded-full bg-slate-100 dark:bg-zinc-900 px-3 py-0.5 text-xs font-medium text-slate-600 dark:text-zinc-300 tabular-nums">
                {total} of{" "}
                {filters.status === "All (Incl. Inactive)"
                  ? meta.totalInBatch
                  : filters.status === "Permanently Inactive"
                  ? meta.permanentlyInactiveCount ?? 0
                  : meta.totalActiveInBatch ?? meta.totalInBatch}{" "}
                Sevaks
              </span>
            )}
            {(meta?.permanentlyInactiveCount ?? 0) > 0 && (
              <button
                type="button"
                onClick={() =>
                  updateFilter(
                    "status",
                    filters.status === "Permanently Inactive" ? "" : "Permanently Inactive"
                  )
                }
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer transition ${
                  filters.status === "Permanently Inactive"
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-rose-50 text-rose-700 border-rose-200/80 hover:bg-rose-100"
                }`}
              >
                {meta?.permanentlyInactiveCount} Permanently Inactive
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Filter and manage registered Sevaks by roll number, city area, kshetra, room, and profile attributes.
          </p>
        </div>
        <div className="flex items-center flex-wrap gap-2">
          <BulkPhotoUploadDialog
            batch={selectedBatch}
            onUploaded={() => setRefreshTick((t) => t + 1)}
          />
          <SevakDirectoryExportDialog
            sevaks={sevaks}
            batch={selectedBatch}
            kshetraMap={kshetraMap}
          />
          <ShareRegistrationLinkButton />
          <Link href="/sevaks/register">
            <Button className="rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs px-4 cursor-pointer">
              <UserPlus className="w-4 h-4 mr-1.5" />
              New Registration
            </Button>
          </Link>
        </div>
      </div>

      <div className="bg-white/95 dark:bg-[#111216] rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none overflow-hidden">
        {/* Primary Filters Bar */}
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
            {/* Search */}
            <div className="relative lg:col-span-3">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={filters.search}
                onChange={(e) => updateFilter("search", e.target.value)}
                placeholder="Search Name, YTK ID, Roll, Mobile..."
                className="pl-9 pr-8 h-9 text-xs"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => updateFilter("search", "")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Roll Number */}
            <div className="relative lg:col-span-2">
              <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <Input
                value={filters.roll}
                onChange={(e) => updateFilter("roll", e.target.value)}
                placeholder={
                  meta?.rollRange
                    ? `Roll (${meta.rollRange.min}-${meta.rollRange.max} or 5,12)`
                    : "Roll (e.g. 12 or 1-25)"
                }
                title="Enter a single roll number (12), a range (1-25), or comma-separated numbers (1, 5, 12)"
                className="pl-7 pr-7 h-9 text-xs"
              />
              {filters.roll && (
                <button
                  type="button"
                  onClick={() => updateFilter("roll", "")}
                  className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear roll filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* City */}
            <div className="lg:col-span-2">
              <FilterSelect
                placeholder="All Cities"
                options={meta?.cities || []}
                value={filters.city}
                onChange={(val) => {
                  setFilters((prev) => ({
                    ...prev,
                    city: val,
                    cityArea:
                      val &&
                      prev.cityArea &&
                      meta?.cityAreas.some(
                        (a) =>
                          a.value === prev.cityArea &&
                          a.extra &&
                          a.extra.toLowerCase() !== val.toLowerCase()
                      )
                        ? ""
                        : prev.cityArea,
                  }));
                }}
              />
            </div>

            {/* City Area */}
            <div className="lg:col-span-2">
              <FilterSelect
                placeholder="All City Areas"
                options={filteredCityAreas}
                value={filters.cityArea}
                onChange={(val) => updateFilter("cityArea", val)}
              />
            </div>

            {/* Status */}
            <div className="lg:col-span-2">
              <AppSelect
                value={filters.status}
                onValueChange={(v) => updateFilter("status", v)}
                aria-label="Filter by status"
                className={`w-full h-9 rounded-lg px-2.5 text-xs ${
                  filters.status
                    ? "border-blue-300 bg-blue-50/50 text-blue-800 dark:text-blue-300 font-medium"
                    : "text-slate-700"
                }`}
                options={[
                  {
                    value: "",
                    label: `All Active${
                      typeof meta?.totalActiveInBatch === "number"
                        ? ` (${meta.totalActiveInBatch})`
                        : ""
                    }`,
                  },
                  {
                    value: "Arrived",
                    label: `Arrived${
                      meta?.statusCounts?.Arrived ? ` (${meta.statusCounts.Arrived})` : ""
                    }`,
                  },
                  {
                    value: "Not Arrived",
                    label: `Not Arrived${
                      meta?.statusCounts?.["Not Arrived"]
                        ? ` (${meta.statusCounts["Not Arrived"]})`
                        : ""
                    }`,
                  },
                  {
                    value: "Not Complete",
                    label: `Not Complete${
                      meta?.statusCounts?.["Not Complete"]
                        ? ` (${meta.statusCounts["Not Complete"]})`
                        : ""
                    }`,
                  },
                  {
                    value: "Permanently Inactive",
                    label: `Permanently Inactive (${meta?.permanentlyInactiveCount ?? 0})`,
                  },
                  {
                    value: "All (Incl. Inactive)",
                    label: `All (Incl. Inactive${
                      typeof meta?.totalInBatch === "number" ? ` · ${meta.totalInBatch}` : ""
                    })`,
                  },
                ]}
              />
            </div>

            {/* More Filters Toggle */}
            <div className="lg:col-span-1 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowMoreFilters((v) => !v)}
                className={`h-9 w-full rounded-lg border px-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  showMoreFilters || advancedActiveCount > 0
                    ? "border-blue-300 bg-blue-50 text-blue-700"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
                title="More Filters & Sorting"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="lg:hidden xl:inline">More</span>
                {advancedActiveCount > 0 && (
                  <span className="rounded-full bg-blue-600 text-white text-[10px] px-1.5 leading-4 font-semibold">
                    {advancedActiveCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Expandable Other Filters Panel */}
          {showMoreFilters && (
            <div className="pt-3 mt-1 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
              <FilterSelect
                label="Talim Kshetra"
                placeholder="All Kshetras"
                options={meta?.kshetras || []}
                value={filters.kshetra}
                onChange={(val) => updateFilter("kshetra", val)}
              />

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Room Allocation
                </label>
                <AppSelect
                  value={filters.room}
                  onValueChange={(v) => updateFilter("room", v)}
                  aria-label="Filter by Room Allocation"
                  className="w-full h-9 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All Rooms" },
                    { value: "UNALLOCATED", label: "Unallocated (No Room)" },
                    ...rooms.map((r) => ({
                      value: r._id,
                      label: `Room ${r.roomNumber} (${r.floor})`,
                    })),
                  ]}
                />
              </div>

              <FilterSelect
                label="District"
                placeholder="All Districts"
                options={meta?.districts || []}
                value={filters.district}
                onChange={(val) => updateFilter("district", val)}
              />

              <FilterSelect
                label="Taluka"
                placeholder="All Talukas"
                options={meta?.talukas || []}
                value={filters.taluka}
                onChange={(val) => updateFilter("taluka", val)}
              />

              <FilterSelect
                label="Blood Group"
                placeholder="All Blood Groups"
                options={meta?.bloodGroups || []}
                value={filters.bloodGroup}
                onChange={(val) => updateFilter("bloodGroup", val)}
              />

              <FilterSelect
                label="Caste"
                placeholder="All Castes"
                options={meta?.castes || []}
                value={filters.caste}
                onChange={(val) => updateFilter("caste", val)}
              />

              <FilterSelect
                label="Category"
                placeholder="All Categories"
                options={meta?.categories || []}
                value={filters.category}
                onChange={(val) => updateFilter("category", val)}
              />

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Marital Status
                </label>
                <AppSelect
                  value={filters.maritalStatus}
                  onValueChange={(v) => updateFilter("maritalStatus", v)}
                  aria-label="Filter by Marital Status"
                  className="w-full h-9 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All Marital Statuses" },
                    ...(meta?.maritalStatuses?.length
                      ? meta.maritalStatuses
                      : [
                          { value: "SINGLE", label: "Single" },
                          { value: "MARRIED", label: "Married" },
                        ]
                    ).map((m) => ({
                      value: m.value,
                      label: `${m.label}${
                        "count" in m && typeof m.count === "number" ? ` (${m.count})` : ""
                      }`,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Goggles / Specs
                </label>
                <AppSelect
                  value={filters.hasGoggles}
                  onValueChange={(v) => updateFilter("hasGoggles", v)}
                  aria-label="Filter by Goggles"
                  className="w-full h-9 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All" },
                    { value: "true", label: "With Goggles" },
                    { value: "false", label: "Without Goggles" },
                  ]}
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Availability
                </label>
                <AppSelect
                  value={filters.availabilityStatus}
                  onValueChange={(v) => updateFilter("availabilityStatus", v)}
                  aria-label="Filter by Availability"
                  className="w-full h-9 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "", label: "All Availability" },
                    {
                      value: "Available",
                      label: `Available${
                        meta?.availabilityCounts?.Available
                          ? ` (${meta.availabilityCounts.Available})`
                          : ""
                      }`,
                    },
                    {
                      value: "Sick",
                      label: `Sick${
                        meta?.availabilityCounts?.Sick
                          ? ` (${meta.availabilityCounts.Sick})`
                          : ""
                      }`,
                    },
                    {
                      value: "Unavailable",
                      label: `Unavailable${
                        meta?.availabilityCounts?.Unavailable
                          ? ` (${meta.availabilityCounts.Unavailable})`
                          : ""
                      }`,
                    },
                  ]}
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Sort By
                </label>
                <AppSelect
                  value={filters.sort}
                  onValueChange={(v) => updateFilter("sort", v)}
                  aria-label="Sort Sevaks"
                  className="w-full h-9 rounded-lg px-2.5 text-xs"
                  options={[
                    { value: "roll_asc", label: "Roll No (Low → High)" },
                    { value: "roll_desc", label: "Roll No (High → Low)" },
                    { value: "name_asc", label: "Name (A → Z)" },
                    { value: "name_desc", label: "Name (Z → A)" },
                    { value: "city_asc", label: "City / Area (A → Z)" },
                    { value: "newest", label: "Newest First" },
                  ]}
                />
              </div>
            </div>
          )}

          {/* Active Filter Chips */}
          {hasAnyFilter && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {activeChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200/80 px-2.5 py-0.5 text-[11px] font-medium text-blue-700"
                >
                  <span className="text-blue-500">{chip.label}:</span>
                  <span>{chip.value}</span>
                  <button
                    type="button"
                    onClick={() => updateFilter(chip.key, "")}
                    className="ml-0.5 rounded-full hover:bg-blue-200/60 p-0.5 cursor-pointer"
                    aria-label={`Remove ${chip.label} filter`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {filters.sort !== "roll_asc" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                  Sort: {filters.sort.replace("_", " ").toUpperCase()}
                  <button
                    type="button"
                    onClick={() => updateFilter("sort", "roll_asc")}
                    className="ml-0.5 rounded-full hover:bg-slate-200 p-0.5 cursor-pointer"
                    aria-label="Reset sort"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer transition"
              >
                <RotateCcw className="w-3 h-3" />
                Clear all
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto max-h-[70vh] overflow-y-auto">
          <table className="w-full min-w-[1180px] text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#161616]">
              <tr className="border-b border-slate-200 dark:border-zinc-800 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">View</th>
                <th className="py-3 px-4 whitespace-nowrap">Roll No</th>
                <th className="py-3 px-4 whitespace-nowrap">Photo</th>
                <th className="py-3 px-4 whitespace-nowrap">YTK ID</th>
                <th className="py-3 px-4 min-w-[200px] whitespace-nowrap">Full Name</th>
                <th className="py-3 px-4 min-w-[190px] whitespace-nowrap">City / Area / Kshetra</th>
                <th className="py-3 px-4 min-w-[135px] whitespace-nowrap">Room</th>
                <th className="py-3 px-4 whitespace-nowrap">Mobile</th>
                <th className="py-3 px-4 whitespace-nowrap">Availability</th>
                <th className="py-3 px-4 min-w-[260px] whitespace-nowrap">Sevak Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <TableRowsSkeleton rows={5} cols={11} />
              ) : sevaks.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    {activeChips.length > 0 ? (
                      <div className="space-y-2">
                        <p>No Sevaks match the selected filters.</p>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={clearAllFilters}
                          className="rounded-xl text-xs h-8 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                          Clear All Filters
                        </Button>
                      </div>
                    ) : (
                      <>
                        No Sevaks registered yet. Click &ldquo;New Registration&rdquo; to add the first Sevak.
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                sevaks.map((s) => {
                  const fullName = `${s.personal?.firstName || ""} ${s.personal?.middleName || ""} ${s.personal?.lastName || ""}`.trim();
                  const avatarUrl = s.personal?.latestPhotoUrl || s.personal?.sevakPhotoUrl;
                  const cityVal = s.addresses?.current?.cityVillage;
                  const cityDisplay =
                    typeof cityVal === "string"
                      ? cityVal
                      : cityVal?.name || "—";
                  const areaVal = s.addresses?.current?.cityArea;
                  const areaDisplay =
                    typeof areaVal === "string" ? areaVal : areaVal?.name || "";
                  const kshetraVal = s.addresses?.talimKshetra;
                  const kshetraDisplay =
                    typeof kshetraVal === "object" && kshetraVal !== null
                      ? kshetraVal.name || "—"
                      : kshetraMap[String(kshetraVal || "")] || String(kshetraVal || "") || "—";
                  const avail = s.availabilityStatus || "Available";
                  const availStyle =
                    avail === "Sick"
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : avail === "Unavailable"
                      ? "bg-rose-50 text-rose-800 border-rose-200"
                      : "bg-emerald-50 text-emerald-800 border-emerald-200";
                  const isLeft = Boolean(s.isPermanentlyInactive);
                  return (
                    <tr
                      key={s._id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-zinc-900/40 transition-colors ${
                        isLeft ? "bg-rose-50/25 dark:bg-rose-950/10" : ""
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setViewSevakId(s._id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer transition"
                          title="View Sevak Profile"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                        {s.rollNumber ?? s.rollNo ?? "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={fullName}
                            className={`w-9 h-9 rounded-full object-cover border border-slate-200 ${
                              isLeft ? "grayscale opacity-75" : ""
                            }`}
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center font-semibold">
                            {s.personal?.firstName?.[0] || "S"}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-blue-600 whitespace-nowrap">
                        {s.ytkId}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{fullName}</span>
                          {isLeft && (
                            <span
                              title={s.inactiveReason || "Left Program / Permanently Inactive"}
                              className="inline-flex items-center rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-700"
                            >
                              Inactive
                            </span>
                          )}
                        </div>
                        {isLeft && s.inactiveReason ? (
                          <p className="text-[10px] text-slate-500 max-w-[200px] truncate mt-0.5">
                            {s.inactiveReason}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {cityDisplay || "—"}
                          {areaDisplay ? (
                            <span className="text-slate-500 font-normal"> · {areaDisplay}</span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {kshetraDisplay || "—"}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {s.roomAllocation ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 whitespace-nowrap">
                            Rm {s.roomAllocation.roomNumber} · {s.roomAllocation.sleepingType}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {s.contact?.primary?.mobileNo || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {isLeft ? (
                          <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                            Inactive
                          </span>
                        ) : (
                          <AppSelect
                            size="sm"
                            aria-label={`Availability for ${fullName}`}
                            value={avail}
                            onValueChange={(v) =>
                              void updateAvailability(s._id, v, avail)
                            }
                            className={`h-7 rounded-full px-2.5 text-[11px] font-semibold ${availStyle}`}
                            options={[
                              { value: "Available", label: "Available" },
                              { value: "Sick", label: "Sick" },
                              { value: "Unavailable", label: "Unavailable" },
                            ]}
                          />
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-3 whitespace-nowrap">
                          {["Not Arrived", "Arrived", "Not Complete"].map((st) => (
                            <label
                              key={st}
                              className={`inline-flex items-center gap-1 ${
                                isLeft ? "cursor-not-allowed opacity-65" : "cursor-pointer"
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={isLeft}
                                checked={s.status === st}
                                onChange={() => updateStatus(s._id, st, s.status)}
                                className="rounded border-slate-300 text-blue-600 cursor-pointer disabled:cursor-not-allowed"
                              />
                              <span
                                className={`text-[11px] font-medium ${
                                  s.status === st
                                    ? st === "Arrived"
                                      ? "text-emerald-700"
                                      : st === "Not Complete"
                                      ? "text-amber-700"
                                      : "text-rose-700"
                                    : "text-slate-500"
                                }`}
                              >
                                {st}
                              </span>
                            </label>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={downloadingRowPdfId === s._id}
                            onClick={() => void handleDownloadRowProfilePdf(s._id)}
                            title="Download Profile PDF"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer transition disabled:opacity-50"
                          >
                            {downloadingRowPdfId === s._id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <Link
                            href={`/sevaks/${s._id}`}
                            title="Edit Sevak Profile"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setInactiveReasonInput(s.inactiveReason || "");
                              setInactiveTarget({
                                id: s._id,
                                name: fullName || s.ytkId || "this Sevak",
                                ytkId: s.ytkId,
                                isCurrentlyInactive: isLeft,
                                reason: s.inactiveReason || "",
                              });
                            }}
                            title={
                              isLeft
                                ? "Restore Sevak to Active"
                                : "Mark Permanently Inactive (Left Program)"
                            }
                            className={`p-1.5 rounded-lg cursor-pointer transition ${
                              isLeft
                                ? "text-emerald-600 hover:bg-emerald-50"
                                : "text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                            }`}
                          >
                            {isLeft ? (
                              <UserCheck className="w-3.5 h-3.5" />
                            ) : (
                              <UserX className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: s._id,
                                name: fullName || s.ytkId || "this Sevak",
                                ytkId: s.ytkId,
                              })
                            }
                            title="Delete Sevak"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-[#111216] px-4 py-3 text-xs text-slate-600 dark:text-zinc-400 rounded-b-3xl">
          <span>
            Showing all <span className="font-semibold text-slate-900 dark:text-zinc-100">{sevaks.length}</span> matching Sevak(s)
            {meta?.totalInBatch ? ` out of ${meta.totalInBatch} in batch` : ""}
          </span>
          <span className="text-[11px] text-slate-400">
            Scroll vertically &amp; horizontally to view full details
          </span>
        </div>
      </div>

      {/* Read-Only Full Sevak Profile View & PDF Modal */}
      <SevakProfileViewModal
        sevakId={viewSevakId}
        onClose={() => setViewSevakId(null)}
      />

      {/* Permanently Inactive Confirmation / Restore Dialog */}
      <Dialog
        open={Boolean(inactiveTarget)}
        onOpenChange={(open) => {
          if (!open && !savingInactive) {
            setInactiveTarget(null);
            setInactiveReasonInput("");
          }
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              {inactiveTarget?.isCurrentlyInactive
                ? "Restore Sevak to Active"
                : "Mark Permanently Inactive"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 leading-relaxed">
              {inactiveTarget?.isCurrentlyInactive ? (
                <>
                  Restore{" "}
                  <span className="font-semibold text-slate-900">{inactiveTarget?.name}</span>
                  {inactiveTarget?.ytkId ? ` (${inactiveTarget.ytkId})` : ""} back to the active
                  Satra roster so they can participate in room, seat, group, and exam allocations.
                </>
              ) : (
                <>
                  Mark{" "}
                  <span className="font-semibold text-slate-900">{inactiveTarget?.name}</span>
                  {inactiveTarget?.ytkId ? ` (${inactiveTarget.ytkId})` : ""} as Permanently
                  Inactive (left the program and returned home). Their full profile and history
                  will be preserved, while active room/seat allocations are freed and future
                  room/seat/group/exam rosters exclude them.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {!inactiveTarget?.isCurrentlyInactive && (
            <div className="space-y-1.5 my-2">
              <label className="block text-xs font-medium text-slate-700">
                Reason / Note (Optional)
              </label>
              <Input
                value={inactiveReasonInput}
                onChange={(e) => setInactiveReasonInput(e.target.value)}
                placeholder="e.g., Left program and went home"
                className="h-9 text-xs"
              />
            </div>
          )}

          <DialogFooter className="mt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={savingInactive}
              onClick={() => {
                setInactiveTarget(null);
                setInactiveReasonInput("");
              }}
              className="rounded-xl text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={savingInactive}
              onClick={confirmTogglePermanentlyInactive}
              className={`rounded-xl text-white text-xs cursor-pointer ${
                inactiveTarget?.isCurrentlyInactive
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-amber-600 hover:bg-amber-700"
              }`}
            >
              {savingInactive && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              {inactiveTarget?.isCurrentlyInactive
                ? "Yes, Restore Active"
                : "Yes, Mark Permanently Inactive"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Popup */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Delete Sevak
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900">
                {deleteTarget?.name}
              </span>
              {deleteTarget?.ytkId ? ` (${deleteTarget.ytkId})` : ""}? This action cannot be undone.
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
              onClick={confirmDelete}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Yes, Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
