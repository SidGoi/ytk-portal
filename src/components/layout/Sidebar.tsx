"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UserPlus,
  Users,
  BedDouble,
  Grid3X3,
  FileSpreadsheet,
  Network,
  Database,
  Shield,
  CalendarCheck,
  CheckSquare,
  ClipboardList,
  ScrollText,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { SignOutButton } from "@/components/layout/SignOutButton";
import {
  hasModulePermission,
  type PermissionModuleKey,
} from "@/lib/permissions";

interface NavItem {
  label: string;
  href: string;
  module: PermissionModuleKey;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", module: "dashboard", icon: LayoutDashboard },
  { label: "Sevak Registration", href: "/sevaks/register", module: "sevaks", icon: UserPlus },
  { label: "Sevak Directory", href: "/sevaks", module: "sevaks", icon: Users },
  { label: "Attendance", href: "/attendance", module: "attendance", icon: CalendarCheck },
  { label: "Room Allocation", href: "/rooms/allocate", module: "rooms", icon: BedDouble },
  { label: "Seating Arrangement", href: "/seating", module: "seating", icon: Grid3X3 },
  { label: "Exams & Marks", href: "/exams", module: "exams", icon: FileSpreadsheet },
  { label: "Group Allocation", href: "/groups", module: "groups", icon: Network },
  { label: "Groth", href: "/groth", module: "groth", icon: Sparkles },
  { label: "My Task", href: "/tasks", module: "tasks", icon: CheckSquare },
  { label: "Assign Task", href: "/tasks/assign", module: "assignTasks", icon: ClipboardList },
  { label: "Master Data Hub", href: "/masters", module: "masters", icon: Database },
  { label: "Audit Logs", href: "/logs", module: "logs", icon: ScrollText },
  { label: "Users & Roles", href: "/users", module: "users", icon: Shield },
  { label: "Settings", href: "/settings", module: "settings", icon: Settings },
];

export function Sidebar({
  role,
  isPermanent,
  permissions,
  collapsed = false,
  mobileOpen = false,
  onCloseMobile,
}: {
  role?: string;
  isPermanent?: boolean;
  permissions?: unknown;
  collapsed?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const pathname = usePathname();
  // On mobile drawer view, labels are always expanded (256px); desktop obeys `collapsed`.
  const desktopCollapsed = collapsed;

  // Touch swipe-left-to-close gesture for native-feeling mobile drawer dismissal
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipeAxisRef = useRef<"x" | "y" | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (!mobileOpen || e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
    swipeAxisRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (!mobileOpen || !touchStartRef.current || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;

    if (!swipeAxisRef.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      swipeAxisRef.current = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }

    if (swipeAxisRef.current === "x") {
      setDragOffsetX(Math.max(-256, Math.min(0, dx)));
    }
  };

  const handleTouchEnd = () => {
    if (!touchStartRef.current) return;
    const finalDrag = dragOffsetX;
    touchStartRef.current = null;
    swipeAxisRef.current = null;
    setDragOffsetX(0);
    if (finalDrag < -64) {
      onCloseMobile?.();
    }
  };

  const isDragging = dragOffsetX < 0;

  return (
    <>
      {/* Mobile Backdrop (kept mounted so open and close both fade smoothly at 60fps) */}
      <div
        aria-hidden="true"
        onClick={() => {
          setDragOffsetX(0);
          onCloseMobile?.();
        }}
        className={`fixed inset-0 z-40 bg-black/45 md:hidden print:hidden transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          mobileOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      />

      <aside
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={
          {
            "--sb-w": desktopCollapsed ? "72px" : "256px",
            ...(isDragging && mobileOpen
              ? { transform: `translate3d(${dragOffsetX}px, 0, 0)` }
              : {}),
          } as React.CSSProperties
        }
        className={`fixed inset-y-0 left-0 z-50 w-64 md:sticky md:top-0 md:z-auto md:w-[var(--sb-w)] shrink-0 border-r border-slate-200/75 dark:border-zinc-800/80 bg-[#f4f6fa]/95 dark:bg-[#0d0e12]/95 backdrop-blur-md flex flex-col justify-between h-dvh max-h-dvh overflow-hidden transform-gpu ${
          isDragging
            ? "transition-none"
            : "transition-[transform,width,box-shadow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
        } will-change-[transform,width] print:hidden ${
          mobileOpen
            ? "translate-x-0 shadow-2xl pointer-events-auto"
            : "-translate-x-full pointer-events-none md:pointer-events-auto md:translate-x-0"
        }`}
      >
        <div className="overflow-y-auto overflow-x-hidden flex-1 sidebar-scroll touch-pan-y overscroll-contain">
          {/* Brand Header: fixed px-[18px] keeps 36px logo locked dead-center in 72px desktop rail */}
          <div className="h-16 flex items-center justify-between px-[18px] border-b border-slate-200/70 dark:border-zinc-800/80 overflow-hidden sticky top-0 bg-[#f4f6fa]/95 dark:bg-[#0d0e12]/95 backdrop-blur-md z-10">
            <div className="flex items-center min-w-0">
              <div className="w-9 h-9 shrink-0 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
                <img
                  src="/logo.png"
                  alt="Yuva Talim Kendra"
                  className="w-full h-full object-contain"
                />
              </div>
              <div
                aria-hidden={desktopCollapsed}
                className={`overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  desktopCollapsed
                    ? "ml-3 max-w-[176px] opacity-100 translate-x-0 md:max-w-0 md:opacity-0 md:-translate-x-2 md:ml-0 md:pointer-events-none"
                    : "max-w-[176px] opacity-100 translate-x-0 ml-3"
                }`}
              >
                <p className="text-sm font-bold text-slate-900 dark:text-zinc-100 leading-tight">
                  Yuva Talim Kendra
                </p>
              </div>
            </div>

            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="md:hidden w-8 h-8 rounded-full border border-slate-200/80 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Navigation */}
          <nav className="p-3 pb-8 md:pb-3 space-y-1">
            {NAV_ITEMS.filter((item) =>
              hasModulePermission({ role, isPermanent, permissions }, item.module, "view")
            ).map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href === "/sevaks" &&
                  pathname.startsWith("/sevaks/") &&
                  pathname !== "/sevaks/register");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={onCloseMobile}
                  title={desktopCollapsed ? item.label : undefined}
                  className={`flex items-center px-4 py-2.5 rounded-2xl text-xs font-medium transition-all duration-150 overflow-hidden ${
                    active
                      ? "bg-white dark:bg-[#191b22] text-blue-700 dark:text-blue-300 font-semibold shadow-[0_2px_10px_-3px_rgba(15,23,42,0.09)] dark:shadow-none ring-1 ring-slate-200/80 dark:ring-zinc-700/70"
                      : "text-slate-600 dark:text-zinc-400 hover:bg-white/75 dark:hover:bg-zinc-900/70 hover:text-slate-900 dark:hover:text-zinc-100"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-zinc-500"
                    }`}
                  />
                  <span
                    aria-hidden={desktopCollapsed}
                    className={`truncate whitespace-nowrap transition-[max-width,opacity,margin,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      desktopCollapsed
                        ? "ml-3 max-w-[180px] opacity-100 translate-x-0 md:max-w-0 md:opacity-0 md:-translate-x-1 md:ml-0"
                        : "max-w-[180px] opacity-100 translate-x-0 ml-3"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}

            {/* Mobile Sign Out placed directly after Settings inside scrollable drawer */}
            <div className="md:hidden pt-2.5 mt-2.5 border-t border-slate-200/70 dark:border-zinc-800/80">
              <SignOutButton collapsed={false} />
            </div>
          </nav>
        </div>

        <div className="hidden md:block p-3 border-t border-slate-200/70 dark:border-zinc-800/80 overflow-hidden shrink-0">
          <SignOutButton collapsed={desktopCollapsed} />
        </div>
      </aside>
    </>
  );
}
