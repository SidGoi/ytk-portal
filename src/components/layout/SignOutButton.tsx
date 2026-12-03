"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { LogOut, Loader2 } from "lucide-react";
import {
  AUTH_LOGOUT_STORAGE_KEY,
  AUTH_SYNC_CHANNEL,
} from "@/lib/sessionTimeout";

export function SignOutButton({ collapsed = false }: { collapsed?: boolean }) {
  const [signingOut, setSigningOut] = useState(false);

  const clearSessionDirect = async () => {
    const csrfRes = await fetch("/api/auth/csrf");
    const csrfData = (await csrfRes.json().catch(() => ({}))) as {
      csrfToken?: string;
    };
    if (csrfData?.csrfToken) {
      await fetch("/api/auth/signout", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          csrfToken: csrfData.csrfToken,
          callbackUrl: "/login",
        }),
      });
    }
  };

  const unregisterPushSubscription = async () => {
    try {
      if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
      }
    } catch {
      // Best-effort cleanup
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);

    try {
      await unregisterPushSubscription();
      await fetch("/api/auth/heartbeat", { method: "DELETE" }).catch(() => {});
      try {
        localStorage.setItem(AUTH_LOGOUT_STORAGE_KEY, `signed_out:${Date.now()}`);
        if ("BroadcastChannel" in window) {
          const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
          ch.postMessage({ type: "logout", reason: "signed_out" });
          ch.close();
        }
      } catch {
        // Best-effort tab sync
      }
      let completed = false;
      await Promise.race([
        signOut({ redirect: false }).then(() => {
          completed = true;
        }),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
      if (!completed) {
        await clearSessionDirect();
      }
      toast.success("Signed out successfully.");
      window.location.replace("/login");
    } catch {
      try {
        await clearSessionDirect();
        window.location.replace("/login");
      } catch {
        setSigningOut(false);
        toast.error("Failed to sign out. Please try again.");
      }
    }
  };

  return (
    <button
      type="button"
      disabled={signingOut}
      title={collapsed ? "Sign Out" : undefined}
      onClick={handleSignOut}
      className="w-full inline-flex cursor-pointer items-center px-4 py-2.5 rounded-xl text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-colors duration-150 disabled:opacity-50 overflow-hidden"
    >
      {signingOut ? (
        <Loader2 className="w-4 h-4 shrink-0 animate-spin cursor-pointer" />
      ) : (
        <LogOut className="w-4 h-4 shrink-0 cursor-pointer" />
      )}
      <span
        aria-hidden={collapsed}
        className={`truncate whitespace-nowrap transition-[max-width,opacity,margin,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          collapsed
            ? "max-w-0 opacity-0 -translate-x-1 ml-0"
            : "max-w-[160px] opacity-100 translate-x-0 ml-3"
        }`}
      >
        {signingOut ? "Signing Out..." : "Sign Out"}
      </span>
    </button>
  );
}
