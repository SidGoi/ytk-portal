"use client";

import { useEffect, useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { LoginToastListener } from "@/components/layout/LoginToastListener";
import { TaskNotificationCenter } from "@/components/layout/TaskNotificationCenter";
import { SessionIdleGuard } from "@/components/layout/SessionIdleGuard";
import { isSessionExpiryEnforced } from "@/lib/sessionTimeout";

interface DashboardFrameProps {
  role?: string;
  isPermanent?: boolean;
  permissions?: unknown;
  userName?: string | null;
  batchSelector: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardFrame({
  role,
  isPermanent,
  permissions,
  userName,
  batchSelector,
  children,
}: DashboardFrameProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const enforceSuperAdminTimeout = isSessionExpiryEnforced({ role, isPermanent });

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen flex bg-[#edf1f7] dark:bg-[#07080a] text-slate-900 dark:text-neutral-100">
      <LoginToastListener />
      {enforceSuperAdminTimeout && <SessionIdleGuard />}

      <Sidebar
        role={role}
        isPermanent={isPermanent}
        permissions={permissions}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-x-clip">
        <header className="sticky top-0 z-30 px-3 sm:px-5 lg:px-6 pt-2.5 sm:pt-3.5 pb-1 bg-gradient-to-b from-[#edf1f7]/95 via-[#edf1f7]/80 to-transparent dark:from-[#07080a]/95 dark:via-[#07080a]/80 pointer-events-none print:hidden">
          <div className="max-w-7xl mx-auto w-full pointer-events-auto h-13 sm:h-14 rounded-2xl bg-white/90 dark:bg-[#111216]/90 backdrop-blur-xl border border-slate-200/75 dark:border-zinc-800/90 shadow-[0_6px_24px_-10px_rgba(15,23,42,0.08)] dark:shadow-none px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              {/* Mobile Drawer Trigger */}
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                title="Open menu"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="md:hidden w-9 h-9 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-slate-50/80 dark:bg-[#181a20] hover:bg-slate-100 text-slate-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>

              {/* Desktop Collapse Rail Trigger */}
              <button
                type="button"
                onClick={() => setCollapsed((prev) => !prev)}
                title={collapsed ? "Open sidebar" : "Close sidebar"}
                aria-label={collapsed ? "Open sidebar" : "Close sidebar"}
                aria-expanded={!collapsed}
                className="hidden md:flex w-9 h-9 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-slate-50/80 dark:bg-[#181a20] hover:bg-slate-100 text-slate-600 dark:text-zinc-300 hover:text-slate-900 items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {collapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>

              <span className="h-4 w-px bg-slate-200/80 dark:bg-zinc-800 hidden sm:block shrink-0" />

              <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 truncate max-w-[130px] sm:max-w-xs">
                <span className="hidden sm:inline-block w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20 shrink-0" />
                <span className="truncate">
                  <span className="hidden sm:inline">Jay Swaminarayan, </span>
                  <span className="font-semibold text-slate-800 dark:text-zinc-100">
                    {userName}
                  </span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <TaskNotificationCenter />
              {batchSelector}
            </div>
          </div>
        </header>

        <main className="flex-1 px-3 pb-6 pt-3 sm:px-5 sm:pt-4 lg:px-6 max-w-7xl w-full mx-auto min-w-0 overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
}
