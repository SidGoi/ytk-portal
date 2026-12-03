"use client";

import { useEffect, useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { LoginToastListener } from "@/components/layout/LoginToastListener";
import { TaskNotificationCenter } from "@/components/layout/TaskNotificationCenter";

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
    <div className="min-h-screen flex bg-slate-50 dark:bg-black text-slate-900 dark:text-neutral-100">
      <LoginToastListener />

      <Sidebar
        role={role}
        isPermanent={isPermanent}
        permissions={permissions}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-x-clip">
        <header className="h-14 sm:h-16 bg-white dark:bg-[#111111] border-b border-slate-200 dark:border-[#262626] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              title="Open menu"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="md:hidden w-9 h-9 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#181818] hover:bg-slate-100 text-slate-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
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
              className="hidden md:flex w-8 h-8 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#181818] hover:bg-slate-100 text-slate-600 dark:text-zinc-300 hover:text-slate-900 items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <span className="h-4 w-px bg-slate-200 dark:bg-zinc-800 hidden sm:block shrink-0" />

            <div className="text-xs text-slate-500 dark:text-zinc-400 truncate max-w-[125px] sm:max-w-xs">
              <span className="hidden sm:inline">Jay Swaminarayan, </span>
              <span className="font-semibold text-slate-800 dark:text-zinc-100">
                {userName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <TaskNotificationCenter />
            {batchSelector}
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-6 max-w-7xl w-full mx-auto min-w-0 overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
}
