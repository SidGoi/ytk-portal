"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { Plus, X, ChevronDown, Check } from "lucide-react";

interface SmartDropdownProps {
  label: string;
  category: string; // e.g., "CASTE", "DEGREE", "CHHATRALAYA"
  parentId?: string | null;
  options: { _id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
  onOptionAdded: (newOption: { _id: string; name: string }) => void;
  required?: boolean;
  error?: string;
  dataField?: string;
  allowCreate?: boolean;
}

export function SmartDropdown({
  label,
  category,
  parentId = null,
  options,
  value,
  onChange,
  onOptionAdded,
  required,
  error,
  dataField,
  allowCreate = true,
}: SmartDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt._id === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const starts = options.filter((o) => o.name.toLowerCase().startsWith(q));
    const contains = options.filter(
      (o) => !o.name.toLowerCase().startsWith(q) && o.name.toLowerCase().includes(q)
    );
    return [...starts, ...contains];
  }, [options, query]);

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

  const handleSaveNew = async () => {
    if (!newName.trim() || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/masters/${category}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), parentId }),
      });
      const created = await res.json();

      if (res.ok && created?._id) {
        onOptionAdded(created);
        onChange(created._id);
        setNewName("");
        setIsModalOpen(false);
        setOpen(false);
        setQuery("");
        toast.success(`${label} "${created.name}" added.`);
      } else {
        toast.error(created?.error || `Failed to add ${label}.`);
      }
    } catch {
      toast.error(`Failed to add ${label}.`);
    } finally {
      setSaving(false);
    }
  };

  const selectItem = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  const openAddModal = (prefill = "") => {
    setOpen(false);
    setNewName(prefill);
    setIsModalOpen(true);
  };

  const displayValue = open ? query : selectedOption?.name || "";

  return (
    <div ref={containerRef} data-field={dataField} className="space-y-1.5 relative min-w-0">
      <label className="block text-xs font-medium text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>

      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-invalid={Boolean(error)}
          value={displayValue}
          placeholder={`Type or select ${label}...`}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setHighlightIdx(0);
          }}
          onChange={(e) => {
            if (!open) setOpen(true);
            setQuery(e.target.value);
            setHighlightIdx(0);
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
              e.preventDefault();
              setOpen(true);
              setQuery("");
              return;
            }
            if (!open) return;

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
                selectItem(target._id);
              } else if (allowCreate && query.trim()) {
                openAddModal(query.trim());
              }
            } else if (e.key === "Escape") {
              e.preventDefault();
              setOpen(false);
              setQuery("");
            } else if (e.key === "Tab") {
              if (query.trim()) {
                const exact = filtered.find(
                  (o) => o.name.toLowerCase() === query.trim().toLowerCase()
                );
                if (exact) selectItem(exact._id);
              }
              setOpen(false);
              setQuery("");
            }
          }}
          className={`w-full h-10 rounded-lg border bg-white dark:bg-[#111] pl-3 pr-14 text-sm text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 transition ${
            error
              ? "border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/20"
              : "border-slate-300 dark:border-zinc-700 focus:border-blue-600 focus:ring-blue-600/20"
          }`}
        />

        <div className="absolute inset-y-0 right-0 flex items-center pr-2 gap-1">
          {value && (
            <button
              type="button"
              tabIndex={-1}
              title={`Clear ${label}`}
              onClick={() => {
                onChange("");
                setQuery("");
              }}
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              setOpen((prev) => !prev);
              setQuery("");
            }}
            className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[210px] rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#161616] shadow-xl p-1.5">
          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-slate-500">
                No match found.
              </div>
            ) : (
              filtered.map((opt, idx) => (
                <button
                  key={opt._id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectItem(opt._id);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between transition ${
                    value === opt._id
                      ? "bg-blue-50 font-semibold text-blue-700"
                      : idx === highlightIdx
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-700 hover:bg-blue-50/60"
                  }`}
                >
                  <span className="truncate">{opt.name}</span>
                  {value === opt._id && (
                    <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  )}
                </button>
              ))
            )}
          </div>

          {allowCreate && (
            <div className="border-t border-slate-100 mt-1 pt-1">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  openAddModal(query.trim());
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {query.trim()
                    ? `Add "${query.trim()}" to ${label}`
                    : `Add New ${label}`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {error && <p className="text-[11px] font-medium text-rose-600">{error}</p>}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141414] p-6 shadow-xl border border-slate-200 dark:border-zinc-800">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                Add New {label}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              placeholder={`Enter ${label} name...`}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSaveNew();
                }
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm mb-4 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveNew}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {saving ? "Saving..." : "Save & Select"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
