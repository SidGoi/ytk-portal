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
} from "lucide-react";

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
];

export function Sidebar({ role }: { role?: string }) {
  const pathname = usePathname();

  return (
    <aside className="w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between min-h-screen max-h-screen sticky top-0">
      <div>
        <div className="h-16 flex items-center gap-3 px-6 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center text-sm">
            YTK
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 leading-tight">Yuva Talim Kendra</p>
            <p className="text-[11px] text-slate-500">Satra Portal 2026</p>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.filter((item) => !item.superAdminOnly || role === "SUPER_ADMIN").map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition ${
                  active
                    ? "bg-blue-50 text-blue-700 font-semibold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? "text-blue-600" : "text-slate-400"}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 text-[11px] text-slate-400">
        Role: <span className="font-semibold text-slate-600">{role || "ADMIN"}</span>
      </div>
    </aside>
  );
}