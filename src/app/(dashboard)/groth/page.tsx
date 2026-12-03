"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Award,
  BookOpen,
  Calendar,
  Eye,
  Heart,
  Lightbulb,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useBatch } from "@/context/BatchContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/AppSelect";
import { FilterSelect, type FilterOption } from "@/components/ui/FilterSelect";
import { CalendarPicker } from "@/components/ui/CalendarPicker";
import { TaskListSkeleton } from "@/components/ui/PageSkeletons";
import { SevakProfileViewModal } from "@/components/sevaks/SevakProfileViewModal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type GrowthCategory = "Prasang" | "Gun" | "Skill" | "Vishesh Seva";
type GrowthLevel = "Good" | "Notable" | "Exemplary";

interface SevakOptionRow {
  _id: string;
  ytkId?: string;
  rollNumber?: number;
  talimBatch?: string;
  isPermanentlyInactive?: boolean;
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    latestPhotoUrl?: string;
    sevakPhotoUrl?: string;
  };
  addresses?: {
    current?: {
      cityVillage?: string | { name?: string };
    };
  };
}

interface GrothEntry {
  _id: string;
  sevakId: string;
  sevakName: string;
  sevakYtkId: string;
  sevakRollNumber: number | null;
  sevakCity: string;
  sevakPhotoUrl: string;
  sevakInactive?: boolean;
  talimBatch: string;
  category: GrowthCategory;
  title: string;
  description: string;
  level: GrowthLevel;
  eventDate: string;
  tags: string[];
  recordedByName: string;
  createdAt: string;
}

interface GrothSummary {
  totalEntries: number;
  evaluatedSevaksCount: number;
  byCategory: Record<GrowthCategory, number>;
}

const CATEGORIES: Array<{
  key: GrowthCategory;
  label: string;
  hint: string;
  icon: typeof BookOpen;
  pillClass: string;
  iconBg: string;
}> = [
  {
    key: "Prasang",
    label: "Prasang",
    hint: "Inspiring incident or story",
    icon: BookOpen,
    pillClass:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
    iconBg: "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400",
  },
  {
    key: "Gun",
    label: "Gun",
    hint: "Virtues, humility & values",
    icon: Heart,
    pillClass:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    iconBg:
      "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400",
  },
  {
    key: "Skill",
    label: "Skill",
    hint: "Practical talent & capability",
    icon: Lightbulb,
    pillClass:
      "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",
    iconBg: "bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400",
  },
  {
    key: "Vishesh Seva",
    label: "Vishesh Seva",
    hint: "Special responsibility or seva",
    icon: Award,
    pillClass:
      "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
    iconBg:
      "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400",
  },
];

const CATEGORY_MAP = Object.fromEntries(
  CATEGORIES.map((c) => [c.key, c])
) as Record<GrowthCategory, (typeof CATEGORIES)[number]>;

const LEVEL_BADGE: Record<GrowthLevel, string> = {
  Good: "bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700",
  Notable:
    "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/60",
  Exemplary:
    "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60",
};

async function fetchBatchSevaksList(
  batch: string,
  signal?: AbortSignal
): Promise<SevakOptionRow[]> {
  const batchQuery = batch ? `&batch=${encodeURIComponent(batch)}` : "";
  const firstRes = await fetch(
    `/api/sevaks?page=1&limit=100&includeInactive=1&view=directory${batchQuery}`,
    { signal }
  );
  if (!firstRes.ok) return [];
  const firstData = (await firstRes.json()) as {
    sevaks?: SevakOptionRow[];
    totalPages?: number;
  };
  const collected: SevakOptionRow[] = Array.isArray(firstData.sevaks)
    ? [...firstData.sevaks]
    : [];
  const totalPages = Number(firstData.totalPages || 1);
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) =>
        fetch(
          `/api/sevaks?page=${i + 2}&limit=100&includeInactive=1&view=directory${batchQuery}`,
          { signal }
        ).then((r) => (r.ok ? (r.json() as Promise<{ sevaks?: SevakOptionRow[] }>) : { sevaks: [] }))
      )
    );
    for (const page of rest) {
      if (Array.isArray(page.sevaks)) collected.push(...page.sevaks);
    }
  }
  return collected.sort((a, b) => (a.rollNumber || 0) - (b.rollNumber || 0));
}

function formatReadableDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getCityLabel(city?: string | { name?: string }): string {
  if (!city) return "";
  if (typeof city === "string") return city.trim();
  return String(city.name || "").trim();
}

function getTodayYmd(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function getSevakInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export default function GrothEvaluationPage() {
  const { selectedBatch } = useBatch();

  const [entries, setEntries] = useState<GrothEntry[]>([]);
  const [summary, setSummary] = useState<GrothSummary>({
    totalEntries: 0,
    evaluatedSevaksCount: 0,
    byCategory: { Prasang: 0, Gun: 0, Skill: 0, "Vishesh Seva": 0 },
  });
  const [sevakList, setSevakList] = useState<SevakOptionRow[]>([]);
  const [loadedKey, setLoadedKey] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  // Filters
  const [selectedSevakId, setSelectedSevakId] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"" | GrowthCategory>("");
  const [levelFilter, setLevelFilter] = useState<"" | GrowthLevel>("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Modal: Add / Edit Groth
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<GrothEntry | null>(null);
  const [formSevakId, setFormSevakId] = useState("");
  const [formCategory, setFormCategory] = useState<GrowthCategory>("Prasang");
  const [formLevel, setFormLevel] = useState<GrowthLevel>("Notable");
  const [formDate, setFormDate] = useState<string>(getTodayYmd);
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formTags, setFormTags] = useState("");
  const [savingForm, setSavingForm] = useState(false);

  // Delete & View Profile
  const [deleteTarget, setDeleteTarget] = useState<GrothEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [profileSevakId, setProfileSevakId] = useState<string | null>(null);

  // Sync optional ?sevakId=... from URL on initial mount
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      const qSevakId = params.get("sevakId");
      if (qSevakId) setSelectedSevakId(qSevakId);
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounce search text
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchInput), 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Fetch Sevaks in selected Batch for dropdown & profile banner
  useEffect(() => {
    const controller = new AbortController();
    fetchBatchSevaksList(selectedBatch, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setSevakList(list);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [selectedBatch]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedBatch) params.set("batch", selectedBatch);
    if (selectedSevakId) params.set("sevakId", selectedSevakId);
    if (categoryFilter) params.set("category", categoryFilter);
    if (levelFilter) params.set("level", levelFilter);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    return params.toString();
  }, [selectedBatch, selectedSevakId, categoryFilter, levelFilter, debouncedSearch]);

  const requestKey = `${queryString}::${refreshTick}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/groth?${queryString}`, { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as {
          entries?: GrothEntry[];
          summary?: GrothSummary;
          error?: string;
        };
        if (!res.ok) throw new Error(data?.error || "Failed to load Groth entries.");
        return data;
      })
      .then((data) => {
        setEntries(data.entries || []);
        if (data.summary) setSummary(data.summary);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        toast.error(err instanceof Error ? err.message : "Failed to load Groth records.");
        setLoadedKey(requestKey);
      });

    return () => controller.abort();
  }, [queryString, requestKey]);

  const sevakFilterOptions: FilterOption[] = useMemo(() => {
    const mapped = sevakList.map((sv) => {
      const fullName = [
        sv.personal?.firstName,
        sv.personal?.middleName,
        sv.personal?.lastName,
      ]
        .filter(Boolean)
        .join(" ");
      const city = getCityLabel(sv.addresses?.current?.cityVillage);
      const prefix = sv.rollNumber ? `#${sv.rollNumber} · ` : "";
      const inactiveNote = sv.isPermanentlyInactive ? " [Inactive]" : "";
      return {
        value: sv._id,
        label: `${prefix}${fullName || sv.ytkId || "Sevak"}${inactiveNote}`,
        extra: `${sv.ytkId || ""} ${city}`.trim(),
      };
    });
    return [{ value: "", label: "All Sevaks" }, ...mapped];
  }, [sevakList]);

  const formSevakOptions: FilterOption[] = useMemo(() => {
    return sevakList.map((sv) => {
      const fullName = [
        sv.personal?.firstName,
        sv.personal?.middleName,
        sv.personal?.lastName,
      ]
        .filter(Boolean)
        .join(" ");
      const city = getCityLabel(sv.addresses?.current?.cityVillage);
      const prefix = sv.rollNumber ? `#${sv.rollNumber} · ` : "";
      const inactiveNote = sv.isPermanentlyInactive ? " [Inactive]" : "";
      return {
        value: sv._id,
        label: `${prefix}${fullName || sv.ytkId || "Sevak"}${inactiveNote}`,
        extra: `${sv.ytkId || ""} ${city}`.trim(),
      };
    });
  }, [sevakList]);

  const selectedSevakInfo = useMemo(() => {
    if (!selectedSevakId) return null;
    return sevakList.find((s) => s._id === selectedSevakId) || null;
  }, [selectedSevakId, sevakList]);

  const openCreateModal = (presetCategory?: GrowthCategory) => {
    setEditingEntry(null);
    setFormSevakId(selectedSevakId || "");
    setFormCategory(presetCategory || (categoryFilter || "Prasang"));
    setFormLevel("Notable");
    setFormDate(getTodayYmd());
    setFormTitle("");
    setFormDescription("");
    setFormTags("");
    setFormOpen(true);
  };

  const openEditModal = (entry: GrothEntry) => {
    setEditingEntry(entry);
    setFormSevakId(entry.sevakId);
    setFormCategory(entry.category);
    setFormLevel(entry.level || "Notable");
    setFormDate(entry.eventDate || getTodayYmd());
    setFormTitle(entry.title);
    setFormDescription(entry.description);
    setFormTags((entry.tags || []).join(", "));
    setFormOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingForm) return;

    if (!editingEntry && !formSevakId) {
      toast.error("Please select a Sevak.");
      return;
    }
    if (formTitle.trim().length < 2) {
      toast.error("Please enter a concise title (at least 2 characters).");
      return;
    }
    if (formDescription.trim().length < 4) {
      toast.error("Please write the Prasang, Gun, Skill, or Vishesh Seva details.");
      return;
    }

    setSavingForm(true);
    try {
      const payload = {
        ...(editingEntry ? {} : { sevakId: formSevakId }),
        category: formCategory,
        level: formLevel,
        eventDate: formDate,
        title: formTitle.trim(),
        description: formDescription.trim(),
        tags: formTags,
      };
      const url = editingEntry ? `/api/groth/${editingEntry._id}` : "/api/groth";
      const method = editingEntry ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data?.error || "Failed to save Groth entry.");
        return;
      }

      toast.success(
        editingEntry
          ? "Groth evaluation updated."
          : `${formCategory} evaluation recorded.`
      );
      setFormOpen(false);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to save Groth entry.");
    } finally {
      setSavingForm(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/groth/${deleteTarget._id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data?.error || "Failed to delete Groth entry.");
        return;
      }
      toast.success("Groth entry deleted.");
      setDeleteTarget(null);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to delete Groth entry.");
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(
    selectedSevakId || categoryFilter || levelFilter || searchInput.trim()
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Command Header */}
      <section className="relative overflow-hidden rounded-3xl bg-white/95 dark:bg-[#111216] border border-slate-200/75 dark:border-zinc-800/85 p-5 sm:p-6 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl dark:bg-indigo-500/15"
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center flex-wrap gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-4.5 h-4.5" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
                Groth
              </h1>
              <span className="rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/60 px-3 py-0.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
              </span>
              <span className="rounded-full bg-slate-100 dark:bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-zinc-300 tabular-nums">
                {summary.evaluatedSevaksCount} Sevak(s) evaluated
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              Record and track each Sevak&apos;s holistic growth across Prasang (stories), Gun (virtues), Skill, and Vishesh Seva.
            </p>
          </div>

          <Button
            type="button"
            onClick={() => openCreateModal()}
            className="rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold h-10 px-5 shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Groth
          </Button>
        </div>
      </section>

      {/* Interactive Category Bento Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setCategoryFilter("")}
          className={`text-left rounded-3xl p-4 border transition-all cursor-pointer ${
            categoryFilter === ""
              ? "bg-white dark:bg-[#171922] border-blue-400 ring-2 ring-blue-500/15 shadow-xs"
              : "bg-white/95 dark:bg-[#111216] border-slate-200/75 dark:border-zinc-800/85 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              All Groth
            </span>
            <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mt-1 tabular-nums">
            {summary.totalEntries}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
            All recorded evaluations
          </p>
        </button>

        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = categoryFilter === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => setCategoryFilter(active ? "" : cat.key)}
              className={`text-left rounded-3xl p-4 border transition-all cursor-pointer ${
                active
                  ? "bg-white dark:bg-[#171922] border-blue-400 ring-2 ring-blue-500/15 shadow-xs"
                  : "bg-white/95 dark:bg-[#111216] border-slate-200/75 dark:border-zinc-800/85 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 truncate">
                  {cat.label}
                </span>
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${cat.iconBg}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mt-1 tabular-nums">
                {summary.byCategory[cat.key] || 0}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
                {cat.hint}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filters & Sevak Selector Bar */}
      <div className="bg-white/95 dark:bg-[#111216] rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 p-4 sm:p-5 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4">
            <FilterSelect
              placeholder="Select Sevak (View Individual Groth)..."
              options={sevakFilterOptions}
              value={selectedSevakId}
              onChange={(val) => setSelectedSevakId(val)}
            />
          </div>

          <div className="relative md:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search story, gun, skill, seva, tag, name..."
              className="pl-9 pr-8 h-9 text-xs"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="md:col-span-2">
            <AppSelect
              value={levelFilter}
              onValueChange={(v) => setLevelFilter(v as "" | GrowthLevel)}
              aria-label="Filter by Highlight Level"
              className="w-full h-9 rounded-xl px-3 text-xs"
              options={[
                { value: "", label: "All Levels" },
                { value: "Exemplary", label: "Exemplary" },
                { value: "Notable", label: "Notable" },
                { value: "Good", label: "Good" },
              ]}
            />
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-2">
            {hasFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedSevakId("");
                  setCategoryFilter("");
                  setLevelFilter("");
                  setSearchInput("");
                }}
                className="w-full rounded-xl h-9 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Selected Sevak Growth Spotlight */}
        {selectedSevakInfo && (
          <div className="rounded-2xl bg-slate-50/90 dark:bg-[#171920] border border-slate-200/70 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {selectedSevakInfo.personal?.latestPhotoUrl ||
              selectedSevakInfo.personal?.sevakPhotoUrl ? (
                <img
                  src={
                    selectedSevakInfo.personal?.latestPhotoUrl ||
                    selectedSevakInfo.personal?.sevakPhotoUrl
                  }
                  alt={selectedSevakInfo.personal?.firstName || "Sevak"}
                  className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold flex items-center justify-center shrink-0">
                  {selectedSevakInfo.personal?.firstName?.[0] || "S"}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                    {selectedSevakInfo.rollNumber ? `#${selectedSevakInfo.rollNumber} · ` : ""}
                    {[
                      selectedSevakInfo.personal?.firstName,
                      selectedSevakInfo.personal?.middleName,
                      selectedSevakInfo.personal?.lastName,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  </p>
                  {selectedSevakInfo.ytkId && (
                    <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {selectedSevakInfo.ytkId}
                    </span>
                  )}
                  {selectedSevakInfo.isPermanentlyInactive && (
                    <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                      Permanently Inactive
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Showing Sevak Groth timeline ({entries.length} matching evaluation
                  {entries.length === 1 ? "" : "s"})
                </p>
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setProfileSevakId(selectedSevakInfo._id)}
                className="rounded-full text-xs h-8"
              >
                <Eye className="w-3.5 h-3.5 mr-1" />
                View Profile
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => openCreateModal()}
                className="rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs h-8"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Record Groth
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Groth Feed / Timeline */}
      {loading ? (
        <TaskListSkeleton count={4} showCheckbox={false} />
      ) : entries.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#111216] rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 p-10 text-center space-y-3 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              No Groth evaluations found
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
              {hasFilters
                ? "Try clearing or adjusting your active Sevak / category / search filters."
                : "Select a Sevak and record their inspiring Prasang, Gun, Skill, or Vishesh Seva to build their growth profile."}
            </p>
          </div>
          <div className="pt-1 flex items-center justify-center gap-2">
            {hasFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedSevakId("");
                  setCategoryFilter("");
                  setLevelFilter("");
                  setSearchInput("");
                }}
                className="rounded-full text-xs"
              >
                Clear Filters
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => openCreateModal()}
              className="rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Add First Groth Entry
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {entries.map((entry) => {
            const catMeta = CATEGORY_MAP[entry.category] || CATEGORIES[0];
            const CatIcon = catMeta.icon;
            return (
              <article
                key={entry._id}
                className="bg-white/95 dark:bg-[#111216] rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 p-5 sm:p-6 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none hover:border-slate-300 dark:hover:border-zinc-700 transition-all space-y-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {entry.sevakPhotoUrl ? (
                      <img
                        src={entry.sevakPhotoUrl}
                        alt={entry.sevakName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-zinc-700 shrink-0 mt-0.5"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/50 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {getSevakInitials(entry.sevakName)}
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedSevakId(entry.sevakId)}
                          className="text-sm font-semibold text-slate-900 dark:text-zinc-100 hover:text-blue-600 cursor-pointer text-left truncate"
                          title="Filter timeline by this Sevak"
                        >
                          {entry.sevakRollNumber ? `#${entry.sevakRollNumber} · ` : ""}
                          {entry.sevakName}
                        </button>
                        {entry.sevakYtkId && (
                          <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                            {entry.sevakYtkId}
                          </span>
                        )}
                        {entry.sevakCity && (
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                            · {entry.sevakCity}
                          </span>
                        )}
                        {entry.sevakInactive && (
                          <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                            Inactive
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catMeta.pillClass}`}
                        >
                          <CatIcon className="w-3 h-3" />
                          {entry.category}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                            LEVEL_BADGE[entry.level] || LEVEL_BADGE.Notable
                          }`}
                        >
                          {entry.level || "Notable"}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                          <Calendar className="w-3 h-3" />
                          {formatReadableDate(entry.eventDate || entry.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      onClick={() => setProfileSevakId(entry.sevakId)}
                      title="View Sevak Profile"
                      className="p-2 rounded-full border border-slate-200/80 dark:border-zinc-800 text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(entry)}
                      title="Edit Groth Entry"
                      className="p-2 rounded-full border border-slate-200/80 dark:border-zinc-800 text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(entry)}
                      title="Delete Groth Entry"
                      className="p-2 rounded-full border border-slate-200/80 dark:border-zinc-800 text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50/85 dark:bg-[#171920] border border-slate-200/60 dark:border-zinc-800/80 p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    {entry.title}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                    {entry.description}
                  </p>
                  {entry.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                      <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                      {entry.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 px-2.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-zinc-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                    Recorded by{" "}
                    <span className="font-medium text-slate-700 dark:text-zinc-300">
                      {entry.recordedByName || "Portal User"}
                    </span>
                  </span>
                  {entry.talimBatch && <span>Batch {entry.talimBatch}</span>}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Groth Modal */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open && !savingForm) setFormOpen(false);
        }}
      >
        <DialogContent className="!max-w-[95vw] sm:!max-w-xl rounded-3xl p-6 bg-white dark:bg-[#111216] border border-slate-200 dark:border-zinc-800">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              {editingEntry ? "Edit Groth Evaluation" : "Record Sevak Groth"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-zinc-400">
              Document a Prasang (story), Gun (virtue), Skill, or Vishesh Seva for a Sevak.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEntry} className="space-y-4 mt-1">
            {!editingEntry && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Select Sevak *</Label>
                <FilterSelect
                  placeholder="Search & pick Sevak..."
                  options={formSevakOptions}
                  value={formSevakId}
                  onChange={(val) => setFormSevakId(val)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Category *</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const active = formCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setFormCategory(cat.key)}
                      className={`rounded-2xl border px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        active
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-slate-50 dark:bg-[#181a20] text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:bg-slate-100"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Highlight Level</Label>
                <AppSelect
                  value={formLevel}
                  onValueChange={(v) => setFormLevel(v as GrowthLevel)}
                  className="w-full h-9 rounded-xl px-3 text-xs"
                  options={[
                    { value: "Good", label: "Good" },
                    { value: "Notable", label: "Notable" },
                    { value: "Exemplary", label: "Exemplary" },
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Date</Label>
                <CalendarPicker
                  label="Select Event Date"
                  mode="single"
                  value={formDate ? `${formDate}T12:00:00` : ""}
                  onChangeSingle={(iso) => {
                    const parsed = new Date(iso);
                    if (!Number.isNaN(parsed.getTime())) {
                      setFormDate(format(parsed, "yyyy-MM-dd"));
                    }
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="groth-title" className="text-xs font-medium">
                Title / Headline *
              </Label>
              <Input
                id="groth-title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={`e.g., ${
                  formCategory === "Prasang"
                    ? "Helped elderly guests with luggage seamlessly"
                    : formCategory === "Gun"
                    ? "Always calm, humble, and punctual in morning seva"
                    : formCategory === "Skill"
                    ? "Audio mixing & stage coordination"
                    : "Lead coordination during Sant Sabha setup"
                }`}
                className="h-10 text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="groth-desc" className="text-xs font-medium">
                {formCategory === "Prasang"
                  ? "Prasang / Story Details *"
                  : formCategory === "Gun"
                  ? "Virtue (Gun) Observation *"
                  : formCategory === "Skill"
                  ? "Skill Proficiency & Notes *"
                  : "Vishesh Seva Contribution Details *"}
              </Label>
              <textarea
                id="groth-desc"
                rows={4}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Write clear observations, context, and how it demonstrates Sevak growth..."
                className="w-full rounded-xl border border-input bg-white/80 dark:bg-input/30 px-3 py-2.5 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="groth-tags" className="text-xs font-medium">
                Tags (Optional, comma-separated)
              </Label>
              <Input
                id="groth-tags"
                value={formTags}
                onChange={(e) => setFormTags(e.target.value)}
                placeholder="e.g., Humility, Leadership, Punctuality, Audio"
                className="h-9 text-xs"
              />
            </div>

            <DialogFooter className="pt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingForm}
                onClick={() => setFormOpen(false)}
                className="rounded-full text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingForm}
                className="rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs px-5"
              >
                {savingForm && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                {editingEntry ? "Save Changes" : "Save Groth"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              Delete Groth Entry
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 dark:text-zinc-400">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                &ldquo;{deleteTarget?.title}&rdquo;
              </span>
              ? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="rounded-full text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={deleting}
              onClick={confirmDelete}
              className="rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Yes, Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SevakProfileViewModal
        sevakId={profileSevakId}
        onClose={() => setProfileSevakId(null)}
      />
    </div>
  );
}
