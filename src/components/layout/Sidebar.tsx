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
  Settings,
} from "lucide-react";
import { SignOutButton } from "@/components/layout/SignOutButton";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Sevak Registration", href: "/sevaks/register", icon: UserPlus },
  { label: "Sevak Directory", href: "/sevaks", icon: Users },
  { label: "Room Allocation", href: "/rooms/allocate", icon: BedDouble },
  { label: "Seating Arrangement", href: "/seating", icon: Grid3X3 },
  { label: "Exams & Marks", href: "/exams", icon: FileSpreadsheet },
  { label: "Group Allocation", href: "/groups", icon: Network },
  { label: "Master Data Hub", href: "/masters", icon: Database },
  { label: "Users & Roles", href: "/users", icon: Shield, superAdminOnly: true },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function Sidebar({
  role,
  collapsed = false,
}: {
  role?: string;
  collapsed?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside
      style={{ width: collapsed ? 72 : 256 }}
      className="relative shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between min-h-screen max-h-screen sticky top-0 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] print:hidden"
    >
      <div className="overflow-y-auto overflow-x-hidden flex-1">
        {/* Brand Header: fixed px-[18px] keeps 36px logo locked dead-center in 72px rail */}
        <div className="h-16 flex items-center px-[18px] border-b border-slate-200 overflow-hidden">
          <div className="w-9 h-9 shrink-0 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
            <img
              src="/logo.png"
              alt="Yuva Talim Kendra"
              className="w-full h-full object-contain"
            />
          </div>
          <div
            aria-hidden={collapsed}
            className={`overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              collapsed
                ? "max-w-0 opacity-0 -translate-x-2 ml-0 pointer-events-none"
                : "max-w-[176px] opacity-100 translate-x-0 ml-3"
            }`}
          >
            <p className="text-sm font-bold text-slate-900 leading-tight">
              Yuva Talim Kendra
            </p>
          </div>
        </div>

        {/* Navigation: p-3 (12px) + px-4 (16px) locks 16px icon centered at 36px with 0px shift */}
        <nav className="p-3 space-y-1">
          {NAV_ITEMS.filter(
            (item) => !item.superAdminOnly || role === "SUPER_ADMIN"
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
                title={collapsed ? item.label : undefined}
                className={`flex items-center px-4 py-2.5 rounded-xl text-xs font-medium transition-colors duration-150 overflow-hidden ${
                  active
                    ? "bg-blue-50 text-blue-700 font-semibold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? "text-blue-600" : "text-slate-400"
                  }`}
                />
                <span
                  aria-hidden={collapsed}
                  className={`truncate whitespace-nowrap transition-[max-width,opacity,margin,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    collapsed
                      ? "max-w-0 opacity-0 -translate-x-1 ml-0"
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

      <div className="p-3 border-t border-slate-200 overflow-hidden">
        <SignOutButton collapsed={collapsed} />
      </div>
    </aside>
  );
}
