"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { LogOut, Loader2 } from "lucide-react";

export function SignOutButton({ collapsed = false }: { collapsed?: boolean }) {
  const [signingOut, setSigningOut] = useState(false);

  return (
    <button
      type="button"
      disabled={signingOut}
      title={collapsed ? "Sign Out" : undefined}
      onClick={() => {
        setSigningOut(true);
        signOut({ callbackUrl: "/login" });
      }}
      className={`w-full inline-flex cursor-pointer items-center ${
        collapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2.5"
      } rounded-xl text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-all duration-200 disabled:opacity-50`}
    >
      {signingOut ? (
        <Loader2 className="w-4 h-4 shrink-0 animate-spin cursor-pointer" />
      ) : (
        <LogOut className="w-4 h-4 shrink-0 cursor-pointer" />
      )}
      {!collapsed && (
        <span className="truncate whitespace-nowrap">
          {signingOut ? "Signing Out..." : "Sign Out"}
        </span>
      )}
    </button>
  );
}