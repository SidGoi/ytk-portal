"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  Clock,
  Send,
  ArrowRightLeft,
  ClipboardCheck,
  Pencil,
  Smartphone,
  Share,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface TaskNotificationDTO {
  _id: string;
  taskId: string | null;
  type: "TASK_ASSIGNED" | "TASK_REMINDER" | "TASK_PASSED" | "TASK_UPDATED";
  title: string;
  message: string;
  eventName: string;
  frequency: "ONE_TIME" | "DAILY" | "WEEKLY";
  actorName: string;
  isRead: boolean;
  createdAt: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function formatRelative(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function TaskNotificationCenter() {
  const router = useRouter();
  const [openMenu, setOpenMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<TaskNotificationDTO[]>([]);
  const [popupQueue, setPopupQueue] = useState<TaskNotificationDTO[]>([]);

  // Device Push State (Android, iOS Home Screen PWA, Desktop)
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | "unsupported">(
    "default"
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [subscribingPush, setSubscribingPush] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [showTurnOnPopup, setShowTurnOnPopup] = useState(false);
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);
  const [isIosDevice, setIsIosDevice] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const seenPopupIdsRef = useRef<Set<string>>(new Set());
  const firstFetchDoneRef = useRef(false);

  const syncServiceWorkerAndPush = useCallback(async (askIfGrantedOnly = true) => {
    if (typeof window === "undefined") return false;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      return false;
    }

    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;

      const existingSub = await reg.pushManager.getSubscription();
      if (existingSub) {
        const subJson = existingSub.toJSON();
        if (subJson.endpoint && subJson.keys?.p256dh && subJson.keys?.auth) {
          await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: subJson.endpoint,
              keys: { p256dh: subJson.keys.p256dh, auth: subJson.keys.auth },
            }),
          });
          setPushSubscribed(true);
          return true;
        }
      }

      if (askIfGrantedOnly && Notification.permission !== "granted") {
        return false;
      }

      const keyRes = await fetch("/api/push/subscribe", { cache: "no-store" });
      if (!keyRes.ok) return false;
      const keyData = (await keyRes.json()) as { publicKey?: string };
      if (!keyData.publicKey) return false;

      const createdSub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
      });
      const createdJson = createdSub.toJSON();
      if (!createdJson.endpoint || !createdJson.keys?.p256dh || !createdJson.keys?.auth) {
        return false;
      }

      const saveRes = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: createdJson.endpoint,
          keys: {
            p256dh: createdJson.keys.p256dh,
            auth: createdJson.keys.auth,
          },
        }),
      });
      if (saveRes.ok) {
        setPushSubscribed(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/task-notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        unreadCount?: number;
        notifications?: TaskNotificationDTO[];
      };
      const list = Array.isArray(data.notifications) ? data.notifications : [];
      setUnreadCount(Number(data.unreadCount || 0));
      setNotifications(list);

      const unreadUnpopped = list.filter(
        (n) => !n.isRead && !seenPopupIdsRef.current.has(n._id)
      );

      if (unreadUnpopped.length > 0) {
        for (const item of unreadUnpopped) {
          seenPopupIdsRef.current.add(item._id);
          if (firstFetchDoneRef.current) {
            toast.info(item.title, { description: item.message, duration: 5000 });
          }
        }
        setPopupQueue((prev) => {
          const existingIds = new Set(prev.map((p) => p._id));
          return [...prev, ...unreadUnpopped.filter((u) => !existingIds.has(u._id))];
        });
      }

      firstFetchDoneRef.current = true;
    } catch {
      // Transient polling errors are ignored
    }
  }, []);

  useEffect(() => {
    let active = true;
    let permStatusObj: PermissionStatus | null = null;

    const refreshPermissionAndPush = async (openPopupWhenOff = false) => {
      if (!active || typeof window === "undefined") return;

      const ua = navigator.userAgent || "";
      const isIos = /iphone|ipad|ipod/i.test(ua);
      setIsIosDevice(isIos);
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as { standalone?: boolean }).standalone);
      const dismissedPrompt =
        window.sessionStorage.getItem("ytk_push_prompt_dismissed") === "1";

      if (isIos && !isStandalone) {
        setIosNeedsInstall(true);
        setPushSubscribed(false);
        if (openPopupWhenOff && !dismissedPrompt) {
          setShowTurnOnPopup(true);
        }
        return;
      }

      setIosNeedsInstall(false);
      if (!("Notification" in window)) {
        setBrowserPerm("unsupported");
        setPushSubscribed(false);
        return;
      }

      const currentPerm = Notification.permission;
      setBrowserPerm(currentPerm);

      if (currentPerm === "granted") {
        const synced = await syncServiceWorkerAndPush(true);
        if (!synced) {
          setPushSubscribed(false);
          if (openPopupWhenOff && !dismissedPrompt) {
            setShowTurnOnPopup(true);
          }
        } else {
          setShowTurnOnPopup(false);
        }
      } else {
        setPushSubscribed(false);
        // Always notify via popup when user turned off notifications (denied) or hasn't enabled yet
        if (currentPerm === "denied" && !dismissedPrompt) {
          setShowTurnOnPopup(true);
        } else if (openPopupWhenOff && !dismissedPrompt) {
          setShowTurnOnPopup(true);
        }
      }
    };

    const init = async () => {
      await refreshPermissionAndPush(true);
      await fetchNotifications();

      if (typeof navigator !== "undefined" && navigator.permissions?.query) {
        try {
          permStatusObj = await navigator.permissions.query({
            name: "notifications" as PermissionName,
          });
          permStatusObj.onchange = () => {
            if (!active) return;
            try {
              if (permStatusObj?.state === "denied") {
                window.sessionStorage.removeItem("ytk_push_prompt_dismissed");
              }
            } catch {
              // Ignore storage error
            }
            void refreshPermissionAndPush(true);
          };
        } catch {
          // Safari/iOS may not support navigator.permissions for notifications
        }
      }
    };
    void Promise.resolve().then(init);

    // Poll every 25s when tab is active + immediately on tab return / window focus
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchNotifications();
      }
    }, 25_000);

    const onVisibleOrFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshPermissionAndPush(true);
        void fetchNotifications();
      }
    };
    window.addEventListener("focus", onVisibleOrFocus);
    document.addEventListener("visibilitychange", onVisibleOrFocus);

    return () => {
      active = false;
      if (permStatusObj) permStatusObj.onchange = null;
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisibleOrFocus);
      document.removeEventListener("visibilitychange", onVisibleOrFocus);
    };
  }, [fetchNotifications, syncServiceWorkerAndPush]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleEnableDevicePush = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast.error("Push notifications are not supported on this browser.");
      return;
    }
    setSubscribingPush(true);
    try {
      const perm =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setBrowserPerm(perm);
      if (perm !== "granted") {
        setPushSubscribed(false);
        setOpenMenu(false);
        setShowTurnOnPopup(true);
        toast.warning(
          perm === "denied"
            ? "Notifications are turned off in your browser/device settings. Follow the steps in the popup to turn them on."
            : "Notification permission was not granted yet."
        );
        return;
      }

      const ok = await syncServiceWorkerAndPush(false);
      if (ok) {
        setShowTurnOnPopup(false);
        try {
          window.sessionStorage.removeItem("ytk_push_prompt_dismissed");
        } catch {
          // Ignore storage error
        }
        toast.success(
          "Device notifications turned ON! Task alerts will arrive even when the app is closed."
        );
      } else {
        toast.error(
          "Permission granted, but background push setup needs HTTPS or Service Worker support."
        );
      }
    } catch {
      toast.error("Unable to enable device notifications.");
    } finally {
      setSubscribingPush(false);
    }
  };

  const handleDisableDevicePush = async () => {
    setSubscribingPush(true);
    try {
      if (typeof window !== "undefined" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager?.getSubscription();
        if (sub) {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          }).catch(() => {});
          await sub.unsubscribe().catch(() => {});
        }
      }
      setPushSubscribed(false);
      setOpenMenu(false);
      setShowTurnOnPopup(true);
      toast.info("Device notifications turned off for this browser.");
    } catch {
      toast.error("Could not turn off device notifications.");
    } finally {
      setSubscribingPush(false);
    }
  };

  const handleTestPush = async () => {
    setTestingPush(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = (await res.json()) as { error?: string; sent?: number };
      if (!res.ok) {
        toast.error(data.error || "Could not send test push notification.");
        return;
      }
      toast.success("Test push notification sent to your device!");
    } catch {
      toast.error("Failed to send test push notification.");
    } finally {
      setTestingPush(false);
    }
  };

  const dismissPrompt = () => {
    setShowTurnOnPopup(false);
    try {
      window.sessionStorage.setItem("ytk_push_prompt_dismissed", "1");
    } catch {
      // Ignore storage error
    }
  };

  const acknowledgeNotification = async (
    id: string,
    navigateToTasks = false,
    taskId?: string | null
  ) => {
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    setPopupQueue((prev) => prev.filter((p) => p._id !== id));

    void fetch("/api/task-notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id }),
    });

    if (navigateToTasks) {
      setOpenMenu(false);
      const dest = taskId
        ? `/tasks?taskId=${encodeURIComponent(taskId)}`
        : "/tasks";
      router.push(dest);
    }
  };

  const markAllRead = async () => {
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setPopupQueue([]);
    void fetch("/api/task-notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
  };

  const activePopup = popupQueue[0] || null;

  const renderTypeIcon = (type: TaskNotificationDTO["type"]) => {
    if (type === "TASK_REMINDER") return <Send className="w-4 h-4 text-amber-600" />;
    if (type === "TASK_PASSED") return <ArrowRightLeft className="w-4 h-4 text-indigo-600" />;
    if (type === "TASK_UPDATED") return <Pencil className="w-4 h-4 text-sky-600" />;
    return <ClipboardCheck className="w-4 h-4 text-blue-600" />;
  };

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setOpenMenu((prev) => !prev);
            if (!openMenu) void fetchNotifications();
          }}
          aria-label="Task Notifications"
          title={
            !pushSubscribed && browserPerm !== "unsupported"
              ? "Notifications are turned off — click to turn on"
              : "Task & Device Notifications"
          }
          className={`relative flex items-center justify-center w-9 h-9 rounded-full border transition-all cursor-pointer ${
            !pushSubscribed && browserPerm === "denied"
              ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              : "border-slate-200/80 dark:border-zinc-800 bg-slate-50/80 dark:bg-[#181a20] text-slate-600 dark:text-zinc-300 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          {!pushSubscribed && browserPerm === "denied" ? (
            <BellOff className="w-4 h-4" />
          ) : (
            <Bell className="w-4 h-4" />
          )}
          {unreadCount > 0 ? (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : !pushSubscribed && browserPerm !== "unsupported" ? (
            <span
              title="Device notifications off"
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-[#111]"
            />
          ) : null}
        </button>

        {openMenu && (
          <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-96 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 shadow-xl z-50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#1a1a1a]">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-semibold">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark read
                  </button>
                )}
              </div>
            </div>

            {/* Device Push Status Strip */}
            <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-zinc-900/60 border-b border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {iosNeedsInstall ? (
                <div className="flex items-center justify-between gap-2 w-full text-amber-800 dark:text-amber-300">
                  <span className="flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5 shrink-0" />
                    <span>Notifications off (Add to Home Screen on iOS)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(false);
                      setShowTurnOnPopup(true);
                    }}
                    className="font-semibold text-blue-600 hover:underline cursor-pointer shrink-0"
                  >
                    Turn On
                  </button>
                </div>
              ) : pushSubscribed ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                    <Smartphone className="w-3.5 h-3.5" />
                    Device Push Active
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={testingPush}
                      onClick={() => void handleTestPush()}
                      className="font-semibold text-blue-600 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {testingPush ? "Sending..." : "Test Push"}
                    </button>
                    <button
                      type="button"
                      disabled={subscribingPush}
                      onClick={() => void handleDisableDevicePush()}
                      className="font-medium text-slate-500 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                    >
                      Turn Off
                    </button>
                  </div>
                </>
              ) : browserPerm === "denied" ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-rose-600 font-semibold">
                    <BellOff className="w-3.5 h-3.5 shrink-0" />
                    Notifications are Turned Off
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(false);
                      setShowTurnOnPopup(true);
                    }}
                    className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 text-[10px] font-semibold cursor-pointer shrink-0"
                  >
                    Turn On Notifications
                  </button>
                </>
              ) : browserPerm !== "unsupported" ? (
                <>
                  <span className="text-amber-700 dark:text-amber-300 font-medium inline-flex items-center gap-1.5">
                    <BellOff className="w-3.5 h-3.5 shrink-0" />
                    Notifications are Off
                  </span>
                  <button
                    type="button"
                    disabled={subscribingPush}
                    onClick={() => void handleEnableDevicePush()}
                    className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 text-[10px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {subscribingPush ? "Turning On..." : "Turn On Notifications"}
                  </button>
                </>
              ) : (
                <span className="text-slate-500">In-app task alerts active</span>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
              {notifications.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-slate-500">
                  No task notifications yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n._id}
                    className={`w-full px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors ${
                      !n.isRead ? "bg-blue-50/40 dark:bg-blue-950/20" : ""
                    }`}
                  >
                    <div className="mt-0.5 w-8 h-8 rounded-lg bg-slate-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                      {renderTypeIcon(n.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {n.title}
                        </p>
                        {!n.isRead && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-snug">
                        {n.message}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRelative(n.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void acknowledgeNotification(n._id, true, n.taskId)
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 text-[10px] font-semibold transition cursor-pointer shrink-0"
                        >
                          Show Task
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Popup Notifying User When Device Notifications Are Turned Off */}
      <Dialog
        open={!activePopup && showTurnOnPopup && !pushSubscribed}
        onOpenChange={(open) => {
          if (!open) dismissPrompt();
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl p-5 sm:p-6">
          <DialogHeader>
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                  browserPerm === "denied"
                    ? "bg-rose-50 border-rose-200 text-rose-600"
                    : "bg-amber-50 border-amber-200 text-amber-600"
                }`}
              >
                <BellOff className="w-5 h-5" />
              </div>
              <div className="space-y-1 text-left">
                <DialogTitle className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                  {iosNeedsInstall
                    ? "Turn On iPhone / iPad Notifications"
                    : browserPerm === "denied"
                    ? "Notifications Are Turned Off"
                    : "Turn On Device Task Notifications"}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  {iosNeedsInstall
                    ? "You won't receive background task alerts in Safari until YTK Portal is added to your Home Screen."
                    : browserPerm === "denied"
                    ? "You turned off or blocked notifications on this device. Turn them back on to receive assigned tasks and Admin reminders even when the app is closed."
                    : "Device notifications are currently turned off. Turn them on to receive instant task and reminder alerts right in your phone notification panel."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {iosNeedsInstall ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <Share className="w-3.5 h-3.5" /> How to Turn On iOS Notifications:
              </p>
              <p className="text-[11px] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Select <strong>Add to Home Screen</strong>.<br />
                3. Open YTK Portal from your Home Screen and tap <strong>Turn On Notifications</strong>.
              </p>
            </div>
          ) : browserPerm === "denied" ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/30 p-3 text-xs text-rose-900 dark:text-rose-200 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                How to Turn Notifications Back On:
              </p>
              <p className="text-[11px] leading-relaxed">
                {isIosDevice
                  ? "Open Phone Settings → Notifications → YTK Portal → turn ON Allow Notifications, then tap Check & Turn On below."
                  : "Tap the Tune / Lock icon next to the website URL → Permissions → Notifications → set to Allow, then click Check & Turn On below."}
              </p>
            </div>
          ) : null}

          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={dismissPrompt}
              className="rounded-xl text-xs cursor-pointer"
            >
              Later
            </Button>
            {!iosNeedsInstall && (
              <Button
                type="button"
                disabled={subscribingPush}
                onClick={() => void handleEnableDevicePush()}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer inline-flex items-center gap-1.5"
              >
                {subscribingPush ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BellRing className="w-3.5 h-3.5" />
                )}
                {browserPerm === "denied"
                  ? subscribingPush
                    ? "Checking..."
                    : "Check & Turn On Notifications"
                  : subscribingPush
                  ? "Turning On..."
                  : "Turn On Notifications"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Prominent Popup Modal for Unread Task Notifications / Reminders */}
      <Dialog
        open={Boolean(activePopup)}
        onOpenChange={(open) => {
          if (!open && activePopup) {
            void acknowledgeNotification(activePopup._id, false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl p-5 sm:p-6">
          <DialogHeader>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                {activePopup && renderTypeIcon(activePopup.type)}
              </div>
              <div className="space-y-1 text-left">
                <DialogTitle className="text-base font-semibold text-slate-900">
                  {activePopup?.title || "Task Notification"}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-600 leading-relaxed">
                  {activePopup?.message}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {activePopup && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                {activePopup.frequency === "DAILY"
                  ? "Daily Recurring Task"
                  : activePopup.frequency === "WEEKLY"
                  ? "Weekly Recurring Task"
                  : "One-Time Task"}
              </span>
              {activePopup.eventName && (
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                  Event: {activePopup.eventName}
                </span>
              )}
              {popupQueue.length > 1 && (
                <span className="text-slate-500 ml-auto">
                  +{popupQueue.length - 1} more alert(s)
                </span>
              )}
            </div>
          )}

          {!pushSubscribed && browserPerm !== "unsupported" && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-amber-900 font-medium inline-flex items-center gap-1.5">
                <BellOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                Device notifications are off
              </span>
              <button
                type="button"
                disabled={subscribingPush}
                onClick={() => void handleEnableDevicePush()}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 text-[10px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
              >
                {subscribingPush ? "Turning On..." : "Turn On Notifications"}
              </button>
            </div>
          )}

          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                activePopup && void acknowledgeNotification(activePopup._id, false)
              }
              className="rounded-xl text-xs cursor-pointer"
            >
              Got It
            </Button>
            <Button
              type="button"
              onClick={() =>
                activePopup &&
                void acknowledgeNotification(activePopup._id, true, activePopup.taskId)
              }
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
            >
              Show Task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
