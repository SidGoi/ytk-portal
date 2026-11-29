<<<<<<< HEAD
import { MasterDataHub } from "@/components/masters/MasterDataHub";

export default function MastersPage() {
  return <MasterDataHub />;
=======
"use client";

import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { MASTER_REGISTRY, type MasterDefinition } from "@/lib/masterRegistry";
import { Database, Plus, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface MasterItemRow {
  _id: string;
  name: string;
  category: string;
  metadata?: Record<string, string>;
}

export default function MasterDataHubPage() {
  const [selectedDef, setSelectedDef] = useState<MasterDefinition>(
    MASTER_REGISTRY[0]
  );
  const [items, setItems] = useState<MasterItemRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [extraValues, setExtraValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const groups = useMemo(
    () => Array.from(new Set(MASTER_REGISTRY.map((m) => m.group))),
    []
  );

  useEffect(() => {
    let active = true;
    fetch(`/api/masters/${selectedDef.key}`)
      .then((r) => r.json())
      .then((data) => {
        if (active) setItems(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDef.key]);

  const handleSelectCategory = (def: MasterDefinition) => {
    setSelectedDef(def);
    setLoading(true);
    setSearch("");
    setNewName("");
    setExtraValues({});
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || saving) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/masters/${selectedDef.key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          metadata: extraValues,
        }),
      });
      const created = await res.json();
      if (!res.ok || !created?._id) {
        toast.error(created?.error || "Failed to add master item.");
        return;
      }

      setItems((prev) => {
        const exists = prev.some((i) => i._id === created._id);
        const next = exists
          ? prev.map((i) => (i._id === created._id ? created : i))
          : [...prev, created];
        return next.sort((a, b) => a.name.localeCompare(b.name));
      });
      setNewName("");
      setExtraValues({});
      toast.success(`Added "${created.name}" to ${selectedDef.label}.`);
    } catch {
      toast.error("Failed to save master item.");
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => i.name.toLowerCase().includes(q));
  }, [items, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-600" />
            Master Data Hub
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage dropdown options across Personal, Kshetra, Education, Satsang, and Portal modules.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {groups.map((grp) => (
            <div key={grp} className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2">
                {grp}
              </p>
              <div className="space-y-1">
                {MASTER_REGISTRY.filter((m) => m.group === grp).map((def) => {
                  const active = def.key === selectedDef.key;
                  return (
                    <button
                      key={def.key}
                      type="button"
                      onClick={() => handleSelectCategory(def)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                        active
                          ? "bg-blue-50 text-blue-700 font-semibold"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {def.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Active Category Items */}
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {selectedDef.label}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {selectedDef.group} • {items.length} active item{items.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search ${selectedDef.label}...`}
                  className="pl-8 h-9 text-xs"
                />
              </div>
            </div>

            <form onSubmit={handleAddItem} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={`Add new ${selectedDef.label}...`}
                  className="h-9 bg-white text-xs"
                />
                {selectedDef.extraFields?.map((ef) => (
                  <Input
                    key={ef.key}
                    value={extraValues[ef.key] || ""}
                    onChange={(e) =>
                      setExtraValues((prev) => ({
                        ...prev,
                        [ef.key]: e.target.value,
                      }))
                    }
                    placeholder={ef.placeholder || ef.label}
                    className="h-9 bg-white text-xs"
                  />
                ))}
              </div>
              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={!newName.trim() || saving}
                  className="h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  {saving ? "Adding..." : `Add ${selectedDef.label}`}
                </Button>
              </div>
            </form>

            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                Loading items...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No {selectedDef.label.toLowerCase()} items found. Add one above.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredItems.map((item) => (
                  <div
                    key={item._id}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs bg-white flex flex-col gap-0.5"
                  >
                    <span className="font-semibold text-slate-800">{item.name}</span>
                    {item.metadata &&
                      Object.values(item.metadata).some(Boolean) && (
                        <span className="text-[11px] text-slate-500 truncate">
                          {Object.entries(item.metadata)
                            .filter(([, v]) => Boolean(v))
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(" • ")}
                        </span>
                      )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
>>>>>>> abae1a511e0daf7aacbfc5d4a9b1fc04218cbe43
}
