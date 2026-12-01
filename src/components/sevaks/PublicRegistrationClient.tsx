"use client";

import { useState } from "react";
import { CheckCircle2, RotateCcw, ShieldCheck } from "lucide-react";
import {
  SevakRegistrationForm,
  type PublicRegistrationReceipt,
} from "@/components/sevaks/SevakRegistrationForm";

export function PublicRegistrationClient({
  token,
  talimBatch,
  label,
  masters,
}: {
  token: string;
  talimBatch: string;
  label: string;
  masters: Record<string, Array<{ _id: string; name: string; parentId?: string | null }>>;
}) {
  const [receipt, setReceipt] = useState<PublicRegistrationReceipt | null>(null);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-zinc-100">
      {/* Standalone Top Bar (No portal navigation or sidebar access) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-zinc-800 bg-white/95 dark:bg-[#111]/95 backdrop-blur print:hidden">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 min-h-14 py-2 sm:py-0 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
              YTK
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100 truncate">
                {label}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                Yuva Talim Kendra · Self-Registration Portal
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified Form
            </span>
            <span className="rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
              Batch {talimBatch}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
        {receipt ? (
          <div className="max-w-md mx-auto bg-white dark:bg-[#111] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-sm text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                Registration Submitted Successfully
              </h1>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                {receipt.fullName ? `${receipt.fullName} — ` : ""}
                Thank you! Your registration for Batch {receipt.talimBatch} has been submitted successfully.
              </p>
            </div>

            <div className="pt-1">
              <a
                href={`/register/${encodeURIComponent(token)}`}
                onClick={(e) => {
                  e.preventDefault();
                  setReceipt(null);
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Register Another Sevak
              </a>
            </div>
          </div>
        ) : (
          <SevakRegistrationForm
            publicToken={token}
            lockedBatch={talimBatch}
            preloadedMasters={masters}
            onPublicSuccess={(savedReceipt) => setReceipt(savedReceipt)}
          />
        )}
      </main>
    </div>
  );
}
