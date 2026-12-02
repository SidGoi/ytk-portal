"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  CheckSquare,
  Check,
  Clock,
  CalendarDays,
  Repeat,
  AlertTriangle,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  ArrowUpRight,
  StickyNote,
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
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/AppSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskListSkeleton } from "@/components/ui/PageSkeletons";
import type { AssignedTaskDTO } from "@/lib/taskHelpers";
import { formatRefreshTimeISTLabel } from "@/lib/taskTime";

function formatIstDateTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

export function MyTasksWorkspace({
  viewerName,
  canEditTasks,
  canAssignTasks,
}: {
  viewerName: string;
  canEditTasks: boolean;
  canAssignTasks: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTaskId = searchParams.get("taskId");

  const [tasks, setTasks] = useState<AssignedTaskDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [dailyKey, setDailyKey] = useState("");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "PENDING" | "COMPLETED">("ALL");
  const [filterType, setFilterType] = useState<"ALL" | "TASK" | "EVENT_BASED">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [swFocusedTaskId, setSwFocusedTaskId] = useState<string | null>(null);
  const [dismissedTaskId, setDismissedTaskId] = useState<string | null>(null);

  const activeFocusTaskId =
    swFocusedTaskId ||
    (urlTaskId && dismissedTaskId !== urlTaskId ? urlTaskId : null);
  const focusedTask = activeFocusTaskId
    ? tasks.find((t) => t._id === activeFocusTaskId) || null
    : null;

  const closeFocusedTask = useCallback(() => {
    setSwFocusedTaskId(null);
    if (urlTaskId) {
      setDismissedTaskId(urlTaskId);
      router.replace("/tasks", { scroll: false });
    }
  }, [router, urlTaskId]);

  const loadTasks = useCallback(async () => {
    try {
      const res = await fetch("/api/tasks", { cache: "no-store" });
      if (!res.ok) {
        toast.error("Unable to load your tasks.");
        return;
      }
      const data = (await res.json()) as {
        tasks?: AssignedTaskDTO[];
        rollover?: { dailyKey?: string };
      };
      setTasks(data.tasks || []);
      setDailyKey(data.rollover?.dailyKey || "");
      setNowTs(Date.now());
    } catch {
      toast.error("Network error loading tasks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadTasks();
    });

    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; taskId?: string | null } | undefined;
      if (data?.type === "YTK_SHOW_TASK") {
        setSwFocusedTaskId(data.taskId || null);
        setDismissedTaskId(null);
        void loadTasks();
      }
    };

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage);
    }

    return () => {
      active = false;
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      }
    };
  }, [loadTasks]);

  useEffect(() => {
    if (!urlTaskId && dismissedTaskId) {
      void Promise.resolve().then(() => setDismissedTaskId(null));
    }
  }, [urlTaskId, dismissedTaskId]);

  useEffect(() => {
    if (!activeFocusTaskId) return;
    void Promise.resolve().then(() => {
      setFilterStatus("ALL");
      setFilterType("ALL");
      setSearchQuery("");
      const el = document.getElementById(`task-card-${activeFocusTaskId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [activeFocusTaskId, tasks.length]);

  const handleToggleComplete = async (task: AssignedTaskDTO) => {
    if (!canEditTasks) return;
    const nextStatus = task.status === "COMPLETED" ? "PENDING" : "COMPLETED";
    const optimisticIso = nextStatus === "COMPLETED" ? new Date().toISOString() : null;

    setTasks((prev) =>
      prev.map((t) =>
        t._id === task._id
          ? { ...t, status: nextStatus, completedAt: optimisticIso }
          : t
      )
    );

    try {
      const res = await fetch(`/api/tasks/${task._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "TOGGLE_STATUS", status: nextStatus }),
      });
      const data = (await res.json()) as { task?: AssignedTaskDTO; error?: string };
      if (!res.ok || !data.task) {
        toast.error(data.error || "Failed to update task.");
        void loadTasks();
        return;
      }
      setTasks((prev) =>
        prev.map((t) => (t._id === task._id ? data.task! : t))
      );
      toast.success(
        nextStatus === "COMPLETED"
          ? "Task marked completed!"
          : "Task moved back to pending."
      );
    } catch {
      toast.error("Network error updating task.");
      void loadTasks();
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const visibleTasks = tasks.filter((t) => {
    if (filterStatus !== "ALL" && t.status !== filterStatus) return false;
    if (filterType !== "ALL" && t.taskType !== filterType) return false;
    if (
      q &&
      !t.description.toLowerCase().includes(q) &&
      !t.eventName.toLowerCase().includes(q) &&
      !t.note.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const pendingCount = tasks.filter((t) => t.status === "PENDING").length;
  const completedCount = tasks.filter((t) => t.status === "COMPLETED").length;
  const missedTotal = tasks.reduce((acc, t) => acc + t.missedDates.length, 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-semibold text-slate-900">My Task List</h1>
            {dailyKey && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                <Clock className="w-3 h-3 text-blue-600" />
                Cycle {dailyKey} · Auto-Refresh Active
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Assigned To-Do checklist for <span className="font-medium text-slate-700">{viewerName}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadTasks()}
            className="h-8 text-xs rounded-xl cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Refresh
          </Button>
          {canAssignTasks && (
            <Link href="/tasks/assign">
              <Button size="sm" className="h-8 text-xs rounded-xl cursor-pointer">
                <ClipboardList className="w-3.5 h-3.5 mr-1.5" />
                Open Assign Task
                <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
          <p className="text-[11px] text-slate-500">Total Assigned</p>
          {loading && tasks.length === 0 ? (
            <Skeleton className="h-7 w-12 mt-1 rounded-md bg-slate-200/80" />
          ) : (
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{tasks.length}</p>
          )}
        </div>
        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4">
          <p className="text-[11px] text-amber-800">To Do (Pending)</p>
          {loading && tasks.length === 0 ? (
            <Skeleton className="h-7 w-12 mt-1 rounded-md bg-amber-200/70" />
          ) : (
            <p className="text-2xl font-bold text-amber-800 mt-0.5">{pendingCount}</p>
          )}
        </div>
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4">
          <p className="text-[11px] text-emerald-700">Completed</p>
          {loading && tasks.length === 0 ? (
            <Skeleton className="h-7 w-12 mt-1 rounded-md bg-emerald-200/70" />
          ) : (
            <p className="text-2xl font-bold text-emerald-700 mt-0.5">{completedCount}</p>
          )}
        </div>
        <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-4">
          <p className="text-[11px] text-rose-700">Missed Routine Dates</p>
          {loading && tasks.length === 0 ? (
            <Skeleton className="h-7 w-12 mt-1 rounded-md bg-rose-200/70" />
          ) : (
            <p className="text-2xl font-bold text-rose-700 mt-0.5">{missedTotal}</p>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks, event name, or notes..."
            className="h-9 pl-8 text-xs rounded-xl"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
            {(
              [
                { key: "ALL", label: "All" },
                { key: "PENDING", label: "Pending" },
                { key: "COMPLETED", label: "Completed" },
              ] as const
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setFilterStatus(s.key)}
                className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                  filterStatus === s.key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <AppSelect
            value={filterType}
            onValueChange={(v) =>
              setFilterType((v as "ALL" | "TASK" | "EVENT_BASED") || "ALL")
            }
            aria-label="Filter by task type"
            className="h-8 rounded-xl border-slate-200 text-xs font-medium text-slate-700"
            options={[
              { value: "ALL", label: "All Types" },
              { value: "TASK", label: "Routine / General Task" },
              { value: "EVENT_BASED", label: "Event Based Task" },
            ]}
          />
        </div>
      </div>

      {/* To-Do List */}
      <div className="space-y-3">
        {loading ? (
          <TaskListSkeleton count={4} showCheckbox />
        ) : visibleTasks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-12 text-center space-y-2">
            <CheckSquare className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              No tasks match your current filter
            </p>
            <p className="text-xs text-slate-500">
              Tasks assigned to you by Super Admin will appear here automatically.
            </p>
          </div>
        ) : (
          visibleTasks.map((task) => {
            const isCompleted = task.status === "COMPLETED";
            const isOverdue =
              !isCompleted &&
              task.hasDeadline &&
              Boolean(task.deadlineAt) &&
              new Date(task.deadlineAt as string).getTime() < nowTs;
            const showHist = Boolean(expandedHistory[task._id]);

            const isHighlighted = activeFocusTaskId === task._id;

            return (
              <div
                id={`task-card-${task._id}`}
                key={task._id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-xs transition-all space-y-3 ${
                  isHighlighted
                    ? "ring-2 ring-blue-500 border-blue-400 bg-blue-50/25"
                    : isCompleted
                    ? "border-emerald-200/80 bg-emerald-50/15"
                    : isOverdue
                    ? "border-rose-200 bg-rose-50/20"
                    : "border-slate-200/80 hover:border-blue-300"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <button
                    type="button"
                    disabled={!canEditTasks}
                    onClick={() => void handleToggleComplete(task)}
                    aria-label={`Mark "${task.description}" ${
                      isCompleted ? "pending" : "completed"
                    }`}
                    className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                      isCompleted
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-slate-300 bg-white hover:border-blue-600"
                    } ${canEditTasks ? "cursor-pointer" : "opacity-50 cursor-not-allowed"}`}
                  >
                    {isCompleted && <Check className="w-4 h-4 stroke-[2.5]" />}
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p
                        className={`text-sm sm:text-[15px] font-semibold leading-snug ${
                          isCompleted
                            ? "line-through text-slate-400"
                            : "text-slate-900"
                        }`}
                      >
                        {task.description}
                      </p>

                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          isCompleted
                            ? "bg-emerald-100 text-emerald-800"
                            : isOverdue
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {isCompleted
                          ? `Completed${
                              task.completedAt
                                ? ` · ${formatIstDateTime(task.completedAt)}`
                                : ""
                            }`
                          : isOverdue
                          ? "Overdue · Pending"
                          : "Pending"}
                      </span>
                    </div>

                    {/* Metadata badges */}
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {task.taskType === "EVENT_BASED" && task.eventName && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-semibold">
                          <CalendarDays className="w-3 h-3" />
                          Event: {task.eventName}
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg font-medium ${
                          task.frequency === "DAILY"
                            ? "bg-blue-50 text-blue-700"
                            : task.frequency === "WEEKLY"
                            ? "bg-violet-50 text-violet-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        <Repeat className="w-3 h-3" />
                        {task.frequency === "DAILY"
                          ? `Daily (Refreshes ${formatRefreshTimeISTLabel(task.refreshTimeIST)})`
                          : task.frequency === "WEEKLY"
                          ? `Weekly (Refreshes Mon ${formatRefreshTimeISTLabel(task.refreshTimeIST)})`
                          : "One-Time Task"}
                      </span>

                      {task.hasDeadline && task.deadlineAt && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg font-medium ${
                            isOverdue
                              ? "bg-rose-100 text-rose-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          Deadline: {formatIstDateTime(task.deadlineAt)}
                        </span>
                      )}

                      <span className="text-slate-500">
                        Assigned by{" "}
                        <span className="font-medium text-slate-700">
                          {task.assignedByName}
                        </span>
                      </span>
                    </div>

                    {task.note && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 text-xs text-slate-700 flex items-start gap-2">
                        <StickyNote className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>{task.note}</span>
                      </div>
                    )}

                    {/* Missed Dates Alert + Expandable Cycle History */}
                    {(task.missedDates.length > 0 || task.recentLogs.length > 0) && (
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
                        {task.missedDates.length > 0 ? (
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>
                              Date Task Not Completed:{" "}
                              {task.missedDates
                                .slice(0, 3)
                                .map((m) => m.cycleDateLabel)
                                .join(", ")}
                              {task.missedDates.length > 3
                                ? ` +${task.missedDates.length - 3} more`
                                : ""}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-emerald-700 font-medium">
                            All recorded routine cycles completed on time
                          </span>
                        )}

                        {task.recentLogs.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHistory((prev) => ({
                                ...prev,
                                [task._id]: !prev[task._id],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                          >
                            Cycle History ({task.recentLogs.length})
                            {showHist ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    {showHist && task.recentLogs.length > 0 && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {task.recentLogs.map((log) => (
                          <div
                            key={log.cycleKey}
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] border flex items-center justify-between gap-2 ${
                              log.status === "COMPLETED"
                                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                : "bg-rose-50 border-rose-200 text-rose-800"
                            }`}
                          >
                            <span className="font-semibold">{log.cycleDateLabel}</span>
                            <span>
                              {log.status === "COMPLETED"
                                ? "Completed"
                                : "Not Completed"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Deep-Link Focused Task Dialog (opened via Notification "Show Task" button) */}
      <Dialog
        open={Boolean(focusedTask)}
        onOpenChange={(open) => {
          if (!open) closeFocusedTask();
        }}
      >
        <DialogContent className="sm:max-w-lg rounded-2xl p-5 sm:p-6">
          {focusedTask && (() => {
            const focusedCompleted = focusedTask.status === "COMPLETED";
            const focusedOverdue =
              !focusedCompleted &&
              focusedTask.hasDeadline &&
              Boolean(focusedTask.deadlineAt) &&
              new Date(focusedTask.deadlineAt as string).getTime() < nowTs;

            return (
              <>
                <DialogHeader>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        focusedCompleted
                          ? "bg-emerald-100 text-emerald-800"
                          : focusedOverdue
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {focusedCompleted
                        ? "Completed"
                        : focusedOverdue
                        ? "Overdue · Pending"
                        : "Pending Task"}
                    </span>
                    {focusedTask.taskType === "EVENT_BASED" && focusedTask.eventName && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                        <CalendarDays className="w-3 h-3" />
                        Event: {focusedTask.eventName}
                      </span>
                    )}
                  </div>
                  <DialogTitle className="text-base font-semibold text-slate-900 leading-snug text-left">
                    {focusedTask.description}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 text-left">
                    Assigned by {focusedTask.assignedByName} ·{" "}
                    {focusedTask.frequency === "DAILY"
                      ? `Daily (Refreshes ${formatRefreshTimeISTLabel(focusedTask.refreshTimeIST)})`
                      : focusedTask.frequency === "WEEKLY"
                      ? `Weekly (Refreshes Mon ${formatRefreshTimeISTLabel(focusedTask.refreshTimeIST)})`
                      : "One-Time Task"}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-2.5 text-xs">
                  {focusedTask.hasDeadline && focusedTask.deadlineAt && (
                    <div
                      className={`rounded-xl px-3 py-2 flex items-center gap-2 font-medium ${
                        focusedOverdue
                          ? "bg-rose-50 border border-rose-200 text-rose-800"
                          : "bg-slate-50 border border-slate-200 text-slate-700"
                      }`}
                    >
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>
                        Deadline: {formatIstDateTime(focusedTask.deadlineAt)}
                      </span>
                    </div>
                  )}

                  {focusedTask.note && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-slate-700 flex items-start gap-2">
                      <StickyNote className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <span>{focusedTask.note}</span>
                    </div>
                  )}

                  {focusedTask.missedDates.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-medium text-amber-800 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Date Task Not Completed:{" "}
                        {focusedTask.missedDates
                          .slice(0, 3)
                          .map((m) => m.cycleDateLabel)
                          .join(", ")}
                      </span>
                    </div>
                  )}
                </div>

                <DialogFooter className="gap-2 sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={closeFocusedTask}
                    className="rounded-xl text-xs cursor-pointer"
                  >
                    View in List
                  </Button>
                  {canEditTasks && (
                    <Button
                      type="button"
                      onClick={() => void handleToggleComplete(focusedTask)}
                      className={`rounded-xl text-xs text-white cursor-pointer ${
                        focusedCompleted
                          ? "bg-amber-600 hover:bg-amber-700"
                          : "bg-emerald-600 hover:bg-emerald-700"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 mr-1.5" />
                      {focusedCompleted ? "Move Back to Pending" : "Mark Completed"}
                    </Button>
                  )}
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
