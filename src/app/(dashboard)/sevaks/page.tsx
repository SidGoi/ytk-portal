"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import { Pagination } from "@/components/ui/Pagination";
import { TableRowsSkeleton } from "@/components/ui/PageSkeletons";
import { FilterSelect, type FilterOption } from "@/components/ui/FilterSelect";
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
<<<<<<< HEAD
import { UserPlus, Search, Pencil, Trash2, Loader2, X, Filter } from "lucide-react";

interface MasterItemOption {
  _id: string;
  name: string;
}

interface RoomOption {
  _id: string;
  roomNumber: string;
  floor: string;
=======
import {
  UserPlus,
  Search,
  Pencil,
  Trash2,
  Loader2,
  SlidersHorizontal,
  X,
  RotateCcw,
  Hash,
} from "lucide-react";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

interface NamedValue {
  _id?: string;
  name?: string;
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
}

interface SevakRow {
  _id: string;
<<<<<<< HEAD
  ytkId: string;
=======
  ytkId?: string;
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
  rollNumber?: number;
  rollNo?: number;
  status: string;
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    latestPhotoUrl?: string;
    sevakPhotoUrl?: string;
  };
  addresses?: {
    current?: {
<<<<<<< HEAD
      cityVillage?: string | { name?: string };
    };
    talimKshetra?: string | { _id?: string; name?: string };
=======
      cityVillage?: string | NamedValue;
      cityArea?: string | NamedValue;
    };
    talimKshetra?: string | NamedValue;
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
  };
  contact?: {
    primary?: {
      mobileNo?: string;
    };
  };
<<<<<<< HEAD
  roomAllocation?: {
    roomId?: string;
    roomNumber: string;
    sleepingType: string;
  } | null;
}
=======
}

interface FilterMeta {
  totalInBatch: number;
  rollRange: { min: number; max: number } | null;
  alphabetCounts: Record<string, number>;
  statusCounts: Record<string, number>;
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
  startsWith: string;
  city: string;
  cityArea: string;
  district: string;
  taluka: string;
  kshetra: string;
  bloodGroup: string;
  caste: string;
  category: string;
  maritalStatus: string;
  hasGoggles: string;
  status: string;
  sort: string;
}

const INITIAL_FILTERS: FilterState = {
  search: "",
  roll: "",
  startsWith: "",
  city: "",
  cityArea: "",
  district: "",
  taluka: "",
  kshetra: "",
  bloodGroup: "",
  caste: "",
  category: "",
  maritalStatus: "",
  hasGoggles: "",
  status: "",
  sort: "roll_asc",
};
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1

export default function SevakDirectoryPage() {
  const { selectedBatch } = useBatch();
  const [sevaks, setSevaks] = useState<SevakRow[]>([]);
<<<<<<< HEAD
  const [kshetras, setKshetras] = useState<MasterItemOption[]>([]);
  const [kshetraMap, setKshetraMap] = useState<Record<string, string>>({});
  const [cities, setCities] = useState<string[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [kshetraFilter, setKshetraFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [sortBy, setSortBy] = useState("newest");
=======
  const [kshetraMap, setKshetraMap] = useState<Record<string, string>>({});
  const [pageState, setPageState] = useState<{ batch: string; page: number }>({
    batch: selectedBatch,
    page: 1,
  });
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [debouncedText, setDebouncedText] = useState({ search: "", roll: "" });
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [meta, setMeta] = useState<FilterMeta | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    ytkId?: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const metaLoadedBatchRef = useRef<string | null>(null);

<<<<<<< HEAD
  const fetchSevaks = useCallback(async () => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    if (selectedBatch) params.set("batch", selectedBatch);
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    if (kshetraFilter) params.set("kshetra", kshetraFilter);
    if (cityFilter) params.set("city", cityFilter);
    if (roomFilter) params.set("room", roomFilter);
    if (sortBy) params.set("sort", sortBy);

    const res = await fetch(`/api/sevaks?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to load Sevaks");
    return (await res.json()) as {
      sevaks?: SevakRow[];
      totalPages?: number;
      total?: number;
      cities?: string[];
    };
  }, [page, selectedBatch, search, statusFilter, kshetraFilter, cityFilter, roomFilter, sortBy]);

  const reloadSevaks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSevaks();
      setSevaks(data.sevaks || []);
      setTotalPages(data.totalPages || 1);
      setTotal(data.total || 0);
      if (Array.isArray(data.cities)) setCities(data.cities);
    } catch {
      toast.error("Failed to load Sevaks.");
    } finally {
      setLoading(false);
    }
  }, [fetchSevaks]);

  useEffect(() => {
    let active = true;
    fetchSevaks()
      .then((data) => {
        if (!active) return;
        setSevaks(data.sevaks || []);
        setTotalPages(data.totalPages || 1);
        setTotal(data.total || 0);
        if (Array.isArray(data.cities)) setCities(data.cities);
      })
      .catch(() => {
        if (active) toast.error("Failed to load Sevaks.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSevaks]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/masters/KSHETRA").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/room").then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([kshetraItems, roomItems]) => {
        if (!active) return;
        if (Array.isArray(kshetraItems)) {
          const valid = (kshetraItems as MasterItemOption[]).filter(
            (i) => i?._id && i?.name
          );
          setKshetras(valid);
          const map: Record<string, string> = {};
          for (const item of valid) map[String(item._id)] = item.name;
          setKshetraMap(map);
        }
        if (Array.isArray(roomItems)) {
          setRooms(roomItems as RoomOption[]);
        }
=======
  const page = pageState.batch === selectedBatch ? pageState.page : 1;
  const setPage = (newPage: number) =>
    setPageState({ batch: selectedBatch, page: newPage });

  // Debounce free-text inputs (search & roll)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedText({ search: filters.search, roll: filters.roll });
    }, 220);
    return () => clearTimeout(timer);
  }, [filters.search, filters.roll]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    if (selectedBatch) params.set("batch", selectedBatch);
    if (debouncedText.search.trim()) params.set("search", debouncedText.search.trim());
    if (debouncedText.roll.trim()) params.set("roll", debouncedText.roll.trim());
    if (filters.startsWith) params.set("startsWith", filters.startsWith);
    if (filters.city) params.set("city", filters.city);
    if (filters.cityArea) params.set("cityArea", filters.cityArea);
    if (filters.district) params.set("district", filters.district);
    if (filters.taluka) params.set("taluka", filters.taluka);
    if (filters.kshetra) params.set("kshetra", filters.kshetra);
    if (filters.bloodGroup) params.set("bloodGroup", filters.bloodGroup);
    if (filters.caste) params.set("caste", filters.caste);
    if (filters.category) params.set("category", filters.category);
    if (filters.maritalStatus) params.set("maritalStatus", filters.maritalStatus);
    if (filters.hasGoggles) params.set("hasGoggles", filters.hasGoggles);
    if (filters.status) params.set("status", filters.status);
    if (filters.sort && filters.sort !== "roll_asc") params.set("sort", filters.sort);
    return params.toString();
  }, [
    page,
    selectedBatch,
    debouncedText.search,
    debouncedText.roll,
    filters.startsWith,
    filters.city,
    filters.cityArea,
    filters.district,
    filters.taluka,
    filters.kshetra,
    filters.bloodGroup,
    filters.caste,
    filters.category,
    filters.maritalStatus,
    filters.hasGoggles,
    filters.status,
    filters.sort,
  ]);

  const requestKey = `${queryString}::${refreshTick}`;
  const [loadedKey, setLoadedKey] = useState("");
  const loading = loadedKey !== requestKey;

  const updateFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const clearAllFilters = () => {
    setFilters(INITIAL_FILTERS);
    setDebouncedText({ search: "", roll: "" });
    setPage(1);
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
        setTotalPages(data.totalPages || 1);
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
    fetch("/api/masters?categoryKey=KSHETRA&includeUsage=0")
      .then((r) => r.json())
      .then((res) => {
        const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
        const map: Record<string, string> = {};
        for (const item of items) {
          if (item?._id && item?.name) map[String(item._id)] = item.name;
        }
        setKshetraMap(map);
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

<<<<<<< HEAD
  const hasActiveFilters = Boolean(
    search.trim() ||
      statusFilter ||
      kshetraFilter ||
      cityFilter ||
      roomFilter ||
      sortBy !== "newest"
  );

  const clearAllFilters = () => {
    setSearch("");
    setStatusFilter("");
    setKshetraFilter("");
    setCityFilter("");
    setRoomFilter("");
    setSortBy("newest");
    setPage(1);
  };
=======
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
      filters.district,
      filters.taluka,
      filters.bloodGroup,
      filters.caste,
      filters.category,
      filters.maritalStatus,
      filters.hasGoggles,
    ].filter(Boolean).length;
  }, [filters]);

  const activeChips = useMemo(() => {
    const chips: { key: keyof FilterState; label: string; value: string }[] = [];
    if (filters.search.trim()) chips.push({ key: "search", label: "Search", value: filters.search.trim() });
    if (filters.roll.trim()) chips.push({ key: "roll", label: "Roll No", value: filters.roll.trim() });
    if (filters.startsWith) chips.push({ key: "startsWith", label: "Starts With", value: filters.startsWith });
    if (filters.city) chips.push({ key: "city", label: "City", value: filters.city });
    if (filters.cityArea) chips.push({ key: "cityArea", label: "City Area", value: filters.cityArea });
    if (filters.status) chips.push({ key: "status", label: "Status", value: filters.status });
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
  }, [filters, meta, kshetraMap]);

  const hasAnyFilter = activeChips.length > 0 || filters.sort !== "roll_asc";
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1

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
<<<<<<< HEAD
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
=======
      const message = err instanceof Error ? err.message : "Failed to update status.";
      toast.error(message);
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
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
<<<<<<< HEAD
      reloadSevaks();
=======
      setRefreshTick((t) => t + 1);
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
    } catch {
      toast.error("Failed to delete Sevak.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold text-slate-900">Sevak Directory</h1>
            <span className="rounded-lg bg-blue-50 border border-blue-200/70 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
            </span>
            {meta && (
              <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {total} of {meta.totalInBatch} Sevaks
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
<<<<<<< HEAD
            {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"} • {total} Sevak
            {total === 1 ? "" : "s"} found
=======
            Filter and manage registered Sevaks by roll number, name alphabet, city area, kshetra, and profile attributes.
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
          </p>
        </div>
        <Link href="/sevaks/register">
          <Button className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer">
            <UserPlus className="w-4 h-4 mr-1.5" />
            New Registration
          </Button>
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
<<<<<<< HEAD
        {/* Multi-Filter Toolbar */}
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search YTK ID, Roll No, Name, Mobile, City..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white"
            >
              <option value="">All Statuses</option>
              <option value="Arrived">Arrived</option>
              <option value="Not Arrived">Not Arrived</option>
              <option value="Not Complete">Not Complete</option>
            </select>

            <select
              value={kshetraFilter}
              onChange={(e) => {
                setKshetraFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white max-w-[180px]"
            >
              <option value="">All Kshetras</option>
              {kshetras.map((k) => (
                <option key={k._id} value={k._id}>
                  {k.name}
                </option>
              ))}
            </select>

            <select
              value={cityFilter}
              onChange={(e) => {
                setCityFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white max-w-[180px]"
            >
              <option value="">All Cities / Villages</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={roomFilter}
              onChange={(e) => {
                setRoomFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white max-w-[170px]"
            >
              <option value="">All Rooms</option>
              <option value="UNALLOCATED">Unallocated (No Room)</option>
              {rooms.map((r) => (
                <option key={r._id} value={r._id}>
                  Room {r.roomNumber} ({r.floor})
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="rollAsc">Sort: Roll No (Asc)</option>
              <option value="rollDesc">Sort: Roll No (Desc)</option>
              <option value="nameAsc">Sort: Name (A - Z)</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Filter className="w-3 h-3 text-blue-600" />
              <span>
                Showing {total} matching Sevak{total === 1 ? "" : "s"}
              </span>
=======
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
                  setPage(1);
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
              <select
                value={filters.status}
                onChange={(e) => updateFilter("status", e.target.value)}
                className={`w-full h-9 rounded-lg border px-2.5 text-xs cursor-pointer ${
                  filters.status
                    ? "border-blue-300 bg-blue-50/50 text-blue-800 font-medium"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                <option value="">All Statuses</option>
                <option value="Arrived">
                  Arrived{meta?.statusCounts?.Arrived ? ` (${meta.statusCounts.Arrived})` : ""}
                </option>
                <option value="Not Arrived">
                  Not Arrived
                  {meta?.statusCounts?.["Not Arrived"]
                    ? ` (${meta.statusCounts["Not Arrived"]})`
                    : ""}
                </option>
                <option value="Not Complete">
                  Not Complete
                  {meta?.statusCounts?.["Not Complete"]
                    ? ` (${meta.statusCounts["Not Complete"]})`
                    : ""}
                </option>
              </select>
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

          {/* Name Starting Alphabet A-Z Strip */}
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span className="text-[11px] font-medium text-slate-500 mr-1.5">
              Name A–Z:
            </span>
            <button
              type="button"
              onClick={() => updateFilter("startsWith", "")}
              className={`h-6 px-2 rounded-md text-[11px] font-medium transition cursor-pointer ${
                !filters.startsWith
                  ? "bg-blue-600 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All
            </button>
            {ALPHABET.map((letter) => {
              const count = meta?.alphabetCounts?.[letter] ?? null;
              const isSelected = filters.startsWith === letter;
              const isDisabled = count === 0 && !isSelected;
              return (
                <button
                  key={letter}
                  type="button"
                  disabled={isDisabled}
                  title={count !== null ? `${letter}: ${count} Sevak(s)` : letter}
                  onClick={() => updateFilter("startsWith", isSelected ? "" : letter)}
                  className={`h-6 min-w-6 px-1.5 rounded-md text-[11px] font-medium transition ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-2xs cursor-pointer"
                      : isDisabled
                      ? "bg-slate-50 text-slate-300 cursor-not-allowed"
                      : "bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                  }`}
                >
                  {letter}
                </button>
              );
            })}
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
                <select
                  value={filters.maritalStatus}
                  onChange={(e) => updateFilter("maritalStatus", e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 cursor-pointer"
                >
                  <option value="">All Marital Statuses</option>
                  {(meta?.maritalStatuses?.length
                    ? meta.maritalStatuses
                    : [
                        { value: "SINGLE", label: "Single" },
                        { value: "MARRIED", label: "Married" },
                      ]
                  ).map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                      {"count" in m && typeof m.count === "number" ? ` (${m.count})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Goggles / Specs
                </label>
                <select
                  value={filters.hasGoggles}
                  onChange={(e) => updateFilter("hasGoggles", e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 cursor-pointer"
                >
                  <option value="">All</option>
                  <option value="true">With Goggles</option>
                  <option value="false">Without Goggles</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Sort By
                </label>
                <select
                  value={filters.sort}
                  onChange={(e) => updateFilter("sort", e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 cursor-pointer"
                >
                  <option value="roll_asc">Roll No (Low → High)</option>
                  <option value="roll_desc">Roll No (High → Low)</option>
                  <option value="name_asc">Name (A → Z)</option>
                  <option value="name_desc">Name (Z → A)</option>
                  <option value="city_asc">City / Area (A → Z)</option>
                  <option value="newest">Newest First</option>
                </select>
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
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-3 px-4">Roll No</th>
                <th className="py-3 px-4">Photo</th>
                <th className="py-3 px-4">YTK ID</th>
                <th className="py-3 px-4">Full Name</th>
<<<<<<< HEAD
                <th className="py-3 px-4">City / Kshetra</th>
                <th className="py-3 px-4">Room</th>
=======
                <th className="py-3 px-4">City / Area / Kshetra</th>
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Sevak Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <TableRowsSkeleton rows={5} cols={9} />
              ) : sevaks.length === 0 ? (
                <tr>
<<<<<<< HEAD
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    {hasActiveFilters
                      ? "No Sevaks match the selected filters."
                      : "No Sevaks registered yet. Click \"New Registration\" to add the first Sevak."}
=======
                  <td colSpan={8} className="py-10 text-center text-slate-400">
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
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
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
                  return (
                    <tr key={s._id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {s.rollNumber ?? s.rollNo ?? "—"}
                      </td>
                      <td className="py-3 px-4">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={fullName}
                            className="w-9 h-9 rounded-full object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center font-semibold">
                            {s.personal?.firstName?.[0] || "S"}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-blue-600">{s.ytkId}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{fullName}</td>
                      <td className="py-3 px-4 text-slate-600">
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
                      <td className="py-3 px-4">
                        {s.roomAllocation ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                            Rm {s.roomAllocation.roomNumber} · {s.roomAllocation.sleepingType}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {s.contact?.primary?.mobileNo || "—"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {["Not Arrived", "Arrived", "Not Complete"].map((st) => (
                            <label key={st} className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={s.status === st}
                                onChange={() => updateStatus(s._id, st, s.status)}
                                className="rounded border-slate-300 text-blue-600 cursor-pointer"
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
                          <Link
                            href={`/sevaks/${s._id}`}
                            title="Edit Sevak Profile"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Link>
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

        <Pagination page={page} totalPages={totalPages} totalItems={total} onPageChange={setPage} />
      </div>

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
