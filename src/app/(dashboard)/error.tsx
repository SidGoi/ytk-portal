"use client";

import { useEffect } from "react";
import { RefreshCw, WifiOff } from "lucide-react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard route error:", error);
  }, [error]);

  const isNetworkOrDb = /querySrv|ECONNREFUSED|ETIMEDOUT|Mongo|ENOTFOUND|network/i.test(
    error?.message || ""
  );

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] p-6 text-center space-y-4 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <WifiOff className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">
            {isNetworkOrDb ? "Database Connection Interrupted" : "Unable to Load Page"}
          </h2>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
            {isNetworkOrDb
              ? "Could not reach MongoDB Atlas right now. Please check your internet or DNS connection and try again."
              : error?.message || "An unexpected error occurred while loading this page."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    </div>
  );
}
