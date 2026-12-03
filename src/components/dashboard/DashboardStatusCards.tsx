"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BedDouble,
  Eye,
  HeartPulse,
  MapPin,
  Phone,
  Search,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SevakProfileViewModal } from "@/components/sevaks/SevakProfileViewModal";

export interface DashboardSevakQuickRow {
  _id: string;
  rollNumber?: number | null;
  ytkId?: string;
  name: string;
  city: string;
  kshetra?: string;
  mobileNo?: string;
  roomNumber?: string;
  sleepingType?: string;
  status?: string;
  talimBatch?: string;
}

interface DashboardStatusCardsProps {
  activeBatch: string;
  totalCount: number;
  totalActiveCount: number;
  arrivedCount: number;
  notArrivedCount: number;
  incompleteCount: number;
  inactiveCount: number;
  sickSevaks: DashboardSevakQuickRow[];
  unavailableSevaks: DashboardSevakQuickRow[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export function DashboardStatusCards({
  activeBatch,
  totalCount,
  totalActiveCount,
  arrivedCount,
  notArrivedCount,
  incompleteCount,
  inactiveCount,
  sickSevaks,
  unavailableSevaks,
}: DashboardStatusCardsProps) {
  const [modalType, setModalType] = useState<"Sick" | "Unavailable" | null>(null);
  const [modalSearch, setModalSearch] = useState("");
  const [viewSevakId, setViewSevakId] = useState<string | null>(null);

  const activeList = useMemo(() => {
    const source =
      modalType === "Sick"
        ? sickSevaks
        : modalType === "Unavailable"
        ? unavailableSevaks
        : [];
    const q = modalSearch.trim().toLowerCase();
    if (!q) return source;
    return source.filter((item) => {
      return (
        item.name.toLowerCase().includes(q) ||
        (item.ytkId || "").toLowerCase().includes(q) ||
        String(item.rollNumber ?? "").includes(q) ||
        item.city.toLowerCase().includes(q) ||
        (item.kshetra || "").toLowerCase().includes(q) ||
        (item.roomNumber || "").toLowerCase().includes(q) ||
        (item.mobileNo || "").includes(q)
      );
    });
  }, [modalSearch, modalType, sickSevaks, unavailableSevaks]);

  const openModal = (type: "Sick" | "Unavailable") => {
    setModalSearch("");
    setModalType(type);
  };

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Total */}
        <div className="bg-white/95 dark:bg-[#111216] p-5 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none hover:border-slate-300 dark:hover:border-zinc-700 hover:-translate-y-0.5 transition-all duration-200 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Total
            </p>
            <p className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-zinc-100 mt-1 tabular-nums">
              {totalCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-2 truncate">
              {inactiveCount > 0
                ? `${totalActiveCount} active · ${inactiveCount} inactive`
                : "Total registered Sevaks"}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center ring-1 ring-inset ring-black/5 dark:ring-white/10 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50">
            <Users className="w-5 h-5" />
          </div>
        </div>

        {/* 2. Total Active */}
        <div className="bg-white/95 dark:bg-[#111216] p-5 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none hover:border-slate-300 dark:hover:border-zinc-700 hover:-translate-y-0.5 transition-all duration-200 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Total Active
            </p>
            <p className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-zinc-100 mt-1 tabular-nums">
              {totalActiveCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-2 truncate">
              {arrivedCount} arrived · {notArrivedCount} pending · {incompleteCount} incomplete
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center ring-1 ring-inset ring-black/5 dark:ring-white/10 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        {/* 3. Sick (Clickable) */}
        <button
          type="button"
          onClick={() => openModal("Sick")}
          className="text-left w-full bg-white/95 dark:bg-[#111216] p-5 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none hover:border-amber-300 dark:hover:border-amber-700/80 hover:-translate-y-0.5 transition-all duration-200 flex items-start justify-between gap-3 cursor-pointer group"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Sick
              </p>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60">
                View <ArrowUpRight className="w-2.5 h-2.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </div>
            <p className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-zinc-100 mt-1 tabular-nums">
              {sickSevaks.length}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-2 truncate">
              Click to inspect Sick Sevaks list
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center ring-1 ring-inset ring-black/5 dark:ring-white/10 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50">
            <HeartPulse className="w-5 h-5" />
          </div>
        </button>

        {/* 4. Unavailable (Clickable) */}
        <button
          type="button"
          onClick={() => openModal("Unavailable")}
          className="text-left w-full bg-white/95 dark:bg-[#111216] p-5 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none hover:border-rose-300 dark:hover:border-rose-700/80 hover:-translate-y-0.5 transition-all duration-200 flex items-start justify-between gap-3 cursor-pointer group"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Unavailable
              </p>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60">
                View <ArrowUpRight className="w-2.5 h-2.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </div>
            <p className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-zinc-100 mt-1 tabular-nums">
              {unavailableSevaks.length}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-2 truncate">
              Click to inspect Unavailable Sevaks
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center ring-1 ring-inset ring-black/5 dark:ring-white/10 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50">
            <UserMinus className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Interactive Modal for Sick / Unavailable Data */}
      <Dialog
        open={Boolean(modalType)}
        onOpenChange={(open) => {
          if (!open) setModalType(null);
        }}
      >
        <DialogContent className="!max-w-[95vw] sm:!max-w-2xl rounded-3xl p-0 overflow-hidden bg-white dark:bg-[#111216] border border-slate-200 dark:border-zinc-800 shadow-2xl">
          <DialogHeader className="px-5 pt-5 pb-3.5 border-b border-slate-100 dark:border-zinc-800/80">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-7">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    modalType === "Sick"
                      ? "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400"
                      : "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {modalType === "Sick" ? (
                    <HeartPulse className="w-5 h-5" />
                  ) : (
                    <UserMinus className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <DialogTitle className="text-base font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                    <span>{modalType === "Sick" ? "Sick Sevaks" : "Unavailable Sevaks"}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        modalType === "Sick"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {modalType === "Sick" ? sickSevaks.length : unavailableSevaks.length}
                    </span>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 dark:text-zinc-400">
                    {activeBatch ? `Batch ${activeBatch}` : "All Batches"} · Active Sevaks marked as{" "}
                    {modalType}
                  </DialogDescription>
                </div>
              </div>

              <Link
                href={`/sevaks`}
                onClick={() => setModalType(null)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#181a20] hover:bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 transition"
              >
                Directory <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="relative mt-3">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={modalSearch}
                onChange={(e) => setModalSearch(e.target.value)}
                placeholder="Search by Name, Roll #, YTK ID, City, or Room..."
                className="pl-9 pr-8 h-9 text-xs rounded-full"
              />
              {modalSearch && (
                <button
                  type="button"
                  onClick={() => setModalSearch("")}
                  aria-label="Clear filter"
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </DialogHeader>

          <div className="max-h-[58dvh] overflow-y-auto px-5 py-4 space-y-2.5">
            {activeList.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                {modalSearch
                  ? `No ${modalType} Sevaks match "${modalSearch}".`
                  : `No active Sevaks currently marked as ${modalType} in ${
                      activeBatch ? `Batch ${activeBatch}` : "this workspace"
                    }.`}
              </div>
            ) : (
              activeList.map((sv) => (
                <div
                  key={sv._id}
                  className="rounded-2xl bg-slate-50/85 dark:bg-[#171920] border border-slate-200/60 dark:border-zinc-800/80 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                        modalType === "Sick"
                          ? "bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                          : "bg-rose-100/80 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300"
                      }`}
                    >
                      {getInitials(sv.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {sv.rollNumber ? `#${sv.rollNumber} · ` : ""}
                          {sv.name || "Unnamed Sevak"}
                        </span>
                        {sv.ytkId && (
                          <span className="font-mono text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded-md">
                            {sv.ytkId}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {sv.city}
                          {sv.kshetra ? ` · ${sv.kshetra}` : ""}
                        </span>
                        {sv.roomNumber && (
                          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-zinc-300 font-medium">
                            <BedDouble className="w-3 h-3 shrink-0 text-indigo-500" />
                            Room {sv.roomNumber}
                            {sv.sleepingType ? ` (${sv.sleepingType})` : ""}
                          </span>
                        )}
                        {sv.mobileNo && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 shrink-0" />
                            {sv.mobileNo}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => setViewSevakId(sv._id)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 px-3 py-1 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer transition"
                    >
                      <Eye className="w-3 h-3" />
                      Profile
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <SevakProfileViewModal
        sevakId={viewSevakId}
        onClose={() => setViewSevakId(null)}
      />
    </>
  );
}
