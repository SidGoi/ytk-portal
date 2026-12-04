"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (newPage: number) => void;
}

export function Pagination({ page, totalPages, totalItems, onPageChange }: PaginationProps) {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 border-t border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-[#111216] px-4 py-3 text-xs text-slate-600 dark:text-zinc-400 rounded-b-3xl">
      <div className="text-center sm:text-left">
        Showing page <span className="font-semibold text-slate-900 dark:text-zinc-100">{page}</span> of{" "}
        <span className="font-semibold text-slate-900 dark:text-zinc-100">{Math.max(totalPages, 1)}</span> ({totalItems} records)
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}