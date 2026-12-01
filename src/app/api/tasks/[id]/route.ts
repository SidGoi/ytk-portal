import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { recordAuditLog } from "@/lib/auditLogger";
import { categoryFilter } from "@/lib/masterRegistry";
import MasterItem, { type IMasterValue } from "@/models/MasterItem";
import AssignedTask, {
  type AssignedTaskFrequency,
  type AssignedTaskType,
} from "@/models/AssignedTask";
import TaskCycleLog from "@/models/TaskCycleLog";
import TaskNotification from "@/models/TaskNotification";
import User from "@/models/User";
import {
  buildUserMap,
  createTaskNotification,
  formatTaskActorLabel,
  getLiveTaskActor,
  hydrateAssignedTasks,
  type RawAssignedTaskDoc,
} from "@/lib/taskHelpers";
import {
  formatCycleDateLabel,
  getCycleKeyForFrequency,
} from "@/lib/taskRollover";
import {
  DEFAULT_REFRESH_TIME_IST,
  normalizeRefreshTimeIST,
} from "@/lib/taskTime";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parseIstDeadline(
  hasDeadline: boolean,
  deadlineDate?: string | null,
  deadlineTime?: string | null
): Date | null {
  if (!hasDeadline || !deadlineDate) return null;
  const datePart = deadlineDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  const timePart =
    deadlineTime && /^\d{2}:\d{2}$/.test(deadlineTime.trim())
      ? deadlineTime.trim()
      : "23:59";
  const parsed = new Date(`${datePart}T${timePart}:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
    }

    const task = await AssignedTask.findById(id);
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const body = (await req.json()) as {
      intent?: "TOGGLE_STATUS" | "EDIT" | "REMIND" | "PASS";
      status?: "PENDING" | "COMPLETED";
      taskType?: AssignedTaskType;
      eventId?: string | null;
      frequency?: AssignedTaskFrequency;
      refreshTimeIST?: string | null;
      description?: string;
      note?: string;
      assignedTo?: string;
      hasDeadline?: boolean;
      deadlineDate?: string | null;
      deadlineTime?: string | null;
      toUserId?: string;
      passNote?: string;
    };

    const intent = body.intent || "TOGGLE_STATUS";
    const isOwner = task.assignedTo.toString() === actor.id;
    const now = new Date();
    const userMap = await buildUserMap();

    if (intent === "TOGGLE_STATUS") {
      if (!actor.canAssignTasks && !(isOwner && actor.canEditTasks)) {
        return NextResponse.json({ error: "Permission denied" }, { status: 403 });
      }
      const nextStatus =
        body.status || (task.status === "COMPLETED" ? "PENDING" : "COMPLETED");

      task.status = nextStatus;
      task.completedAt = nextStatus === "COMPLETED" ? now : null;
      task.completedBy =
        nextStatus === "COMPLETED" ? (actor.id as never) : null;
      await task.save();

      // Sync cycle execution ledger cleanly so both Admin & User see accurate completed/missed history
      if (task.frequency === "DAILY" || task.frequency === "WEEKLY") {
        await TaskCycleLog.findOneAndUpdate(
          { taskId: task._id, cycleKey: task.currentCycleKey },
          {
            $set: {
              assignedTo: task.assignedTo,
              assignedToName: userMap.get(task.assignedTo.toString()) || "User",
              taskType: task.taskType,
              eventName: task.eventName || "",
              frequency: task.frequency,
              description: task.description,
              cycleKey: task.currentCycleKey,
              cycleDateLabel: formatCycleDateLabel(
                task.frequency,
                task.currentCycleKey
              ),
              status: nextStatus === "COMPLETED" ? "COMPLETED" : "NOT_COMPLETED",
              completedAt: nextStatus === "COMPLETED" ? now : null,
              deadlineAt: task.deadlineAt,
            },
          },
          { upsert: true }
        );
      }

      await recordAuditLog({
        req,
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "UPDATE",
        module: "TASKS",
        targetId: task._id.toString(),
        targetLabel: task.description.slice(0, 60),
        description: `Marked task "${task.description}" as ${nextStatus}`,
      });

      const [hydrated] = await hydrateAssignedTasks(
        [task.toObject() as unknown as RawAssignedTaskDoc],
        userMap
      );
      return NextResponse.json({ task: hydrated });
    }

    // Admin / Super Admin actions below
    if (!actor.canAssignTasks) {
      return NextResponse.json({ error: "Super Admin permission required" }, { status: 403 });
    }

    if (intent === "REMIND") {
      if (task.status === "COMPLETED") {
        return NextResponse.json(
          { error: "This task is already completed for the current cycle." },
          { status: 400 }
        );
      }

      task.lastReminderAt = now;
      await task.save();

      const actorLabel = formatTaskActorLabel(actor.name, actor.role);
      const eventPrefix =
        task.taskType === "EVENT_BASED" && task.eventName
          ? `[Event: ${task.eventName}] `
          : "";
      await createTaskNotification({
        recipientId: task.assignedTo,
        taskId: task._id,
        type: "TASK_REMINDER",
        title: "Task Reminder",
        message: `${actorLabel} reminded you for '${eventPrefix}${task.description}'.`,
        eventName: task.eventName || "",
        frequency: task.frequency,
        actorName: actor.name,
      });

      const [hydrated] = await hydrateAssignedTasks(
        [task.toObject() as unknown as RawAssignedTaskDoc],
        userMap
      );
      return NextResponse.json({ task: hydrated, reminded: true });
    }

    if (intent === "PASS") {
      const nextUserId = String(body.toUserId || "").trim();
      if (!mongoose.Types.ObjectId.isValid(nextUserId)) {
        return NextResponse.json(
          { error: "Select a valid staff user to pass this task to." },
          { status: 400 }
        );
      }
      const nextUserDoc = await User.findById(nextUserId)
        .select("name email isActive")
        .lean<{ name?: string; email?: string; isActive?: boolean } | null>();
      if (!nextUserDoc || nextUserDoc.isActive === false) {
        return NextResponse.json(
          { error: "Selected target user is invalid or disabled." },
          { status: 400 }
        );
      }

      const prevUserId = task.assignedTo.toString();
      if (prevUserId === nextUserId) {
        return NextResponse.json(
          { error: "Task is already assigned to this user." },
          { status: 400 }
        );
      }

      const prevName = userMap.get(prevUserId) || "Previous User";
      const nextName =
        nextUserDoc.name?.trim() || nextUserDoc.email || "Portal User";
      const passNote = String(body.passNote || "").trim();

      task.passHistory.push({
        fromUserId: task.assignedTo,
        fromUserName: prevName,
        toUserId: nextUserId as never,
        toUserName: nextName,
        byUserId: actor.id as never,
        byName: actor.name,
        passedAt: now,
        note: passNote,
      });
      task.assignedTo = nextUserId as never;
      if (passNote) {
        task.note = passNote;
      }
      await task.save();

      const actorLabel = formatTaskActorLabel(actor.name, actor.role);
      const eventPrefix =
        task.taskType === "EVENT_BASED" && task.eventName
          ? `[Event: ${task.eventName}] `
          : "";
      await createTaskNotification({
        recipientId: nextUserId,
        taskId: task._id,
        type: "TASK_PASSED",
        title: "Task Passed to You",
        message: `${actorLabel} passed task to you for '${eventPrefix}${task.description}' (from ${prevName}).`,
        eventName: task.eventName || "",
        frequency: task.frequency,
        actorName: actor.name,
      });

      await recordAuditLog({
        req,
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "UPDATE",
        module: "TASKS",
        targetId: task._id.toString(),
        targetLabel: task.description.slice(0, 60),
        description: `Passed task "${task.description}" from ${prevName} to ${nextName}`,
      });

      const refreshedMap = await buildUserMap();
      const [hydrated] = await hydrateAssignedTasks(
        [task.toObject() as unknown as RawAssignedTaskDoc],
        refreshedMap
      );
      return NextResponse.json({ task: hydrated });
    }

    if (intent === "EDIT") {
      const description = String(body.description || task.description).trim();
      if (!description) {
        return NextResponse.json(
          { error: "Task description cannot be empty." },
          { status: 400 }
        );
      }

      const nextTaskType: AssignedTaskType =
        body.taskType === "EVENT_BASED" ? "EVENT_BASED" : "TASK";
      const nextFreq: AssignedTaskFrequency =
        body.frequency === "DAILY" || body.frequency === "WEEKLY"
          ? body.frequency
          : "ONE_TIME";

      let eventId: string | null = null;
      let eventName = "";
      if (nextTaskType === "EVENT_BASED") {
        const candidateEventId = String(body.eventId || "").trim();
        if (!mongoose.Types.ObjectId.isValid(candidateEventId)) {
          return NextResponse.json(
            { error: "Please select an Event from Master Data." },
            { status: 400 }
          );
        }
        const eventMasterDoc = await MasterItem.findOne(categoryFilter("EVENT"))
          .select("items")
          .lean<{ items?: IMasterValue[] } | null>();
        const foundEvent = (eventMasterDoc?.items || []).find(
          (it) => String(it._id) === candidateEventId && it.isActive !== false
        );
        if (!foundEvent) {
          return NextResponse.json(
            { error: "Selected Event Master item was not found." },
            { status: 400 }
          );
        }
        eventId = String(foundEvent._id);
        eventName = foundEvent.name;
      }

      if (body.assignedTo && mongoose.Types.ObjectId.isValid(body.assignedTo)) {
        task.assignedTo = body.assignedTo as never;
      }

      const hasDeadline = Boolean(body.hasDeadline);
      const deadlineAt = parseIstDeadline(
        hasDeadline,
        body.deadlineDate,
        body.deadlineTime
      );
      if (hasDeadline && !deadlineAt) {
        return NextResponse.json(
          { error: "Please enter a valid Deadline Date." },
          { status: 400 }
        );
      }

      const nextRefreshTimeIST =
        nextFreq === "ONE_TIME"
          ? DEFAULT_REFRESH_TIME_IST
          : normalizeRefreshTimeIST(
              body.refreshTimeIST ?? task.refreshTimeIST ?? DEFAULT_REFRESH_TIME_IST
            );
      const nextCycleKey = getCycleKeyForFrequency(nextFreq, now, nextRefreshTimeIST);
      const prevCycleKey = task.currentCycleKey;
      const frequencyChanged = task.frequency !== nextFreq;

      task.taskType = nextTaskType;
      task.eventId = eventId as never;
      task.eventName = eventName;
      task.refreshTimeIST = nextRefreshTimeIST;
      if (frequencyChanged || prevCycleKey !== nextCycleKey) {
        task.frequency = nextFreq;
        task.currentCycleKey = nextCycleKey;
        if (frequencyChanged || nextCycleKey > prevCycleKey) {
          task.status = "PENDING";
          task.completedAt = null;
          task.completedBy = null;
        }
      }
      task.description = description;
      task.note = String(body.note ?? task.note).trim();
      task.hasDeadline = hasDeadline;
      task.deadlineAt = deadlineAt;
      await task.save();

      const actorLabel = formatTaskActorLabel(actor.name, actor.role);
      const eventPrefix =
        task.taskType === "EVENT_BASED" && eventName
          ? `[Event: ${eventName}] `
          : "";
      await createTaskNotification({
        recipientId: task.assignedTo,
        taskId: task._id,
        type: "TASK_UPDATED",
        title: "Assigned Task Updated",
        message: `${actorLabel} updated task for '${eventPrefix}${description}'.`,
        eventName,
        frequency: task.frequency,
        actorName: actor.name,
      });

      await recordAuditLog({
        req,
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "UPDATE",
        module: "TASKS",
        targetId: task._id.toString(),
        targetLabel: description.slice(0, 60),
        description: `Updated task "${description}"`,
      });

      const [hydrated] = await hydrateAssignedTasks(
        [task.toObject() as unknown as RawAssignedTaskDoc],
        userMap
      );
      return NextResponse.json({ task: hydrated });
    }

    return NextResponse.json({ error: "Unsupported intent" }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/tasks/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: RouteContext) {
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!actor.canAssignTasks && !actor.canDeleteTasks) {
      return NextResponse.json({ error: "Super Admin permission required" }, { status: 403 });
    }

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
    }

    const deleted = await AssignedTask.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    await Promise.all([
      TaskCycleLog.deleteMany({ taskId: id }),
      TaskNotification.deleteMany({ taskId: id }),
    ]);

    await recordAuditLog({
      req,
      actorId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "DELETE",
      module: "TASKS",
      targetId: id,
      targetLabel: deleted.description.slice(0, 60),
      description: `Deleted assigned task "${deleted.description}"`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/tasks/[id] failed:", err);
    return NextResponse.json({ error: "Failed to delete task" }, { status: 500 });
  }
}
