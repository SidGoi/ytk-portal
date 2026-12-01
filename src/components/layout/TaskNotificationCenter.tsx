"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bell,
  BellRing,
  CheckCheck,
  Clock,
  Send,
  ArrowRightLeft,
  ClipboardCheck,
  Pencil,
  Smartphone,
  Share,
  X,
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
  const [showPermissionPrompt, setShowPermissionPrompt] = useState(false);
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);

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
    const init = async () => {
      if (!active || typeof window === "undefined") return;

      const ua = navigator.userAgent || "";
      const isIos = /iphone|ipad|ipod/i.test(ua);
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as { standalone?: boolean }).standalone);
      const dismissedPrompt =
        window.sessionStorage.getItem("ytk_push_prompt_dismissed") === "1";

      if (isIos && !isStandalone) {
        setIosNeedsInstall(true);
        if (!dismissedPrompt) setShowPermissionPrompt(true);
      } else if ("Notification" in window) {
        setBrowserPerm(Notification.permission);
        if (Notification.permission === "granted") {
          await syncServiceWorkerAndPush(true);
        } else if (Notification.permission === "default" && !dismissedPrompt) {
          setShowPermissionPrompt(true);
        }
      } else {
        setBrowserPerm("unsupported");
      }

      await fetchNotifications();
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
        void fetchNotifications();
      }
    };
    window.addEventListener("focus", onVisibleOrFocus);
    document.addEventListener("visibilitychange", onVisibleOrFocus);

    return () => {
      active = false;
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
      const perm = await Notification.requestPermission();
      setBrowserPerm(perm);
      if (perm !== "granted") {
        toast.error(
          perm === "denied"
            ? "Notifications were blocked. Enable notifications in browser/site settings."
            : "Notification permission was not granted."
        );
        return;
      }

      const ok = await syncServiceWorkerAndPush(false);
      if (ok) {
        setShowPermissionPrompt(false);
        toast.success("Device push notifications enabled! Alerts will arrive even when the app is closed.");
      } else {
        toast.error("Permission granted, but background push setup needs HTTPS or Service Worker support.");
      }
    } catch {
      toast.error("Unable to enable device notifications.");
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
    setShowPermissionPrompt(false);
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
          title="Task & Device Notifications"
          className="relative flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#161616] text-slate-600 dark:text-zinc-300 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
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
            <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-zinc-900/60 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-[11px]">
              {iosNeedsInstall ? (
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                  <Share className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    iOS Push: Tap <strong>Share → Add to Home Screen</strong>, then reopen app.
                  </span>
                </div>
              ) : pushSubscribed ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                    <Smartphone className="w-3.5 h-3.5" />
                    Device Push Active
                  </span>
                  <button
                    type="button"
                    disabled={testingPush}
                    onClick={() => void handleTestPush()}
                    className="font-semibold text-blue-600 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {testingPush ? "Sending..." : "Test Push"}
                  </button>
                </>
              ) : browserPerm === "denied" ? (
                <span className="text-rose-600 font-medium">
                  Blocked in device browser settings
                </span>
              ) : browserPerm !== "unsupported" ? (
                <>
                  <span className="text-slate-600 dark:text-zinc-300">
                    Get alerts even when app is closed
                  </span>
                  <button
                    type="button"
                    disabled={subscribingPush}
                    onClick={() => void handleEnableDevicePush()}
                    className="font-semibold text-blue-600 hover:underline cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {subscribingPush ? "Enabling..." : "Enable Push"}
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

      {/* Floating Mobile/Desktop Device Notification Permission Prompt */}
      {showPermissionPrompt && !pushSubscribed && (
        <div className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:right-5 sm:max-w-sm z-40 rounded-2xl bg-white dark:bg-[#161616] border border-blue-200 dark:border-zinc-700 shadow-2xl p-4 space-y-2.5 print:hidden">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  {iosNeedsInstall
                    ? "Enable iPhone / iPad Push Alerts"
                    : "Turn On Device Task Notifications"}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-snug">
                  {iosNeedsInstall
                    ? "Tap Share → Add to Home Screen in Safari, then open YTK Portal from your Home Screen to get notifications even when closed."
                    : "Receive assigned tasks and reminders right in your Android, iOS, or Desktop notification panel even when the web app is closed."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissPrompt}
              aria-label="Dismiss notification prompt"
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {!iosNeedsInstall && (
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={dismissPrompt}
                className="h-8 rounded-xl text-[11px] cursor-pointer"
              >
                Later
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={subscribingPush}
                onClick={() => void handleEnableDevicePush()}
                className="h-8 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] cursor-pointer"
              >
                {subscribingPush ? "Allowing..." : "Allow Notifications"}
              </Button>
            </div>
          )}
        </div>
      )}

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
