"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { ChevronDown, Check, Search, X } from "lucide-react";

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
    setTimeout(() => inputRef.current?.focus(), 0);
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label className="block text-[11px] font-medium text-slate-600 mb-1">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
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
              ? "border-blue-300 bg-blue-50/50 text-blue-800 font-medium"
              : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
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
            className="absolute right-2 p-0.5 rounded text-blue-600 hover:bg-blue-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
        )}
      </div>

      {open && (
        <div className="absolute z-40 mt-1 w-full min-w-[210px] rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
          <div className="p-1.5 border-b border-slate-100 relative">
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
                  setOpen(false);
                  setQuery("");
                }
              }}
              placeholder="Type to filter..."
              className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50 pl-7 pr-2 text-xs text-slate-800 outline-none focus:border-blue-400 focus:bg-white"
            />
          </div>

          <div className="max-h-56 overflow-y-auto py-1 text-xs">
            <button
              type="button"
              onClick={() => handleSelect("")}
              className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 cursor-pointer ${
                !value ? "font-semibold text-blue-700 bg-blue-50/50" : "text-slate-600"
              }`}
            >
              <span>{placeholder}</span>
              {!value && <Check className="w-3.5 h-3.5 text-blue-600" />}
            </button>

            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-center text-slate-400 text-[11px]">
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
                    className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? "bg-blue-50 text-blue-700 font-medium"
                        : isHighlighted
                        ? "bg-slate-100 text-slate-900"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 truncate">
                      <span className="truncate">{opt.label}</span>
                      {opt.extra && (
                        <span className="ml-1.5 text-[10px] text-slate-400">
                          ({opt.extra})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {typeof opt.count === "number" && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          {opt.count}
                        </span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
