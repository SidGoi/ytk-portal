"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { ChevronDown, Check, Search, X } from "lucide-react";
import { FloatingMenuPortal } from "@/components/ui/FloatingMenuPortal";

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
  extra?: string;
}

interface FilterSelectProps {
  label?: string;
  placeholder: string;
  options: FilterOption[];
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  className?: string;
}

export function FilterSelect({
  label,
  placeholder,
  options,
  value,
  onChange,
  disabled = false,
  className = "",
}: FilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const starts = options.filter((o) => o.label.toLowerCase().startsWith(q));
    const contains = options.filter(
      (o) =>
        !o.label.toLowerCase().startsWith(q) &&
        (o.label.toLowerCase().includes(q) || (o.extra && o.extra.toLowerCase().includes(q)))
    );
    return [...starts, ...contains];
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(timer);
  }, [open]);

  const closeMenu = () => {
    setOpen(false);
    setQuery("");
  };

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  return (
    <div className={`relative ${className}`}>
      {label && (
        <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
          {label}
        </label>
      )}
      <div ref={containerRef} className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (!disabled) {
              setOpen((prev) => !prev);
              setHighlightIdx(0);
            }
          }}
          className={`w-full h-9 rounded-lg border px-2.5 pr-8 text-left text-xs transition flex items-center justify-between cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            value
              ? "border-blue-300 bg-blue-50/50 text-blue-800 dark:text-blue-300 font-medium"
              : "border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#111] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-600"
          }`}
        >
          <span className="truncate">
            {selectedOption ? selectedOption.label : value || placeholder}
          </span>
        </button>

        {value ? (
          <button
            type="button"
            aria-label={`Clear ${label || placeholder}`}
            onClick={(e) => {
              e.stopPropagation();
              handleSelect("");
            }}
            className="absolute right-2 p-0.5 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-950/60 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute right-2.5 pointer-events-none" />
        )}
      </div>

      <FloatingMenuPortal
        open={open}
        anchorRef={containerRef}
        onClose={closeMenu}
        minWidth={210}
        className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141414] shadow-xl overflow-hidden"
      >
          <div className="p-1.5 border-b border-slate-100 dark:border-zinc-800 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setHighlightIdx((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setHighlightIdx((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (filtered[highlightIdx]) {
                    handleSelect(filtered[highlightIdx].value);
                  }
                } else if (e.key === "Escape") {
                  closeMenu();
                }
              }}
              placeholder="Type to filter..."
              className="w-full h-8 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#1a1a1a] pl-7 pr-2 text-xs text-slate-800 dark:text-zinc-100 outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-[#111]"
            />
          </div>

          <div className="max-h-56 overflow-y-auto py-1 text-xs">
            <button
              type="button"
              onClick={() => handleSelect("")}
              className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-blue-50/70 dark:hover:bg-zinc-800/70 cursor-pointer transition-colors ${
                !value
                  ? "font-semibold text-blue-700 dark:text-blue-300 bg-blue-50/60 dark:bg-blue-950/60"
                  : "text-slate-600 dark:text-zinc-300"
              }`}
            >
              <span>{placeholder}</span>
              {!value && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
            </button>

            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-center text-slate-400 dark:text-zinc-500 text-[11px]">
                No matching options
              </div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => handleSelect(opt.value)}
                    className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold"
                        : isHighlighted
                        ? "bg-blue-50/60 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100"
                        : "text-slate-700 dark:text-zinc-200 hover:bg-blue-50/50 dark:hover:bg-zinc-800/70"
                    }`}
                  >
                    <div className="min-w-0 truncate">
                      <span className="truncate">{opt.label}</span>
                      {opt.extra && (
                        <span className="ml-1.5 text-[10px] text-slate-400 dark:text-zinc-500">
                          ({opt.extra})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {typeof opt.count === "number" && (
                        <span className="rounded-md bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                          {opt.count}
                        </span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
      </FloatingMenuPortal>
    </div>
  );
}
