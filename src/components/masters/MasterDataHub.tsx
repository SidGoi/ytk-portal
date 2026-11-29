"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  MASTER_GROUPS,
  MASTER_REGISTRY,
  type MasterDefinition,
} from "@/lib/masterRegistry";
import { useBatch } from "@/context/BatchContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BulkImportDialog,
  type ParentOption,
} from "@/components/masters/BulkImportDialog";
import {
  Database,
  Plus,
  Search,
  Upload,
  Pencil,
  Trash2,
  Loader2,
  FolderTree,
  Users,
  Calendar,
  AlertTriangle,
  Star,
} from "lucide-react";

interface MasterUsage {
  sevakCount: number;
  childCount: number;
  otherCount: number;
  totalCount: number;
  details: string[];
}

interface MasterRow {
  _id: string;
  categoryKey: string;
  name: string;
  code?: string;
  parentId?: string | null;
  parent?: { _id: string; name: string; code?: string } | null;
  metadata?: Record<string, unknown>;
  isActive: boolean;
  sortOrder: number;
  usage?: MasterUsage;
}

type StatusFilter = "active" | "inactive" | "all";

export function MasterDataHub() {
  const router = useRouter();
  const { refreshBatches } = useBatch();

  // Category selection & left sidebar state
  const [selectedKey, setSelectedKey] = useState<string>(MASTER_REGISTRY[0].key);
  const [categorySearch, setCategorySearch] = useState("");
  const [summaryCounts, setSummaryCounts] = useState<
    Record<string, { active: number; total: number }>
  >({});

  // Right workspace data state
  const [items, setItems] = useState<MasterRow[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [inactiveCount, setInactiveCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [parentOptions, setParentOptions] = useState<ParentOption[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [parentFilter, setParentFilter] = useState<string>("ALL");

  // Quick-Add state
  const [quickName, setQuickName] = useState("");
  const [quickCode, setQuickCode] = useState("");
  const [quickParentId, setQuickParentId] = useState("");
  const [quickBatchStart, setQuickBatchStart] = useState("");
  const [quickBatchEnd, setQuickBatchEnd] = useState("");
  const [quickBatchCurrent, setQuickBatchCurrent] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [adding, setAdding] = useState(false);
  const quickInputRef = useRef<HTMLInputElement>(null);

  // Dialogs
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<MasterRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editParentId, setEditParentId] = useState("");
  const [editSortOrder, setEditSortOrder] = useState(0);
  const [editIsActive, setEditIsActive] = useState(true);
  const [editBatchCode, setEditBatchCode] = useState("");
  const [editBatchStart, setEditBatchStart] = useState("");
  const [editBatchEnd, setEditBatchEnd] = useState("");
  const [editBatchCurrent, setEditBatchCurrent] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MasterRow | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const activeCategory: MasterDefinition = useMemo(
    () =>
      MASTER_REGISTRY.find((c) => c.key === selectedKey) || MASTER_REGISTRY[0],
    [selectedKey]
  );

  const filteredRegistryByGroup = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    return MASTER_GROUPS.map((group) => ({
      group,
      items: MASTER_REGISTRY.filter(
        (def) =>
          def.group === group &&
          (!q ||
            def.label.toLowerCase().includes(q) ||
            def.key.toLowerCase().includes(q))
      ),
    })).filter((g) => g.items.length > 0);
  }, [categorySearch]);

  const loadSummaryCounts = useCallback(async () => {
    try {
      const res = await fetch("/api/masters?summary=1", { cache: "no-store" });
      const data = await res.json();
      if (data?.counts) setSummaryCounts(data.counts);
    } catch {
      // Keep existing counts
    }
  }, []);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        categoryKey: activeCategory.key,
        status: statusFilter,
      });
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (parentFilter && parentFilter !== "ALL") {
        params.set("parentId", parentFilter);
      }

      const res = await fetch(`/api/masters?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to load records");

      setItems(Array.isArray(data.items) ? data.items : []);
      setActiveCount(Number(data.activeCount ?? 0));
      setInactiveCount(Number(data.inactiveCount ?? 0));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load master items";
      toast.error(msg);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [activeCategory.key, statusFilter, searchQuery, parentFilter]);

  useEffect(() => {
    let active = true;
    fetch("/api/masters?summary=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (active && data?.counts) setSummaryCounts(data.counts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!activeCategory.parentCategory) {
      Promise.resolve().then(() => {
        if (active) setParentOptions([]);
      });
      return () => {
        active = false;
      };
    }
    fetch(`/api/masters/${activeCategory.parentCategory}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (active) setParentOptions(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setParentOptions([]);
      });
    return () => {
      active = false;
    };
  }, [activeCategory.parentCategory]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      categoryKey: activeCategory.key,
      status: statusFilter,
    });
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    if (parentFilter && parentFilter !== "ALL") {
      params.set("parentId", parentFilter);
    }

    fetch(`/api/masters?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load records");
        return data;
      })
      .then((data) => {
        if (!active) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        setActiveCount(Number(data.activeCount ?? 0));
        setInactiveCount(Number(data.inactiveCount ?? 0));
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "Failed to load master items";
        toast.error(msg);
        setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeCategory.key, statusFilter, searchQuery, parentFilter]);

  const syncAfterMutation = useCallback(
    async (categoryKey: string) => {
      await Promise.all([loadItems(), loadSummaryCounts()]);
      if (categoryKey === "TALIM_BATCH") {
        await refreshBatches();
      }
      router.refresh();
    },
    [loadItems, loadSummaryCounts, refreshBatches, router]
  );

  const handleSelectCategory = (key: string) => {
    setSelectedKey(key);
    setSearchQuery("");
    setParentFilter("ALL");
    setQuickName("");
    setQuickCode("");
    setQuickParentId("");
    setQuickBatchStart("");
    setQuickBatchEnd("");
    setQuickBatchCurrent(false);
    setQuickError("");
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError("");

    const trimmedName = quickName.trim();
    if (!trimmedName) {
      const msg = `Please enter a ${activeCategory.label} name.`;
      setQuickError(msg);
      toast.error(msg);
      quickInputRef.current?.focus();
      return;
    }
    if (activeCategory.parentRequired && !quickParentId) {
      const msg = `Please select a ${activeCategory.parentLabel || "Parent"} first.`;
      setQuickError(msg);
      toast.error(msg);
      return;
    }

    setAdding(true);
    try {
      const metadata: Record<string, unknown> = {};
      if (activeCategory.key === "TALIM_BATCH") {
        if (quickCode.trim()) metadata.batchCode = quickCode.trim().toUpperCase();
        if (quickBatchStart) metadata.startDate = quickBatchStart;
        if (quickBatchEnd) metadata.endDate = quickBatchEnd;
        metadata.isCurrent = quickBatchCurrent;
      }

      const res = await fetch("/api/masters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryKey: activeCategory.key,
          name: trimmedName,
          code: quickCode.trim().toUpperCase(),
          parentId: quickParentId || null,
          metadata,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuickError(data?.error || "Failed to add item.");
        toast.error(data?.error || "Failed to add item.");
        return;
      }

      toast.success(`Added "${data.name}" to ${activeCategory.label}.`);
      setQuickName("");
      setQuickCode("");
      setQuickBatchStart("");
      setQuickBatchEnd("");
      setQuickBatchCurrent(false);
      await syncAfterMutation(activeCategory.key);
    } catch {
      toast.error("Network error while adding master item.");
    } finally {
      setAdding(false);
    }
  };

  const handleToggleActive = async (row: MasterRow, nextChecked: boolean) => {
    setTogglingId(row._id);
    try {
      const res = await fetch(`/api/masters/${row._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextChecked }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update status");
      }
      toast.success(
        `"${row.name}" marked ${nextChecked ? "Active" : "Inactive"}.`
      );
      await syncAfterMutation(activeCategory.key);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setTogglingId(null);
    }
  };

  const openEditModal = (row: MasterRow) => {
    setEditTarget(row);
    setEditName(row.name);
    setEditCode(row.code || "");
    setEditParentId(row.parentId || "");
    setEditSortOrder(row.sortOrder ?? 0);
    setEditIsActive(row.isActive);
    const meta = row.metadata || {};
    setEditBatchCode(typeof meta.batchCode === "string" ? meta.batchCode : row.code || "");
    setEditBatchStart(typeof meta.startDate === "string" ? meta.startDate : "");
    setEditBatchEnd(typeof meta.endDate === "string" ? meta.endDate : "");
    setEditBatchCurrent(Boolean(meta.isCurrent));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editName.trim()) {
      toast.error("Name is required.");
      return;
    }
    if (activeCategory.parentRequired && !editParentId) {
      toast.error(`${activeCategory.parentLabel || "Parent"} is required.`);
      return;
    }

    setSavingEdit(true);
    try {
      const metadata: Record<string, unknown> = { ...(editTarget.metadata || {}) };
      if (activeCategory.key === "TALIM_BATCH") {
        metadata.batchCode = editBatchCode.trim().toUpperCase();
        metadata.startDate = editBatchStart;
        metadata.endDate = editBatchEnd;
        metadata.isCurrent = editBatchCurrent;
      }

      const res = await fetch(`/api/masters/${editTarget._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          code: editCode.trim().toUpperCase(),
          parentId: editParentId || null,
          sortOrder: Number(editSortOrder) || 0,
          isActive: editIsActive,
          metadata,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update item");
      }

      toast.success(`Updated "${data.name}".`);
      setEditTarget(null);
      await syncAfterMutation(activeCategory.key);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update item");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const res = await fetch(`/api/masters/${deleteTarget._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data?.error || "Unable to delete this record.");
        return;
      }

      toast.success(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await syncAfterMutation(activeCategory.key);
    } catch {
      setDeleteError("Network error while deleting record.");
    } finally {
      setDeleting(false);
    }
  };

  const totalActiveAll = Object.values(summaryCounts).reduce(
    (acc, c) => acc + (c?.active || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-600" />
            Master Data Hub
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Centralized configuration for all dropdowns, hierarchical locations, and Satra batches ({totalActiveAll} active records).
          </p>
        </div>
      </div>

      {/* Two-Pane Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PANEL: Category Navigation */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                placeholder="Filter categories..."
                className="pl-8 h-8 text-xs rounded-xl border-slate-200"
              />
            </div>
          </div>

          <div className="max-h-[70vh] overflow-y-auto p-2.5 space-y-4">
            {filteredRegistryByGroup.map(({ group, items: groupItems }) => (
              <div key={group} className="space-y-1">
                <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {groupItems.map((cat) => {
                    const isSelected = cat.key === activeCategory.key;
                    const counts = summaryCounts[cat.key];
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => handleSelectCategory(cat.key)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition cursor-pointer ${
                          isSelected
                            ? "bg-blue-50 text-blue-700 font-semibold"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium"
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5">
                          {cat.parentCategory && (
                            <FolderTree className="w-3 h-3 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate">{cat.label}</span>
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-md tabular-nums ${
                            isSelected
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {counts?.active ?? 0}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* RIGHT PANEL: Category Workspace */}
        <section className="lg:col-span-8 xl:col-span-9 space-y-4">
          {/* Header Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold text-slate-900">
                  {activeCategory.label}
                </h2>
                <Badge
                  variant="secondary"
                  className="bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                >
                  {activeCount} Active
                </Badge>
                {inactiveCount > 0 && (
                  <Badge variant="outline" className="text-slate-500">
                    {inactiveCount} Inactive
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Group: <span className="font-medium text-slate-700">{activeCategory.group}</span>
                {activeCategory.parentCategory && (
                  <>
                    {" · "}Parent:{" "}
                    <span className="font-medium text-slate-700">
                      {activeCategory.parentLabel}
                      {activeCategory.parentRequired ? " (Required)" : " (Optional)"}
                    </span>
                  </>
                )}
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkOpen(true)}
              className="rounded-xl text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
              Bulk Import CSV
            </Button>
          </div>

          {/* Quick-Add Bar */}
          <form
            onSubmit={handleQuickAdd}
            className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3"
          >
            <div className="flex flex-wrap items-end gap-3">
              {activeCategory.parentCategory && (
                <div className="w-full sm:w-56 space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-600">
                    {activeCategory.parentLabel}{" "}
                    {activeCategory.parentRequired && (
                      <span className="text-rose-500">*</span>
                    )}
                  </Label>
                  <Select
                    value={quickParentId || "__NONE__"}
                    onValueChange={(v) => {
                      setQuickParentId(v === "__NONE__" || !v ? "" : v);
                      setQuickError("");
                    }}
                  >
                    <SelectTrigger className="w-full h-9 rounded-xl border-slate-300 text-xs">
                      <SelectValue
                        placeholder={`Select ${activeCategory.parentLabel}`}
                      >
                        {quickParentId
                          ? parentOptions.find((p) => p._id === quickParentId)?.name ||
                            "Selected"
                          : `Select ${activeCategory.parentLabel}`}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="z-50 rounded-xl bg-white border-slate-200 shadow-xl max-h-60">
                      <SelectItem value="__NONE__" className="text-xs text-slate-400">
                        Select {activeCategory.parentLabel}
                      </SelectItem>
                      {parentOptions.map((p) => (
                        <SelectItem key={p._id} value={p._id} className="text-xs">
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="flex-1 min-w-0 w-full sm:min-w-[200px] space-y-1">
                <Label className="text-[11px] font-semibold text-slate-600">
                  New {activeCategory.label} Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  ref={quickInputRef}
                  value={quickName}
                  onChange={(e) => {
                    setQuickName(e.target.value);
                    if (quickError) setQuickError("");
                  }}
                  placeholder={
                    activeCategory.key === "TALIM_BATCH"
                      ? "e.g. 2027F or 2027-First"
                      : `Add new ${activeCategory.label}...`
                  }
                  aria-invalid={Boolean(quickError)}
                  className={`h-9 rounded-xl text-xs ${
                    quickError
                      ? "border-rose-500 ring-2 ring-rose-500/20"
                      : "border-slate-300"
                  }`}
                />
              </div>

              {(activeCategory.supportsCode || activeCategory.key === "TALIM_BATCH") && (
                <div className="w-full sm:w-36 space-y-1">
                  <Label className="text-[11px] font-semibold text-slate-600">
                    {activeCategory.key === "TALIM_BATCH" ? "Batch Code" : "Code (Optional)"}
                  </Label>
                  <Input
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                    placeholder={
                      activeCategory.key === "TALIM_BATCH" ? "e.g. 2027F" : "e.g. IN, GJ"
                    }
                    className="h-9 rounded-xl border-slate-300 text-xs uppercase font-mono"
                  />
                </div>
              )}

              <Button
                type="submit"
                disabled={adding}
                className="h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 cursor-pointer"
              >
                {adding ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Adding...
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 mr-1.5" />
                    Add {activeCategory.label}
                  </>
                )}
              </Button>
            </div>

            {/* Extra Talim Batch Fields */}
            {activeCategory.key === "TALIM_BATCH" && (
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <Label className="text-[11px] text-slate-500">Start Date:</Label>
                  <Input
                    type="date"
                    value={quickBatchStart}
                    onChange={(e) => setQuickBatchStart(e.target.value)}
                    className="h-8 w-36 rounded-lg border-slate-300 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-[11px] text-slate-500">End Date:</Label>
                  <Input
                    type="date"
                    value={quickBatchEnd}
                    onChange={(e) => setQuickBatchEnd(e.target.value)}
                    className="h-8 w-36 rounded-lg border-slate-300 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <Checkbox
                    checked={quickBatchCurrent}
                    onCheckedChange={(v) => setQuickBatchCurrent(Boolean(v))}
                  />
                  Mark as Current Batch
                </label>
              </div>
            )}

            {quickError && (
              <p className="text-xs font-medium text-rose-600">{quickError}</p>
            )}
          </form>

          {/* Filter & List Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-0 w-full sm:min-w-[200px] sm:max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${activeCategory.label}...`}
                  className="pl-8 h-9 text-xs rounded-xl border-slate-200"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {activeCategory.parentCategory && (
                  <Select
                    value={parentFilter}
                    onValueChange={(v) => setParentFilter(v || "ALL")}
                  >
                    <SelectTrigger className="h-9 min-w-[130px] sm:min-w-[160px] rounded-xl border-slate-200 text-xs">
                      <SelectValue placeholder={`All ${activeCategory.parentLabel}s`}>
                        {parentFilter === "ALL"
                          ? `All ${activeCategory.parentLabel}s`
                          : parentOptions.find((p) => p._id === parentFilter)?.name ||
                            "Filtered"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="z-50 rounded-xl bg-white border-slate-200 shadow-xl max-h-60">
                      <SelectItem value="ALL" className="text-xs">
                        All {activeCategory.parentLabel}s
                      </SelectItem>
                      {parentOptions.map((p) => (
                        <SelectItem key={p._id} value={p._id} className="text-xs">
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <Select
                  value={statusFilter}
                  onValueChange={(v) =>
                    setStatusFilter((v as StatusFilter) || "all")
                  }
                >
                  <SelectTrigger className="h-9 w-32 rounded-xl border-slate-200 text-xs">
                    <SelectValue>
                      {statusFilter === "active"
                        ? "Active Only"
                        : statusFilter === "inactive"
                        ? "Inactive Only"
                        : "All Statuses"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="z-50 rounded-xl bg-white border-slate-200 shadow-xl">
                    <SelectItem value="all" className="text-xs">
                      All Statuses
                    </SelectItem>
                    <SelectItem value="active" className="text-xs">
                      Active Only
                    </SelectItem>
                    <SelectItem value="inactive" className="text-xs">
                      Inactive Only
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Item List */}
            {loading ? (
              <div className="p-4 space-y-2.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-700">
                  No {activeCategory.label} records found
                </p>
                <p className="text-xs text-slate-400">
                  Use the Quick-Add bar above or Bulk Import CSV to add items.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {items.map((row) => {
                  const meta = row.metadata || {};
                  const isCurrentBatch =
                    activeCategory.key === "TALIM_BATCH" && Boolean(meta.isCurrent);
                  const startStr =
                    typeof meta.startDate === "string" ? meta.startDate : "";
                  const endStr =
                    typeof meta.endDate === "string" ? meta.endDate : "";
                  const totalUsage = row.usage?.totalCount ?? 0;

                  return (
                    <div
                      key={row._id}
                      className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition ${
                        row.isActive ? "bg-white hover:bg-slate-50/70" : "bg-slate-50/60"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              row.isActive ? "text-slate-900" : "text-slate-400 line-through"
                            }`}
                          >
                            {row.name}
                          </span>

                          {row.code && (
                            <Badge
                              variant="outline"
                              className="font-mono text-[10px] text-slate-600"
                            >
                              {row.code}
                            </Badge>
                          )}

                          {row.parent && (
                            <Badge
                              variant="secondary"
                              className="text-[10px] bg-slate-100 text-slate-600"
                            >
                              {activeCategory.parentLabel}: {row.parent.name}
                            </Badge>
                          )}

                          {isCurrentBatch && (
                            <Badge className="bg-blue-50 text-blue-700 border border-blue-200/70 text-[10px]">
                              <Star className="w-2.5 h-2.5 mr-0.5 fill-blue-600" />
                              Current Batch
                            </Badge>
                          )}

                          {!row.isActive && (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-amber-700 border-amber-200 bg-amber-50"
                            >
                              Inactive
                            </Badge>
                          )}
                        </div>

                        {(startStr || endStr) && (
                          <p className="text-[11px] text-slate-400 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {startStr || "—"} to {endStr || "—"}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <Badge
                          variant="secondary"
                          title={
                            row.usage?.details?.length
                              ? row.usage.details.join(", ")
                              : "No linked records"
                          }
                          className={`text-[11px] ${
                            totalUsage > 0
                              ? "bg-blue-50 text-blue-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <Users className="w-3 h-3 mr-1" />
                          {row.usage?.sevakCount ?? 0} Sevak
                          {(row.usage?.sevakCount ?? 0) === 1 ? "" : "s"}
                          {(row.usage?.childCount ?? 0) > 0 &&
                            ` · ${row.usage?.childCount} child`}
                        </Badge>

                        <div className="flex items-center gap-1.5">
                          <Switch
                            size="sm"
                            checked={row.isActive}
                            disabled={togglingId === row._id}
                            onCheckedChange={(checked) =>
                              handleToggleActive(row, checked)
                            }
                            aria-label={`Toggle ${row.name} active status`}
                          />
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => openEditModal(row)}
                          className="text-slate-500 hover:text-blue-600 cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setDeleteError("");
                            setDeleteTarget(row);
                          }}
                          className="text-slate-500 hover:text-rose-600 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bulk Import Dialog */}
      <BulkImportDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        category={activeCategory}
        parentOptions={parentOptions}
        onImported={() => syncAfterMutation(activeCategory.key)}
      />

      {/* Edit Master Item Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-white border-slate-200 shadow-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Edit {activeCategory.label}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Update name, hierarchy, sort order, or active status.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4 py-1">
            {activeCategory.parentCategory && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">
                  {activeCategory.parentLabel}{" "}
                  {activeCategory.parentRequired && (
                    <span className="text-rose-500">*</span>
                  )}
                </Label>
                <Select
                  value={editParentId || "__NONE__"}
                  onValueChange={(v) =>
                    setEditParentId(v === "__NONE__" || !v ? "" : v)
                  }
                >
                  <SelectTrigger className="w-full h-9 rounded-xl border-slate-300 text-xs">
                    <SelectValue placeholder={`Select ${activeCategory.parentLabel}`}>
                      {editParentId
                        ? parentOptions.find((p) => p._id === editParentId)?.name ||
                          "Selected"
                        : `No ${activeCategory.parentLabel}`}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="z-[70] rounded-xl bg-white border-slate-200 shadow-xl max-h-60">
                    {!activeCategory.parentRequired && (
                      <SelectItem value="__NONE__" className="text-xs">
                        None
                      </SelectItem>
                    )}
                    {parentOptions.map((p) => (
                      <SelectItem key={p._id} value={p._id} className="text-xs">
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">
                Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-9 rounded-xl border-slate-300 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">
                  Code (Optional)
                </Label>
                <Input
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                  className="h-9 rounded-xl border-slate-300 text-xs uppercase font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-700">
                  Sort Order
                </Label>
                <Input
                  type="number"
                  value={editSortOrder}
                  onChange={(e) => setEditSortOrder(Number(e.target.value))}
                  className="h-9 rounded-xl border-slate-300 text-xs"
                />
              </div>
            </div>

            {activeCategory.key === "TALIM_BATCH" && (
              <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium text-slate-600">
                    Batch Code (e.g. 2027F)
                  </Label>
                  <Input
                    value={editBatchCode}
                    onChange={(e) => setEditBatchCode(e.target.value.toUpperCase())}
                    className="h-8 rounded-lg border-slate-300 text-xs uppercase font-mono"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium text-slate-600">
                      Start Date
                    </Label>
                    <Input
                      type="date"
                      value={editBatchStart}
                      onChange={(e) => setEditBatchStart(e.target.value)}
                      className="h-8 rounded-lg border-slate-300 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium text-slate-600">
                      End Date
                    </Label>
                    <Input
                      type="date"
                      value={editBatchEnd}
                      onChange={(e) => setEditBatchEnd(e.target.value)}
                      className="h-8 rounded-lg border-slate-300 text-xs"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <Checkbox
                    checked={editBatchCurrent}
                    onCheckedChange={(v) => setEditBatchCurrent(Boolean(v))}
                  />
                  Mark as Current Batch
                </label>
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-800">Active Status</p>
                <p className="text-[11px] text-slate-500">
                  Inactive items are hidden from registration &amp; portal dropdowns.
                </p>
              </div>
              <Switch checked={editIsActive} onCheckedChange={setEditIsActive} />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
                className="rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingEdit}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
              >
                {savingEdit ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Safe Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-white border-slate-200 shadow-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Delete {activeCategory.label}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Are you sure you want to permanently delete{" "}
              <span className="font-semibold text-slate-800">
                {deleteTarget?.name}
              </span>
              ?
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2.5 text-xs text-rose-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{deleteError}</span>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError("");
              }}
              className="rounded-xl text-xs cursor-pointer"
            >
              Cancel
            </Button>
            {deleteError && deleteTarget?.isActive ? (
              <Button
                type="button"
                onClick={async () => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  setDeleteError("");
                  if (target) await handleToggleActive(target, false);
                }}
                className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs cursor-pointer"
              >
                Set Inactive Instead
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-xl text-xs cursor-pointer"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Delete Permanently"
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
