"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { LogOut, Loader2 } from "lucide-react";

export function SignOutButton() {
  const [signingOut, setSigningOut] = useState(false);

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={() => {
        setSigningOut(true);
        signOut({ callbackUrl: "/login" });
      }}
      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-rose-600 px-3 py-1.5 rounded-lg hover:bg-rose-50 transition disabled:opacity-50"
    >
      {signingOut ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin cursor-pointer" />
      ) : (
        <LogOut className="w-3.5 h-3.5 cursor-pointer" />
      )}
      {signingOut ? "Signing Out..." : "Sign Out"}
    </button>
  );
}