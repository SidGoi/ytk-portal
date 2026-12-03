import type { Types } from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { hasModulePermission } from "@/lib/permissions";
import type { AssignedTaskFrequency, AssignedTaskType } from "@/models/AssignedTask";
import TaskCycleLog from "@/models/TaskCycleLog";
import TaskNotification, { type TaskNotificationType } from "@/models/TaskNotification";
import User from "@/models/User";
import { sendWebPushToUser } from "@/lib/webPushServer";
import { normalizeRefreshTimeIST } from "@/lib/taskTime";

export interface TaskActor {
  id: string;
  name: string;
  email: string;
  role: string;
  isPermanent: boolean;
  canViewTasks: boolean;
  canEditTasks: boolean;
  canAssignTasks: boolean;
  canDeleteTasks: boolean;
  canViewGroth: boolean;
}

export interface PortalUserOption {
  _id: string;
  name: string;
  email: string;
  role: string;
}

export interface MissedDateRecord {
  cycleKey: string;
  cycleDateLabel: string;
}

export interface TaskCycleHistoryItem {
  cycleKey: string;
  cycleDateLabel: string;
  status: "COMPLETED" | "NOT_COMPLETED";
  completedAt: string | null;
}

export interface AssignedTaskDTO {
  _id: string;
  taskType: AssignedTaskType;
  eventId: string | null;
  eventName: string;
  frequency: AssignedTaskFrequency;
  refreshTimeIST: string;
  description: string;
  note: string;
  assignedToId: string;
  assignedToName: string;
  assignedById: string;
  assignedByName: string;
  hasDeadline: boolean;
  deadlineAt: string | null;
  status: "PENDING" | "COMPLETED";
  currentCycleKey: string;
  completedAt: string | null;
  lastReminderAt: string | null;
  missedDates: MissedDateRecord[];
  recentLogs: TaskCycleHistoryItem[];
  createdAt: string;
}

export async function getLiveTaskActor(): Promise<TaskActor | null> {
  const [session] = await Promise.all([auth(), connectDB()]);
  const sessionUser = session?.user as { id?: string } | undefined;
  if (!sessionUser?.id) return null;

  const user = await User.findById(sessionUser.id)
    .select("name email role isActive isPermanent permissions")
    .lean<{
      _id: { toString(): string };
      name?: string;
      email?: string;
      role?: string;
      isActive?: boolean;
      isPermanent?: boolean;
      permissions?: unknown;
    } | null>();

  if (!user || user.isActive === false) return null;

  const permTarget = {
    role: user.role,
    isPermanent: user.isPermanent,
    permissions: user.permissions,
  };
  const isSuper = user.isPermanent === true || user.role === "SUPER_ADMIN";

  return {
    id: user._id.toString(),
    name: user.name?.trim() || user.email || "Portal User",
    email: user.email || "",
    role: user.role || "OPERATOR",
    isPermanent: Boolean(user.isPermanent),
    canViewTasks: isSuper || hasModulePermission(permTarget, "tasks", "view"),
    canEditTasks: isSuper || hasModulePermission(permTarget, "tasks", "edit"),
    canAssignTasks:
      isSuper ||
      hasModulePermission(permTarget, "assignTasks", "edit") ||
      hasModulePermission(permTarget, "assignTasks", "view"),
    canDeleteTasks:
      isSuper || hasModulePermission(permTarget, "assignTasks", "delete"),
    canViewGroth: isSuper || hasModulePermission(permTarget, "groth", "view"),
  };
}

export async function buildUserMap(): Promise<Map<string, string>> {
  const users = await User.find({})
    .select("name email")
    .lean<Array<{ _id: { toString(): string }; name?: string; email?: string }>>();
  const map = new Map<string, string>();
  for (const u of users) {
    map.set(u._id.toString(), u.name?.trim() || u.email || "User");
  }
  return map;
}

export async function listActivePortalUsers(): Promise<PortalUserOption[]> {
  await connectDB();
  const users = await User.find({ isActive: { $ne: false } })
    .select("name email role")
    .sort({ name: 1 })
    .lean<Array<{ _id: { toString(): string }; name?: string; email?: string; role?: string }>>();
  return users.map((u) => ({
    _id: u._id.toString(),
    name: u.name?.trim() || u.email || "User",
    email: u.email || "",
    role: u.role || "OPERATOR",
  }));
}

export function formatTaskActorLabel(name: string, role?: string): string {
  const cleanName = (name || "").trim() || "Admin";
  if (/admin/i.test(cleanName)) return cleanName;
  if (role === "SUPER_ADMIN" || role === "ADMIN") {
    return `Admin (${cleanName})`;
  }
  return cleanName;
}

export async function createTaskNotification(params: {
  recipientId: string | Types.ObjectId;
  taskId: string | Types.ObjectId | null;
  type: TaskNotificationType;
  title: string;
  message: string;
  eventName?: string;
  frequency?: AssignedTaskFrequency;
  actorName: string;
}): Promise<void> {
  try {
    const taskIdStr = params.taskId ? params.taskId.toString() : null;
    await TaskNotification.create({
      recipientId: params.recipientId,
      taskId: params.taskId,
      type: params.type,
      title: params.title,
      message: params.message,
      eventName: params.eventName || "",
      frequency: params.frequency || "ONE_TIME",
      actorName: params.actorName,
      isRead: false,
    });
    const targetUrl = taskIdStr
      ? `/tasks?taskId=${encodeURIComponent(taskIdStr)}`
      : "/tasks";
    const pushTag =
      params.type === "TASK_REMINDER"
        ? `ytk-reminder-${taskIdStr || "alert"}-${Date.now()}`
        : `ytk-${params.type.toLowerCase()}-${taskIdStr || "alert"}`;

    await sendWebPushToUser(params.recipientId.toString(), {
      title: params.title,
      body: params.message,
      url: targetUrl,
      tag: pushTag,
      taskId: taskIdStr,
    });
  } catch (err) {
    console.error("Failed to create task notification:", err);
  }
}

function toIso(val?: Date | string | null): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export interface RawAssignedTaskDoc {
  _id: Types.ObjectId | string;
  taskType: AssignedTaskType;
  eventId?: Types.ObjectId | string | null;
  eventName?: string;
  frequency: AssignedTaskFrequency;
  refreshTimeIST?: string;
  description: string;
  note?: string;
  assignedTo: Types.ObjectId | string;
  assignedBy: Types.ObjectId | string;
  hasDeadline?: boolean;
  deadlineAt?: Date | string | null;
  status: "PENDING" | "COMPLETED";
  currentCycleKey: string;
  completedAt?: Date | string | null;
  lastReminderAt?: Date | string | null;
  createdAt?: Date | string;
}

export async function hydrateAssignedTasks(
  docs: RawAssignedTaskDoc[],
  userMap: Map<string, string>
): Promise<AssignedTaskDTO[]> {
  if (docs.length === 0) return [];
  const taskIds = docs.map((d) => d._id);

  const logs = await TaskCycleLog.find({ taskId: { $in: taskIds } })
    .sort({ cycleKey: -1 })
    .limit(500)
    .lean<
      Array<{
        taskId: { toString(): string };
        cycleKey: string;
        cycleDateLabel: string;
        status: "COMPLETED" | "NOT_COMPLETED";
        completedAt?: Date | null;
      }>
    >();

  const missedByTask = new Map<string, MissedDateRecord[]>();
  const historyByTask = new Map<string, TaskCycleHistoryItem[]>();

  for (const log of logs) {
    const tid = log.taskId.toString();
    if (!historyByTask.has(tid)) historyByTask.set(tid, []);
    const hist = historyByTask.get(tid)!;
    if (hist.length < 15) {
      hist.push({
        cycleKey: log.cycleKey,
        cycleDateLabel: log.cycleDateLabel,
        status: log.status,
        completedAt: toIso(log.completedAt),
      });
    }
    if (log.status === "NOT_COMPLETED") {
      if (!missedByTask.has(tid)) missedByTask.set(tid, []);
      missedByTask.get(tid)!.push({
        cycleKey: log.cycleKey,
        cycleDateLabel: log.cycleDateLabel,
      });
    }
  }

  return docs.map((d) => {
    const id = d._id.toString();
    const assignedToId = d.assignedTo.toString();
    const assignedById = d.assignedBy.toString();
    return {
      _id: id,
      taskType: d.taskType,
      eventId: d.eventId ? d.eventId.toString() : null,
      eventName: d.eventName || "",
      frequency: d.frequency,
      refreshTimeIST: normalizeRefreshTimeIST(d.refreshTimeIST),
      description: d.description,
      note: d.note || "",
      assignedToId,
      assignedToName: userMap.get(assignedToId) || "User",
      assignedById,
      assignedByName: userMap.get(assignedById) || "Super Admin",
      hasDeadline: Boolean(d.hasDeadline),
      deadlineAt: toIso(d.deadlineAt),
      status: d.status,
      currentCycleKey: d.currentCycleKey,
      completedAt: toIso(d.completedAt),
      lastReminderAt: toIso(d.lastReminderAt),
      missedDates: missedByTask.get(id) || [],
      recentLogs: historyByTask.get(id) || [],
      createdAt: toIso(d.createdAt) || new Date().toISOString(),
    };
  });
}
