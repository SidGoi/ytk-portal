"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ClipboardList,
  CalendarDays,
  Repeat,
  Clock,
  Send,
  Pencil,
  Trash2,
  ArrowRightLeft,
  Plus,
  Search,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  StickyNote,
  CheckCircle2,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/AppSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskListSkeleton } from "@/components/ui/PageSkeletons";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AssignedTaskDTO, PortalUserOption } from "@/lib/taskHelpers";
import {
  DEFAULT_REFRESH_TIME_IST,
  formatRefreshTimeISTLabel,
  normalizeRefreshTimeIST,
} from "@/lib/taskTime";

interface MasterOption {
  _id: string;
  name: string;
}

function TaskDescriptionField({
  options,
  value,
  onChange,
  onOptionAdded,
  required = true,
}: {
  options: MasterOption[];
  value: string;
  onChange: (nextVal: string) => void;
  onOptionAdded: (item: MasterOption) => void;
  required?: boolean;
}) {
  const [saveTrigger, setSaveTrigger] = useState<{
    nonce: number;
    text: string;
  } | null>(null);

  const normalized = value.trim().toLowerCase();
  const matchedOption = normalized
    ? options.find((o) => o.name.trim().toLowerCase() === normalized)
    : undefined;
  const isTemporaryCustom = Boolean(value.trim() && !matchedOption);

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">
          Task Description <span className="text-rose-500">*</span>
        </span>
        {matchedOption ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
            Saved in Master Data
          </span>
        ) : isTemporaryCustom ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
            Temporary · Not Saved in Master Data
          </span>
        ) : (
          <span className="text-[10px] text-slate-500">
            Select template or type temporary task below
          </span>
        )}
      </div>

      <SmartDropdown
        label="Master Data Templates (Optional)"
        placeholderText="Search Master Data or type a temporary task..."
        category="TASK_DESCRIPTION"
        options={options}
        value={matchedOption?._id || ""}
        onChange={(id) => {
          if (!id) {
            if (matchedOption) onChange("");
            return;
          }
          const picked = options.find((o) => o._id === id);
          if (picked) onChange(picked.name);
        }}
        onUseTemporary={(rawText) => onChange(rawText)}
        onOptionAdded={(item) => {
          onOptionAdded(item);
          onChange(item.name);
        }}
        externalAddTrigger={saveTrigger}
      />

      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[11px] font-medium text-slate-600 block">
            Task Text (Temporary or from Master Data)
          </label>
          {isTemporaryCustom && (
            <button
              type="button"
              onClick={() =>
                setSaveTrigger((prev) => ({
                  nonce: (prev?.nonce || 0) + 1,
                  text: value.trim(),
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 cursor-pointer transition"
            >
              <Plus className="w-3 h-3" />
              Save to Master Data
            </button>
          )}
        </div>
        <textarea
          required={required}
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type any task temporarily (will NOT be stored in Master Data unless you click Save to Master Data)"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
      </div>
    </div>
  );
}

function formatIstDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function splitIstDateAndTime(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", time: "" };
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";
  const hh = get("hour") === "24" ? "00" : get("hour");
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${hh}:${get("minute")}`,
  };
}

export function AssignTaskWorkspace() {
  const [tasks, setTasks] = useState<AssignedTaskDTO[]>([]);
  const [users, setUsers] = useState<PortalUserOption[]>([]);
  const [events, setEvents] = useState<MasterOption[]>([]);
  const [taskDescriptions, setTaskDescriptions] = useState<MasterOption[]>([]);
  const [dailyKey, setDailyKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [activeView, setActiveView] = useState<"list" | "assign">("list");

  // Assign Task Form state
  const [taskType, setTaskType] = useState<"TASK" | "EVENT_BASED">("TASK");
  const [eventId, setEventId] = useState("");
  const [frequency, setFrequency] = useState<"ONE_TIME" | "DAILY" | "WEEKLY">("ONE_TIME");
  const [refreshTimeIST, setRefreshTimeIST] = useState(DEFAULT_REFRESH_TIME_IST);
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [hasDeadline, setHasDeadline] = useState(false);
  const [deadlineDate, setDeadlineDate] = useState("");
  const [deadlineTime, setDeadlineTime] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Filters & history expand state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"ALL" | "TASK" | "EVENT_BASED">("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "PENDING" | "COMPLETED">("ALL");
  const [filterUserId, setFilterUserId] = useState("ALL");
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [remindingId, setRemindingId] = useState<string | null>(null);

  // Edit Dialog state
  const [editTarget, setEditTarget] = useState<AssignedTaskDTO | null>(null);
  const [editType, setEditType] = useState<"TASK" | "EVENT_BASED">("TASK");
  const [editEventId, setEditEventId] = useState("");
  const [editFrequency, setEditFrequency] = useState<"ONE_TIME" | "DAILY" | "WEEKLY">(
    "ONE_TIME"
  );
  const [editRefreshTimeIST, setEditRefreshTimeIST] = useState(DEFAULT_REFRESH_TIME_IST);
  const [editDescription, setEditDescription] = useState("");
  const [editAssignedTo, setEditAssignedTo] = useState("");
  const [editHasDeadline, setEditHasDeadline] = useState(false);
  const [editDeadlineDate, setEditDeadlineDate] = useState("");
  const [editDeadlineTime, setEditDeadlineTime] = useState("");
  const [editNote, setEditNote] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Pass Task Dialog state
  const [passTarget, setPassTarget] = useState<AssignedTaskDTO | null>(null);
  const [passToUserId, setPassToUserId] = useState("");
  const [passNote, setPassNote] = useState("");
  const [passing, setPassing] = useState(false);

  // Delete Confirm state
  const [deleteTarget, setDeleteTarget] = useState<AssignedTaskDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const res = await fetch("/api/tasks/assign", { cache: "no-store" });
      if (!res.ok) {
        toast.error("Failed to load Assign Task workspace.");
        return;
      }
      const data = (await res.json()) as {
        rollover?: { dailyKey?: string };
        tasks?: AssignedTaskDTO[];
        users?: PortalUserOption[];
        events?: MasterOption[];
        taskDescriptions?: MasterOption[];
      };
      setTasks(data.tasks || []);
      setUsers(data.users || []);
      setEvents(data.events || []);
      setTaskDescriptions(data.taskDescriptions || []);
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
      if (active) void loadWorkspace();
    });
    return () => {
      active = false;
    };
  }, [loadWorkspace]);

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (taskType === "EVENT_BASED" && !eventId) {
      toast.error("Please select or add an Event from Master Data.");
      return;
    }
    if (!description.trim()) {
      toast.error("Please enter the Task Description.");
      return;
    }
    if (!assignedTo) {
      toast.error("Please select a User to assign this task.");
      return;
    }
    if (hasDeadline && !deadlineDate) {
      toast.error("Please select the Deadline Date.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/tasks/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskType,
          eventId: taskType === "EVENT_BASED" ? eventId : null,
          frequency,
          refreshTimeIST: frequency === "ONE_TIME" ? DEFAULT_REFRESH_TIME_IST : refreshTimeIST,
          description: description.trim(),
          assignedTo,
          hasDeadline,
          deadlineDate: hasDeadline ? deadlineDate : null,
          deadlineTime: hasDeadline ? deadlineTime : null,
          note: note.trim(),
        }),
      });
      const data = (await res.json()) as {
        task?: AssignedTaskDTO;
        assignedCount?: number;
        allUsers?: boolean;
        error?: string;
      };
      if (!res.ok || !data.task) {
        toast.error(data.error || "Failed to assign task.");
        return;
      }
      toast.success(
        data.allUsers
          ? `Task assigned to all ${data.assignedCount || users.length} active users!`
          : "Task assigned and popup notification sent!"
      );
      setDescription("");
      setNote("");
      setHasDeadline(false);
      setDeadlineDate("");
      setDeadlineTime("");
      setRefreshTimeIST(DEFAULT_REFRESH_TIME_IST);
      await loadWorkspace();
      setActiveView("list");
    } catch {
      toast.error("Network error assigning task.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemind = async (task: AssignedTaskDTO) => {
    setRemindingId(task._id);
    try {
      const res = await fetch(`/api/tasks/${task._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "REMIND" }),
      });
      const data = (await res.json()) as { task?: AssignedTaskDTO; error?: string };
      if (!res.ok || !data.task) {
        toast.error(data.error || "Failed to send reminder.");
        return;
      }
      setTasks((prev) => prev.map((t) => (t._id === task._id ? data.task! : t)));
      toast.success(`Reminder notification sent to ${task.assignedToName}!`);
    } catch {
      toast.error("Network error sending reminder.");
    } finally {
      setRemindingId(null);
    }
  };

  const openEditModal = (task: AssignedTaskDTO) => {
    const dt = splitIstDateAndTime(task.deadlineAt);
    setEditTarget(task);
    setEditType(task.taskType);
    setEditEventId(task.eventId || "");
    setEditFrequency(task.frequency);
    setEditRefreshTimeIST(normalizeRefreshTimeIST(task.refreshTimeIST));
    setEditDescription(task.description);
    setEditAssignedTo(task.assignedToId);
    setEditHasDeadline(Boolean(task.hasDeadline));
    setEditDeadlineDate(dt.date);
    setEditDeadlineTime(dt.time);
    setEditNote(task.note || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || savingEdit) return;
    if (editType === "EVENT_BASED" && !editEventId) {
      toast.error("Please select an Event from Master Data.");
      return;
    }
    if (!editDescription.trim()) {
      toast.error("Task Description is required.");
      return;
    }
    if (editHasDeadline && !editDeadlineDate) {
      toast.error("Please select a Deadline Date.");
      return;
    }

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/tasks/${editTarget._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "EDIT",
          taskType: editType,
          eventId: editType === "EVENT_BASED" ? editEventId : null,
          frequency: editFrequency,
          refreshTimeIST:
            editFrequency === "ONE_TIME"
              ? DEFAULT_REFRESH_TIME_IST
              : editRefreshTimeIST,
          description: editDescription.trim(),
          assignedTo: editAssignedTo,
          hasDeadline: editHasDeadline,
          deadlineDate: editHasDeadline ? editDeadlineDate : null,
          deadlineTime: editHasDeadline ? editDeadlineTime : null,
          note: editNote.trim(),
        }),
      });
      const data = (await res.json()) as { task?: AssignedTaskDTO; error?: string };
      if (!res.ok || !data.task) {
        toast.error(data.error || "Failed to update task.");
        return;
      }
      setTasks((prev) =>
        prev.map((t) => (t._id === editTarget._id ? data.task! : t))
      );
      toast.success("Task updated cleanly.");
      setEditTarget(null);
    } catch {
      toast.error("Network error saving task.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passTarget || passing) return;
    if (!passToUserId || passToUserId === passTarget.assignedToId) {
      toast.error("Select a different user to pass this task to.");
      return;
    }

    setPassing(true);
    try {
      const res = await fetch(`/api/tasks/${passTarget._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "PASS",
          toUserId: passToUserId,
          passNote: passNote.trim(),
        }),
      });
      const data = (await res.json()) as { task?: AssignedTaskDTO; error?: string };
      if (!res.ok || !data.task) {
        toast.error(data.error || "Failed to pass task.");
        return;
      }
      setTasks((prev) =>
        prev.map((t) => (t._id === passTarget._id ? data.task! : t))
      );
      toast.success(`Task passed to ${data.task.assignedToName} with notification!`);
      setPassTarget(null);
    } catch {
      toast.error("Network error passing task.");
    } finally {
      setPassing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/tasks/${deleteTarget._id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        toast.error(data.error || "Failed to delete task.");
        return;
      }
      setTasks((prev) => prev.filter((t) => t._id !== deleteTarget._id));
      toast.success("Task deleted cleanly.");
      setDeleteTarget(null);
    } catch {
      toast.error("Network error deleting task.");
    } finally {
      setDeleting(false);
    }
  };

  const handleEventAdded = (item: MasterOption) => {
    setEvents((prev) => {
      if (prev.some((e) => e._id === item._id)) return prev;
      return [...prev, item].sort((a, b) => a.name.localeCompare(b.name));
    });
  };

  const handleTaskDescriptionAdded = (item: MasterOption) => {
    setTaskDescriptions((prev) => {
      if (prev.some((d) => d._id === item._id)) return prev;
      return [...prev, item].sort((a, b) => a.name.localeCompare(b.name));
    });
  };

  const q = searchQuery.trim().toLowerCase();
  const visibleTasks = tasks.filter((t) => {
    if (filterType !== "ALL" && t.taskType !== filterType) return false;
    if (filterStatus !== "ALL" && t.status !== filterStatus) return false;
    if (filterUserId !== "ALL" && t.assignedToId !== filterUserId) return false;
    if (
      q &&
      !t.description.toLowerCase().includes(q) &&
      !t.eventName.toLowerCase().includes(q) &&
      !t.assignedToName.toLowerCase().includes(q) &&
      !t.note.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const completedTotal = tasks.filter((t) => t.status === "COMPLETED").length;
  const pendingTotal = tasks.filter((t) => t.status === "PENDING").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-semibold text-slate-900">
              Assign Task Control Panel
            </h1>
            {dailyKey && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                <Clock className="w-3 h-3 text-blue-600" />
                Cycle {dailyKey} · Default 4:00 AM IST Refresh
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Assign Routine or Event-Based tasks, manage deadlines, send instant reminders, track missed dates, and pass tasks across staff.
          </p>
        </div>

        <Link href="/tasks">
          <Button variant="outline" size="sm" className="h-8 text-xs rounded-xl cursor-pointer">
            View My Task List
            <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
          </Button>
        </Link>
      </div>

      {/* Top Two-Button Slider Switcher: View Assigned Task (default) vs Assign Task */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Assign Task Control View"
          className="relative grid grid-cols-2 w-full sm:w-[400px] rounded-2xl bg-slate-100 dark:bg-zinc-800/80 p-1 border border-slate-200/80 dark:border-zinc-700/80 shadow-xs"
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-white dark:bg-[#161616] shadow-xs transition-transform duration-200 ease-out ${
              activeView === "assign" ? "translate-x-full" : "translate-x-0"
            }`}
          />
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "list"}
            onClick={() => setActiveView("list")}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeView === "list"
                ? "text-blue-700 dark:text-blue-400"
                : "text-slate-600 dark:text-zinc-300 hover:text-slate-900"
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">View Assigned Task ({tasks.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "assign"}
            onClick={() => setActiveView("assign")}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeView === "assign"
                ? "text-blue-700 dark:text-blue-400"
                : "text-slate-600 dark:text-zinc-300 hover:text-slate-900"
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Assign Task</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: ASSIGN NEW TASK FORM */}
      {activeView === "assign" && (
        <form
          onSubmit={handleAssignSubmit}
          className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Plus className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Assign New Task
                </h2>
                <p className="text-[11px] text-slate-500">
                  Select Task or Event Based Task below
                </p>
              </div>
            </div>
          </div>

          {/* 1. Select Task Type */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Task Category
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => setTaskType("TASK")}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  taskType === "TASK"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                Routine / General Task
              </button>
              <button
                type="button"
                onClick={() => setTaskType("EVENT_BASED")}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  taskType === "EVENT_BASED"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                Event Based Task
              </button>
            </div>
          </div>

          {/* Event Master Dropdown (only when Event Based Task is selected) */}
          {taskType === "EVENT_BASED" && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2">
              <SmartDropdown
                label="Select Event (Master Data)"
                category="EVENT"
                options={events}
                value={eventId}
                onChange={setEventId}
                onOptionAdded={handleEventAdded}
                required
              />
              <p className="text-[11px] text-indigo-700">
                Type to search existing events or click + Add to store a new Event in Master Data.
              </p>
            </div>
          )}

          {/* 2. Frequency / Auto-Refresh */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Repeat Schedule
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { key: "ONE_TIME", label: "One-Time", sub: "No refresh" },
                  { key: "DAILY", label: "Daily", sub: "Custom / 4 AM IST" },
                  { key: "WEEKLY", label: "Weekly", sub: "Mon custom / 4 AM" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFrequency(opt.key)}
                  className={`rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                    frequency === opt.key
                      ? "border-blue-600 bg-blue-50/70 text-blue-800"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.label}</p>
                  <p className="text-[10px] text-slate-500">{opt.sub}</p>
                </button>
              ))}
            </div>

            {frequency !== "ONE_TIME" && (
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-3 space-y-2 mt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    Refresh Time (IST)
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-blue-700">
                      {formatRefreshTimeISTLabel(refreshTimeIST)}
                    </span>
                    {refreshTimeIST !== DEFAULT_REFRESH_TIME_IST && (
                      <button
                        type="button"
                        onClick={() => setRefreshTimeIST(DEFAULT_REFRESH_TIME_IST)}
                        className="text-[10px] font-semibold text-slate-600 hover:text-blue-700 underline cursor-pointer"
                      >
                        Reset 4:00 AM
                      </button>
                    )}
                  </div>
                </div>
                <Input
                  type="time"
                  value={refreshTimeIST}
                  onChange={(e) =>
                    setRefreshTimeIST(e.target.value || DEFAULT_REFRESH_TIME_IST)
                  }
                  className="h-9 text-xs rounded-xl bg-white"
                />
                <p className="text-[10px] text-slate-500">
                  Default is 4:00 AM IST. Completed tasks automatically reset to Pending at{" "}
                  {frequency === "WEEKLY" ? "Monday " : "every "}
                  {formatRefreshTimeISTLabel(refreshTimeIST)}.
                </p>
              </div>
            )}
          </div>

          {/* 3. Task Description (Master Data or Manual + Save Popup) */}
          <TaskDescriptionField
            options={taskDescriptions}
            value={description}
            onChange={setDescription}
            onOptionAdded={handleTaskDescriptionAdded}
          />

          {/* 4. Select User */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Assign to User <span className="text-rose-500">*</span>
            </label>
            <AppSelect
              required
              value={assignedTo}
              onValueChange={setAssignedTo}
              placeholder="Select user to assign..."
              className="w-full h-10 rounded-xl text-xs"
              options={[
                { value: "", label: "Select user to assign..." },
                ...(users.length > 0
                  ? [
                      {
                        value: "ALL",
                        label: `All Users — Assign to Every Active User (${users.length} users)`,
                      },
                    ]
                  : []),
                ...users.map((u) => ({
                  value: u._id,
                  label: `${u.name} (${u.role}) · ${u.email}`,
                })),
              ]}
            />
            {assignedTo === "ALL" && (
              <p className="text-[11px] font-medium text-blue-700 bg-blue-50/70 border border-blue-200 rounded-lg px-2.5 py-1.5">
                Assigns an individual task card and sends instant push + popup alerts to all{" "}
                {users.length} active portal users.
              </p>
            )}
          </div>

          {/* 5. Add Deadline Checkbox -> Date & Time */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-3">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasDeadline}
                onChange={(e) => setHasDeadline(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 cursor-pointer"
              />
              Add Deadline (Date &amp; Timing)
            </label>

            {hasDeadline && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600 block">
                    Deadline Date <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="date"
                    required
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    className="h-9 text-xs rounded-xl bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600 block">
                    Deadline Timing
                  </label>
                  <Input
                    type="time"
                    value={deadlineTime}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                    className="h-9 text-xs rounded-xl bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 6. Optional Note */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Note <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional instructions or note for the user..."
              className="h-9 text-xs rounded-xl"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setActiveView("list")}
              className="h-10 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Back to Assigned List
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="flex-1 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {submitting ? "Assigning Task..." : "Assign Task & Notify User"}
            </Button>
          </div>
        </form>
      )}

      {/* VIEW 2 (DEFAULT): ASSIGNED TASK LIST & MANAGEMENT */}
      {activeView === "list" && (
        <div className="space-y-4">
          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-2.5 sm:p-3.5 shadow-xs">
              <p className="text-[10px] sm:text-[11px] text-slate-500">Total Assigned</p>
              {loading && tasks.length === 0 ? (
                <Skeleton className="h-6 w-10 mt-1 rounded-md bg-slate-200/80" />
              ) : (
                <p className="text-lg sm:text-xl font-bold text-slate-900">{tasks.length}</p>
              )}
            </div>
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-2.5 sm:p-3.5">
              <p className="text-[10px] sm:text-[11px] text-amber-800">Pending Now</p>
              {loading && tasks.length === 0 ? (
                <Skeleton className="h-6 w-10 mt-1 rounded-md bg-amber-200/70" />
              ) : (
                <p className="text-lg sm:text-xl font-bold text-amber-800">{pendingTotal}</p>
              )}
            </div>
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-2.5 sm:p-3.5">
              <p className="text-[10px] sm:text-[11px] text-emerald-700">Completed</p>
              {loading && tasks.length === 0 ? (
                <Skeleton className="h-6 w-10 mt-1 rounded-md bg-emerald-200/70" />
              ) : (
                <p className="text-lg sm:text-xl font-bold text-emerald-700">{completedTotal}</p>
              )}
            </div>
          </div>

          {/* Filter Strip */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search task, event, user..."
                  className="h-9 pl-8 text-xs rounded-xl"
                />
              </div>

              <AppSelect
                value={filterUserId}
                onValueChange={setFilterUserId}
                aria-label="Filter by assigned user"
                className="w-full h-9 rounded-xl border-slate-200 text-xs text-slate-700"
                options={[
                  { value: "ALL", label: "All Assigned Users" },
                  ...users.map((u) => ({ value: u._id, label: u.name })),
                ]}
              />

              <AppSelect
                value={filterType}
                onValueChange={(v) =>
                  setFilterType((v as "ALL" | "TASK" | "EVENT_BASED") || "ALL")
                }
                aria-label="Filter by task type"
                className="w-full h-9 rounded-xl border-slate-200 text-xs text-slate-700"
                options={[
                  { value: "ALL", label: "All Types (Task + Event)" },
                  { value: "TASK", label: "Routine / General Task" },
                  { value: "EVENT_BASED", label: "Event Based Task" },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
                {(
                  [
                    { key: "ALL", label: "All Status" },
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
                        : "text-slate-600"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {(searchQuery ||
                filterUserId !== "ALL" ||
                filterType !== "ALL" ||
                filterStatus !== "ALL") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setFilterUserId("ALL");
                    setFilterType("ALL");
                    setFilterStatus("ALL");
                  }}
                  className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {/* Assigned Task Items */}
          {loading ? (
            <TaskListSkeleton count={4} showCheckbox={false} />
          ) : visibleTasks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-400">
              No assigned tasks found matching your filters.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleTasks.map((task) => {
                const isCompleted = task.status === "COMPLETED";
                const isOverdue =
                  !isCompleted &&
                  task.hasDeadline &&
                  Boolean(task.deadlineAt) &&
                  new Date(task.deadlineAt as string).getTime() < nowTs;
                const showHist = Boolean(expandedHistory[task._id]);

                return (
                  <div
                    key={task._id}
                    className={`bg-white rounded-2xl border p-4 shadow-xs space-y-3 ${
                      isCompleted
                        ? "border-emerald-200/80"
                        : isOverdue
                        ? "border-rose-200"
                        : "border-slate-200/80"
                    }`}
                  >
                    {/* Header: Description + Completion Status & Timing */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 leading-snug">
                          {task.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-semibold">
                            <UserCheck className="w-3 h-3 text-blue-600" />
                            {task.assignedToName}
                          </span>

                          {task.taskType === "EVENT_BASED" && task.eventName && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                              <CalendarDays className="w-3 h-3" />
                              {task.eventName}
                            </span>
                          )}

                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-medium">
                            <Repeat className="w-3 h-3" />
                            {task.frequency === "DAILY"
                              ? `Daily (${formatRefreshTimeISTLabel(task.refreshTimeIST)} Refresh)`
                              : task.frequency === "WEEKLY"
                              ? `Weekly (Mon ${formatRefreshTimeISTLabel(task.refreshTimeIST)})`
                              : "One-Time"}
                          </span>

                          {task.hasDeadline && task.deadlineAt && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium ${
                                isOverdue
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              Due: {formatIstDateTime(task.deadlineAt)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            isCompleted
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {isCompleted && <CheckCircle2 className="w-3 h-3" />}
                          {isCompleted ? "Completed" : "Pending"}
                        </span>
                        {isCompleted && task.completedAt && (
                          <p className="text-[10px] text-emerald-700 font-medium mt-1">
                            at {formatIstDateTime(task.completedAt)}
                          </p>
                        )}
                      </div>
                    </div>

                    {task.note && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-1.5 text-xs text-slate-700 flex items-start gap-2">
                        <StickyNote className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>{task.note}</span>
                      </div>
                    )}

                    {/* Missed / Incomplete Dates History ("Date Task Not Completed") */}
                    {(task.missedDates.length > 0 || task.recentLogs.length > 0) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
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
                          <span className="text-[11px] text-slate-500">
                            No missed dates recorded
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
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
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

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <span className="text-[10px] text-slate-400">
                        {task.lastReminderAt
                          ? `Last reminded: ${formatIstDateTime(task.lastReminderAt)}`
                          : `Created: ${formatIstDateTime(task.createdAt)}`}
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isCompleted && (
                          <button
                            type="button"
                            disabled={remindingId === task._id}
                            onClick={() => void handleRemind(task)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            {remindingId === task._id ? "Sending..." : "Remind"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setPassTarget(task);
                            setPassToUserId("");
                            setPassNote("");
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          Pass Task
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(task)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Edit Task Modal */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open && !savingEdit) setEditTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-lg rounded-2xl p-6 max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Edit Task Details &amp; Deadline
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Update task schedule, event, assignee, or deadline.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => setEditType("TASK")}
                className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  editType === "TASK" ? "bg-white text-blue-700 shadow-xs" : "text-slate-600"
                }`}
              >
                Routine / General Task
              </button>
              <button
                type="button"
                onClick={() => setEditType("EVENT_BASED")}
                className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  editType === "EVENT_BASED"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Event Based Task
              </button>
            </div>

            {editType === "EVENT_BASED" && (
              <SmartDropdown
                label="Event (Master Data)"
                category="EVENT"
                options={events}
                value={editEventId}
                onChange={setEditEventId}
                onOptionAdded={handleEventAdded}
                required
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 block">
                  Repeat Schedule
                </label>
                <AppSelect
                  value={editFrequency}
                  onValueChange={(v) =>
                    setEditFrequency((v as "ONE_TIME" | "DAILY" | "WEEKLY") || "ONE_TIME")
                  }
                  className="w-full h-9 rounded-xl text-xs"
                  options={[
                    { value: "ONE_TIME", label: "One-Time" },
                    { value: "DAILY", label: "Daily Refresh" },
                    { value: "WEEKLY", label: "Weekly (Mon) Refresh" },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 block">
                  Assigned User
                </label>
                <AppSelect
                  value={editAssignedTo}
                  onValueChange={setEditAssignedTo}
                  className="w-full h-9 rounded-xl text-xs"
                  options={users.map((u) => ({ value: u._id, label: u.name }))}
                />
              </div>
            </div>

            {editFrequency !== "ONE_TIME" && (
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    Refresh Time (IST) · Default 4:00 AM
                  </label>
                  <span className="text-[11px] font-semibold text-blue-700">
                    {formatRefreshTimeISTLabel(editRefreshTimeIST)}
                  </span>
                </div>
                <Input
                  type="time"
                  value={editRefreshTimeIST}
                  onChange={(e) =>
                    setEditRefreshTimeIST(e.target.value || DEFAULT_REFRESH_TIME_IST)
                  }
                  className="h-9 text-xs rounded-xl bg-white"
                />
              </div>
            )}

            <TaskDescriptionField
              options={taskDescriptions}
              value={editDescription}
              onChange={setEditDescription}
              onOptionAdded={handleTaskDescriptionAdded}
            />

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editHasDeadline}
                  onChange={(e) => setEditHasDeadline(e.target.checked)}
                />
                Include Deadline (Date &amp; Timing)
              </label>
              {editHasDeadline && (
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    type="date"
                    required
                    value={editDeadlineDate}
                    onChange={(e) => setEditDeadlineDate(e.target.value)}
                    className="h-9 text-xs rounded-xl bg-white"
                  />
                  <Input
                    type="time"
                    value={editDeadlineTime}
                    onChange={(e) => setEditDeadlineTime(e.target.value)}
                    className="h-9 text-xs rounded-xl bg-white"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 block">
                Note (Optional)
              </label>
              <Input
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => setEditTarget(null)}
                className="rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingEdit}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pass Task to Other User Modal */}
      <Dialog
        open={Boolean(passTarget)}
        onOpenChange={(open) => {
          if (!open && !passing) setPassTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Pass Task to Another User
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Transfer &quot;{passTarget?.description}&quot; from{" "}
              {passTarget?.assignedToName} to another user with an instant popup alert.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmPass} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 block">
                Select New User *
              </label>
              <AppSelect
                required
                value={passToUserId}
                onValueChange={setPassToUserId}
                placeholder="Choose target user..."
                className="w-full h-9 rounded-xl text-xs"
                options={[
                  { value: "", label: "Choose target user..." },
                  ...users
                    .filter((u) => u._id !== passTarget?.assignedToId)
                    .map((u) => ({ value: u._id, label: `${u.name} (${u.role})` })),
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 block">
                Handoff Note (Optional)
              </label>
              <Input
                value={passNote}
                onChange={(e) => setPassNote(e.target.value)}
                placeholder="Optional note for new user..."
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={passing}
                onClick={() => setPassTarget(null)}
                className="rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={passing}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs cursor-pointer"
              >
                {passing ? "Passing..." : "Pass Task & Notify"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Task Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Assigned Task?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.description}" assigned to ${deleteTarget.assignedToName} and its cycle history?`
            : ""
        }
        confirmLabel="Delete Task"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
