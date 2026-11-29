"use client";
import { useState } from "react";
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
  ChevronLeft,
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

export function Sidebar({ role }: { role?: string }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={`${
        collapsed ? "w-[72px]" : "w-64"
      } relative shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between min-h-screen max-h-screen sticky top-0 transition-[width] duration-300 ease-in-out print:hidden`}
    >
      {/* Smooth Collapse / Expand Toggle */}
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="absolute -right-3 top-5 z-50 w-6 h-6 rounded-full border border-slate-200 bg-white shadow-xs flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer"
      >
        <ChevronLeft
          className={`w-3.5 h-3.5 transition-transform duration-300 ${
            collapsed ? "rotate-180" : "rotate-0"
          }`}
        />
      </button>
      

      <div className="overflow-hidden">
        <div
          className={`h-16 flex items-center border-b border-slate-200 transition-all duration-300 ${
            collapsed ? "justify-center px-3" : "gap-3 px-5"
          }`}
        >
          <div className="w-9 h-9 shrink-0 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
            <img
              src="/logo.png"
              alt="Yuva Talim Kendra"
              className="w-full h-full object-contain"
            />
          </div>
          <div
            className={`overflow-hidden transition-all duration-300 whitespace-nowrap ${
              collapsed ? "w-0 opacity-0" : "w-auto opacity-100"
            }`}
          >
            <p className="text-sm font-bold text-slate-900 leading-tight">
              Yuva Talim Kendra
            </p>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.filter((item) => !item.superAdminOnly || role === "SUPER_ADMIN").map((item) => {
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
                title={collapsed ? item.label : undefined}
                className={`flex items-center rounded-xl text-xs font-medium transition-all duration-200 ${
                  collapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
                } ${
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
                {!collapsed && (
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-200">
        <SignOutButton collapsed={collapsed} />
      </div>
    </aside>
  );
}