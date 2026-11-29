"use client";

import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { LoginToastListener } from "@/components/layout/LoginToastListener";

interface DashboardFrameProps {
  role?: string;
  userName?: string | null;
  batchSelector: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardFrame({
  role,
  userName,
  batchSelector,
  children,
}: DashboardFrameProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-black text-slate-900 dark:text-neutral-100">
      <LoginToastListener />

      <Sidebar role={role} collapsed={collapsed} />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white dark:bg-[#111111] border-b border-slate-200 dark:border-[#262626] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              title={collapsed ? "Open sidebar" : "Close sidebar"}
              aria-label={collapsed ? "Open sidebar" : "Close sidebar"}
              aria-expanded={!collapsed}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <span className="h-4 w-px bg-slate-200 hidden sm:block shrink-0" />

            <div className="text-xs text-slate-500 truncate">
              Jay Swaminarayan,{" "}
              <span className="font-semibold text-slate-800">{userName}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">{batchSelector}</div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
