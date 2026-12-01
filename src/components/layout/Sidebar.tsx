"use client";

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
  { label: "My Task", href: "/tasks", module: "tasks", icon: CheckSquare },
  { label: "Assign Task", href: "/tasks/assign", module: "assignTasks", icon: ClipboardList },
  { label: "Sevak Registration", href: "/sevaks/register", module: "sevaks", icon: UserPlus },
  { label: "Sevak Directory", href: "/sevaks", module: "sevaks", icon: Users },
  { label: "Attendance", href: "/attendance", module: "attendance", icon: CalendarCheck },
  { label: "Room Allocation", href: "/rooms/allocate", module: "rooms", icon: BedDouble },
  { label: "Seating Arrangement", href: "/seating", module: "seating", icon: Grid3X3 },
  { label: "Exams & Marks", href: "/exams", module: "exams", icon: FileSpreadsheet },
  { label: "Group Allocation", href: "/groups", module: "groups", icon: Network },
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

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden print:hidden"
        />
      )}

      <aside
        style={{ "--sb-w": desktopCollapsed ? "72px" : "256px" } as React.CSSProperties}
        className={`fixed inset-y-0 left-0 z-50 w-64 md:sticky md:top-0 md:z-auto md:w-[var(--sb-w)] shrink-0 border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111111] flex flex-col justify-between min-h-screen max-h-screen overflow-hidden transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width] print:hidden ${
          mobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="overflow-y-auto overflow-x-hidden flex-1 sidebar-scroll">
          {/* Brand Header: fixed px-[18px] keeps 36px logo locked dead-center in 72px desktop rail */}
          <div className="h-16 flex items-center justify-between px-[18px] border-b border-slate-200 dark:border-zinc-800 overflow-hidden">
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
                className="md:hidden w-8 h-8 rounded-lg border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Navigation */}
          <nav className="p-3 space-y-1">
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
                  className={`flex items-center px-4 py-2.5 rounded-xl text-xs font-medium transition-colors duration-150 overflow-hidden ${
                    active
                      ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold"
                      : "text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-zinc-100"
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
          </nav>
        </div>

        <div className="p-3 border-t border-slate-200 dark:border-zinc-800 overflow-hidden">
          <div className="md:hidden">
            <SignOutButton collapsed={false} />
          </div>
          <div className="hidden md:block">
            <SignOutButton collapsed={desktopCollapsed} />
          </div>
        </div>
      </aside>
    </>
  );
}
