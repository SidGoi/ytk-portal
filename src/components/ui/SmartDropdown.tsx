"use client";
import { useState, useEffect, useMemo, useRef, useId } from "react";
import { toast } from "sonner";
import { validateMasterValueName } from "@/lib/masterValidation";
import { Plus, X, ChevronDown, Check, AlertTriangle } from "lucide-react";
import { FloatingMenuPortal } from "@/components/ui/FloatingMenuPortal";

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
  publicToken?: string;
  externalAddTrigger?: { nonce: number; text: string } | null;
  onUseTemporary?: (rawText: string) => void;
  placeholderText?: string;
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
  publicToken,
  externalAddTrigger = null,
  onUseTemporary,
  placeholderText,
}: SmartDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [modalError, setModalError] = useState("");
  const [confirmValue, setConfirmValue] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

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

  const closeDropdown = () => {
    setOpen(false);
    setQuery("");
  };

  const closeModal = () => {
    if (saving) return;
    setIsModalOpen(false);
    setConfirmValue(null);
    setModalError("");
    setNewName("");
  };

  const selectItem = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  const proceedToConfirm = (rawCandidate: string) => {
    const check = validateMasterValueName(rawCandidate, category);
    if (!check.valid) {
      setModalError(check.error || "Invalid Master Data value.");
      setConfirmValue(null);
      return;
    }

    const dup = options.find(
      (o) => o.name.trim().toLowerCase() === check.cleaned.toLowerCase()
    );
    if (dup) {
      selectItem(dup._id);
      setIsModalOpen(false);
      setConfirmValue(null);
      setNewName("");
      toast.info(`${label} "${dup.name}" already exists and was selected.`);
      return;
    }

    setNewName(check.cleaned);
    setModalError("");
    setConfirmValue(check.cleaned);
  };

  const handleConfirmSave = async () => {
    if (!confirmValue || saving) return;
    setSaving(true);
    try {
      const endpoint = publicToken
        ? "/api/public/masters"
        : `/api/masters/${category}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          publicToken
            ? { token: publicToken, category, name: confirmValue, parentId }
            : { name: confirmValue, parentId }
        ),
      });
      const created = await res.json();

      if (res.ok && created?._id) {
        onOptionAdded(created);
        onChange(created._id);
        setNewName("");
        setConfirmValue(null);
        setModalError("");
        setIsModalOpen(false);
        setOpen(false);
        setQuery("");
        toast.success(`${label} "${created.name}" stored in ${category}.`);
      } else {
        setModalError(created?.error || `Failed to add ${label}.`);
        setConfirmValue(null);
      }
    } catch {
      toast.error(`Failed to add ${label}.`);
    } finally {
      setSaving(false);
    }
  };

  const openAddModal = (prefill = "") => {
    setOpen(false);
    const trimmed = prefill.trim();
    if (trimmed) {
      const check = validateMasterValueName(trimmed, category);
      if (check.valid) {
        const dup = options.find(
          (o) => o.name.trim().toLowerCase() === check.cleaned.toLowerCase()
        );
        if (dup) {
          selectItem(dup._id);
          toast.info(`${label} "${dup.name}" already exists and was selected.`);
          return;
        }
        setNewName(check.cleaned);
        setModalError("");
        setConfirmValue(check.cleaned);
        setIsModalOpen(true);
        return;
      }
      setNewName(trimmed);
      setModalError(check.error || "Invalid Master Data value.");
      setConfirmValue(null);
      setIsModalOpen(true);
      return;
    }

    setNewName("");
    setModalError("");
    setConfirmValue(null);
    setIsModalOpen(true);
  };

  const displayValue = open ? query : selectedOption?.name || "";

  useEffect(() => {
    if (!externalAddTrigger || !externalAddTrigger.nonce) return;
    const prefill = externalAddTrigger.text;
    void Promise.resolve().then(() => openAddModal(prefill));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalAddTrigger?.nonce]);

  return (
    <div ref={containerRef} data-field={dataField} className="space-y-1.5 relative min-w-0">
      <label className="block text-xs font-medium text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>

      <div ref={triggerWrapRef} className="relative">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-invalid={Boolean(error)}
          value={displayValue}
          placeholder={placeholderText || `Type or select ${label}...`}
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
              } else if (onUseTemporary && query.trim()) {
                onUseTemporary(query.trim());
                setOpen(false);
                setQuery("");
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

      <FloatingMenuPortal
        open={open}
        anchorRef={triggerWrapRef}
        onClose={closeDropdown}
        minWidth={210}
        className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141414] shadow-xl p-1.5"
      >
        <div id={listboxId} role="listbox">
          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-slate-500 dark:text-zinc-400">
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
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between transition-colors ${
                    value === opt._id
                      ? "bg-blue-50 dark:bg-blue-950/60 font-semibold text-blue-700 dark:text-blue-300"
                      : idx === highlightIdx
                      ? "bg-blue-50/60 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100"
                      : "text-slate-700 dark:text-zinc-200 hover:bg-blue-50/60 dark:hover:bg-zinc-800/70"
                  }`}
                >
                  <span className="truncate">{opt.name}</span>
                  {value === opt._id && (
                    <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  )}
                </button>
              ))
            )}
          </div>

          {(onUseTemporary || allowCreate) && (
            <div className="border-t border-slate-100 dark:border-zinc-800 mt-1 pt-1 space-y-1">
              {onUseTemporary && query.trim() && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onUseTemporary(query.trim());
                    setOpen(false);
                    setQuery("");
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Use &quot;{query.trim()}&quot; Temporarily (Do not save to Master)
                  </span>
                </button>
              )}
              {allowCreate && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    openAddModal(query.trim());
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {query.trim()
                      ? `Add "${query.trim()}" to Master Data`
                      : `Add New ${label}`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </FloatingMenuPortal>

      {error && <p className="text-[11px] font-medium text-rose-600">{error}</p>}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141414] p-6 shadow-xl border border-slate-200 dark:border-zinc-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                {confirmValue ? `Confirm Add ${label}` : `Add New ${label}`}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {confirmValue ? (
              <>
                <p className="text-xs text-slate-600 dark:text-zinc-300">
                  Are you sure you want to store this new Master Data entry?
                </p>
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#1a1a1a] p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500 dark:text-zinc-400">New Value</span>
                    <span className="font-semibold text-slate-900 dark:text-zinc-100 break-all">
                      {confirmValue}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 dark:border-zinc-800 pt-2">
                    <span className="text-slate-500 dark:text-zinc-400">
                      Master Key (Storage)
                    </span>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                      {category}
                    </span>
                  </div>
                </div>
                {modalError && (
                  <p className="text-[11px] font-medium text-rose-600 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {modalError}
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={closeModal}
                    className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleConfirmSave()}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? "Saving..." : "Yes"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-zinc-300">
                    {label} Value <span className="text-slate-400">(Key: {category})</span>
                  </label>
                  <input
                    type="text"
                    autoFocus
                    placeholder={`Enter ${label} name (no special characters)...`}
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      if (modalError) setModalError("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        proceedToConfirm(newName);
                      }
                    }}
                    className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                      modalError
                        ? "border-rose-500 focus:border-rose-600"
                        : "border-slate-300 focus:border-blue-600"
                    }`}
                  />
                  {modalError && (
                    <p className="text-[11px] font-medium text-rose-600 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {modalError}
                    </p>
                  )}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => proceedToConfirm(newName)}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Continue
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
