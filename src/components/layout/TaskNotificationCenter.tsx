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
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | "unsupported">(
    "default"
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const seenPopupIdsRef = useRef<Set<string>>(new Set());
  const firstFetchDoneRef = useRef(false);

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
            if (
              typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission === "granted"
            ) {
              try {
                new Notification(item.title, { body: item.message });
              } catch {
                // Ignore Notification restriction inside embedded webviews
              }
            }
          }
        }
        // Popup the unread task notification(s) visibly so the user notices immediately
        setPopupQueue((prev) => {
          const existingIds = new Set(prev.map((p) => p._id));
          return [...prev, ...unreadUnpopped.filter((u) => !existingIds.has(u._id))];
        });
      }

      firstFetchDoneRef.current = true;
    } catch {
      // Silently ignore transient polling failures
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!active) return;
      if (typeof window !== "undefined" && "Notification" in window) {
        setBrowserPerm(Notification.permission);
      } else {
        setBrowserPerm("unsupported");
      }
      await fetchNotifications();
    };
    void Promise.resolve().then(init);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchNotifications();
      }
    }, 12_000);

    const onFocus = () => {
      void fetchNotifications();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const acknowledgeNotification = async (id: string, navigateToTasks = false) => {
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
      router.push("/tasks");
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

  const requestDesktopAlerts = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserPerm(perm);
      if (perm === "granted") toast.success("Desktop task alerts enabled.");
    } catch {
      toast.error("Unable to enable desktop notifications.");
    }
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
          title="Task Notifications"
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
          <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#141414] border border-slate-200 dark:border-zinc-800 shadow-xl z-50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#1a1a1a]">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  Task Notifications
                </span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-semibold">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {browserPerm === "default" && (
                  <button
                    type="button"
                    onClick={() => void requestDesktopAlerts()}
                    className="text-[11px] font-medium text-indigo-600 hover:underline cursor-pointer"
                  >
                    Desktop Alerts
                  </button>
                )}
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

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
              {notifications.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-slate-500">
                  No task notifications yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n._id}
                    type="button"
                    onClick={() => void acknowledgeNotification(n._id, true)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors cursor-pointer ${
                      !n.isRead ? "bg-blue-50/40 dark:bg-blue-950/20" : ""
                    }`}
                  >
                    <div className="mt-0.5 w-8 h-8 rounded-lg bg-slate-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                      {renderTypeIcon(n.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                        {n.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-snug">
                        {n.message}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatRelative(n.createdAt)}
                      </p>
                    </div>
                    {!n.isRead && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Prominent Popup Modal for Unread Task Notifications / Reminders */}
      <Dialog
        open={Boolean(activePopup)}
        onOpenChange={(open) => {
          if (!open && activePopup) {
            void acknowledgeNotification(activePopup._id, false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                {activePopup && renderTypeIcon(activePopup.type)}
              </div>
              <div className="space-y-1">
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
                  ? "Daily Task (4 AM Refresh)"
                  : activePopup.frequency === "WEEKLY"
                  ? "Weekly Task"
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
                activePopup && void acknowledgeNotification(activePopup._id, true)
              }
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
            >
              Open My Tasks
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
