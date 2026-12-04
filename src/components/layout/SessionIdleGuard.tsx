"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { Clock, LogOut, ShieldCheck } from "lucide-react";
import {
  AUTH_LOGOUT_STORAGE_KEY,
  AUTH_SYNC_CHANNEL,
  AUTH_SYNC_STORAGE_KEY,
  IDLE_TIMEOUT_MS,
  IDLE_WARNING_MS,
} from "@/lib/sessionTimeout";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function SessionIdleGuard() {
  const lastActivityRef = useRef<number>(0);
  const lastHeartbeatRef = useRef<number>(0);
  const lastLocalPersistRef = useRef<number>(0);
  const signingOutRef = useRef<boolean>(false);
  const warningOpenRef = useRef<boolean>(false);

  const [warningOpen, setWarningOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(IDLE_WARNING_MS / 1000));

  useEffect(() => {
    warningOpenRef.current = warningOpen;
  }, [warningOpen]);

  const performExpiryLogout = useCallback(
    async (reason: "idle_expired" | "signed_out" = "idle_expired") => {
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      setWarningOpen(false);

      try {
        localStorage.setItem(AUTH_LOGOUT_STORAGE_KEY, `${reason}:${Date.now()}`);
      } catch {
        // Ignore storage errors
      }

      try {
        if ("BroadcastChannel" in window) {
          const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
          ch.postMessage({ type: "logout", reason });
          ch.close();
        }
      } catch {
        // Ignore channel errors
      }

      try {
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          const sub = await reg?.pushManager?.getSubscription();
          if (sub) {
            await fetch("/api/push/subscribe", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ endpoint: sub.endpoint }),
            }).catch(() => {});
          }
        }
      } catch {
        // Best-effort push cleanup
      }

      await fetch(`/api/auth/heartbeat?reason=${encodeURIComponent(reason)}`, {
        method: "DELETE",
      }).catch(() => {});

      await Promise.race([
        signOut({ redirect: false }).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);

      window.location.replace(
        reason === "idle_expired" ? "/login?reason=idle_expired" : "/login"
      );
    },
    []
  );

  const sendHeartbeat = useCallback(async () => {
    if (signingOutRef.current) return;
    lastHeartbeatRef.current = Date.now();
    try {
      const res = await fetch("/api/auth/heartbeat", { method: "POST" });
      if (res.status === 401) {
        const data = (await res.json().catch(() => ({}))) as { code?: string };
        if (data?.code === "SESSION_IDLE_EXPIRED") {
          void performExpiryLogout("idle_expired");
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, [performExpiryLogout]);

  const recordActivity = useCallback(
    (forceHeartbeat = false) => {
      if (signingOutRef.current) return;
      const now = Date.now();
      lastActivityRef.current = now;

      if (now - lastLocalPersistRef.current >= 3000) {
        lastLocalPersistRef.current = now;
        try {
          localStorage.setItem(AUTH_SYNC_STORAGE_KEY, String(now));
        } catch {
          // Ignore storage quota errors
        }
        try {
          if ("BroadcastChannel" in window) {
            const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
            ch.postMessage({ type: "activity", at: now });
            ch.close();
          }
        } catch {
          // Ignore channel errors
        }
      }

      if (forceHeartbeat || now - lastHeartbeatRef.current >= 120_000) {
        void sendHeartbeat();
      }
    },
    [sendHeartbeat]
  );

  useEffect(() => {
    const startNow = Date.now();
    lastActivityRef.current = startNow;
    void sendHeartbeat();

    let ch: BroadcastChannel | null = null;
    try {
      if ("BroadcastChannel" in window) {
        ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
        ch.onmessage = (ev: MessageEvent<{ type?: string; at?: number; reason?: string }>) => {
          if (ev.data?.type === "activity" && typeof ev.data.at === "number") {
            if (ev.data.at > lastActivityRef.current) {
              lastActivityRef.current = ev.data.at;
              setWarningOpen(false);
            }
          } else if (ev.data?.type === "logout" && !signingOutRef.current) {
            signingOutRef.current = true;
            const target =
              ev.data.reason === "idle_expired" ? "/login?reason=idle_expired" : "/login";
            window.location.replace(target);
          }
        };
      }
    } catch {
      // BroadcastChannel not supported
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === AUTH_SYNC_STORAGE_KEY && e.newValue) {
        const ts = Number(e.newValue);
        if (Number.isFinite(ts) && ts > lastActivityRef.current) {
          lastActivityRef.current = ts;
          setWarningOpen(false);
        }
      } else if (e.key === AUTH_LOGOUT_STORAGE_KEY && e.newValue && !signingOutRef.current) {
        signingOutRef.current = true;
        const reason = e.newValue.split(":")[0];
        window.location.replace(
          reason === "idle_expired" ? "/login?reason=idle_expired" : "/login"
        );
      }
    };
    window.addEventListener("storage", handleStorage);

    const handleActivityEvent = () => {
      if (warningOpenRef.current) return;
      recordActivity(false);
    };

    const events = ["mousedown", "keydown", "scroll", "touchstart", "click"] as const;
    for (const ev of events) {
      window.addEventListener(ev, handleActivityEvent, { passive: true });
    }

    let lastPointerStamp = 0;
    const handlePointerMove = () => {
      if (warningOpenRef.current) return;
      const now = Date.now();
      if (now - lastPointerStamp >= 10_000) {
        lastPointerStamp = now;
        recordActivity(false);
      }
    };
    window.addEventListener("mousemove", handlePointerMove, { passive: true });

    const handleVisibility = () => {
      if (document.visibilityState !== "visible" || !lastActivityRef.current) return;
      const now = Date.now();
      const elapsed = now - lastActivityRef.current;
      if (elapsed >= IDLE_TIMEOUT_MS) {
        void performExpiryLogout("idle_expired");
      } else if (
        now - lastHeartbeatRef.current >= 120_000 &&
        elapsed < IDLE_TIMEOUT_MS - IDLE_WARNING_MS
      ) {
        void sendHeartbeat();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      ch?.close();
      window.removeEventListener("storage", handleStorage);
      for (const ev of events) {
        window.removeEventListener(ev, handleActivityEvent);
      }
      window.removeEventListener("mousemove", handlePointerMove);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [performExpiryLogout, recordActivity, sendHeartbeat]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (signingOutRef.current || !lastActivityRef.current) return;
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = IDLE_TIMEOUT_MS - elapsed;

      if (remaining <= 0) {
        void performExpiryLogout("idle_expired");
        return;
      }

      if (remaining <= IDLE_WARNING_MS) {
        setSecondsLeft(Math.max(1, Math.ceil(remaining / 1000)));
        setWarningOpen(true);
      } else if (warningOpenRef.current) {
        setWarningOpen(false);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [performExpiryLogout]);

  const handleStaySignedIn = () => {
    setWarningOpen(false);
    recordActivity(true);
    toast.success("Session extended.");
  };

  return (
    <Dialog
      open={warningOpen}
      onOpenChange={(open) => {
        if (!open) handleStaySignedIn();
      }}
    >
      <DialogContent className="sm:max-w-md rounded-3xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111216]">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                Session Expiring Soon
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 dark:text-zinc-400">
                Super Admin inactive session security timeout
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="rounded-2xl bg-slate-50 dark:bg-[#181a20] border border-slate-200/70 dark:border-zinc-800 p-4 space-y-2">
          <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
            For security, your session will automatically sign out and expire cookies in{" "}
            <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {secondsLeft}s
            </span>{" "}
            due to inactivity.
          </p>
          <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-1000 ease-linear"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(0, Math.round((secondsLeft / (IDLE_WARNING_MS / 1000)) * 100))
                )}%`,
              }}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void performExpiryLogout("signed_out")}
            className="rounded-full text-xs h-9"
          >
            <LogOut className="w-3.5 h-3.5 mr-1.5" />
            Sign Out Now
          </Button>
          <Button
            type="button"
            onClick={handleStaySignedIn}
            className="rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs h-9"
          >
            <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
            Stay Signed In
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
