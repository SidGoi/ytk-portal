"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";

interface MasterStringSelectProps {
  label?: string;
  category: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  extraOptions?: string[];
  required?: boolean;
  disabled?: boolean;
  allowCreate?: boolean;
  className?: string;
}

export function MasterStringSelect({
  label,
  category,
  value,
  onChange,
  placeholder,
  extraOptions = [],
  required,
  disabled = false,
  allowCreate = true,
  className = "",
}: MasterStringSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [masterNames, setMasterNames] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/masters/${category}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (!active || !Array.isArray(data)) return;
        setMasterNames(
          data
            .map((d: { name?: string }) => String(d?.name || "").trim())
            .filter(Boolean)
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [category]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const options = useMemo(() => {
    const merged = [...masterNames, ...extraOptions];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of merged) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(trimmed);
      }
    }
    return out;
  }, [masterNames, extraOptions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const starts = options.filter((o) => o.toLowerCase().startsWith(q));
    const contains = options.filter(
      (o) => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q)
    );
    return [...starts, ...contains];
  }, [options, query]);

  const selectItem = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  const handleSaveNew = async (nameToSave?: string) => {
    const targetName = (nameToSave ?? newName).trim();
    if (!targetName || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/masters/${category}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: targetName }),
      });
      const created = (await res.json()) as { _id?: string; name?: string; error?: string };
      if (res.ok && created?.name) {
        setMasterNames((prev) =>
          prev.some((p) => p.toLowerCase() === created.name!.toLowerCase())
            ? prev
            : [...prev, created.name!]
        );
        onChange(created.name);
        setNewName("");
        setIsModalOpen(false);
        setOpen(false);
        setQuery("");
        toast.success(`${label || category} "${created.name}" added to Master Data.`);
      } else {
        toast.error(created?.error || `Failed to add ${label || category}.`);
      }
    } catch {
      toast.error(`Failed to add ${label || category}.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative min-w-0 ${className}`}>
      {label && (
        <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setOpen((prev) => !prev);
            setHighlightIdx(0);
          }}
          className="h-9 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#111] px-2.5 pr-12 text-left text-xs text-slate-900 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50"
        >
          <span className={value ? "truncate" : "text-slate-400 dark:text-zinc-500 truncate"}>
            {value || placeholder || `Select ${label || category}...`}
          </span>
        </button>

        <div className="absolute inset-y-0 right-0 flex items-center pr-1.5 gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => onChange("")}
              className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => setOpen((p) => !p)}
            className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div className="absolute z-50 mt-1 w-full min-w-[200px] rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#161616] shadow-xl p-1.5 space-y-1">
          <div className="relative">
            <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setHighlightIdx((i) => Math.max(0, i - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const target = filtered[highlightIdx] || filtered[0];
                  if (target) {
                    selectItem(target);
                  } else if (allowCreate && query.trim()) {
                    void handleSaveNew(query.trim());
                  }
                } else if (e.key === "Escape") {
                  setOpen(false);
                  setQuery("");
                }
              }}
              placeholder={`Search ${label || category}...`}
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#111] pl-7 pr-2 py-1.5 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="max-h-44 overflow-y-auto space-y-0.5">
            {filtered.length === 0 ? (
              <div className="px-2 py-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                No match found.
              </div>
            ) : (
              filtered.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectItem(opt);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between ${
                    value === opt
                      ? "bg-blue-50 dark:bg-blue-950/50 font-semibold text-blue-700 dark:text-blue-300"
                      : idx === highlightIdx
                      ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800/60"
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {value === opt && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                </button>
              ))
            )}
          </div>

          {allowCreate && (
            <div className="border-t border-slate-100 dark:border-zinc-800 pt-1">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (query.trim()) {
                    void handleSaveNew(query.trim());
                  } else {
                    setOpen(false);
                    setNewName("");
                    setIsModalOpen(true);
                  }
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {query.trim()
                    ? `Add "${query.trim()}" to Master Data`
                    : `Add New ${label || category}`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141414] p-5 shadow-xl border border-slate-200 dark:border-zinc-800">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Add New {label || category}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              placeholder={`Enter ${label || category} name...`}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSaveNew();
                }
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#111] px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 mb-4 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveNew()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {saving ? "Saving..." : "Save & Select"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
