import { NextResponse, connection } from "next/server";
import mongoose from "mongoose";
import { recordAuditLog } from "@/lib/auditLogger";
import { categoryFilter } from "@/lib/masterRegistry";
import MasterItem, { type IMasterValue } from "@/models/MasterItem";
import AssignedTask, {
  type AssignedTaskFrequency,
  type AssignedTaskType,
} from "@/models/AssignedTask";
import User from "@/models/User";
import {
  buildUserMap,
  createTaskNotification,
  formatTaskActorLabel,
  getLiveTaskActor,
  hydrateAssignedTasks,
  listActivePortalUsers,
  type RawAssignedTaskDoc,
} from "@/lib/taskHelpers";
import {
  ensureRecurringTaskRefreshIST,
  getCycleKeyForFrequency,
} from "@/lib/taskRollover";
import {
  DEFAULT_REFRESH_TIME_IST,
  normalizeRefreshTimeIST,
} from "@/lib/taskTime";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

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

export async function GET() {
  await connection();
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!actor.canAssignTasks) {
      return NextResponse.json(
        { error: "Super Admin permission required" },
        { status: 403 }
      );
    }

    const rollover = await ensureRecurringTaskRefreshIST();

    const [docs, userMap, users, masterDocs] = await Promise.all([
      AssignedTask.find({})
        .sort({ status: 1, createdAt: -1 })
        .lean<RawAssignedTaskDoc[]>(),
      buildUserMap(),
      listActivePortalUsers(),
      MasterItem.find({
        $or: [
          { categoryKey: { $in: ["EVENT", "TASK_DESCRIPTION"] } },
          { category: { $in: ["EVENT", "TASK_DESCRIPTION"] } },
        ],
      })
        .select("categoryKey category items")
        .lean<
          Array<{
            categoryKey?: string;
            category?: string;
            items?: IMasterValue[];
          }>
        >(),
    ]);

    const extractMasterOptions = (catKey: string) => {
      const doc = masterDocs.find(
        (d) =>
          String(d.categoryKey || d.category || "")
            .trim()
            .toUpperCase() === catKey
      );
      return (doc?.items || [])
        .filter((it) => it.isActive !== false)
        .map((it) => ({ _id: String(it._id), name: it.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
    };

    const tasks = await hydrateAssignedTasks(docs, userMap);
    const events = extractMasterOptions("EVENT");
    const taskDescriptions = extractMasterOptions("TASK_DESCRIPTION");

    return NextResponse.json(
      { rollover, tasks, users, events, taskDescriptions },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/tasks/assign failed:", err);
    return NextResponse.json(
      { error: "Failed to load task assignments" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!actor.canAssignTasks) {
      return NextResponse.json(
        { error: "Super Admin permission required" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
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
    };

    const taskType: AssignedTaskType =
      body.taskType === "EVENT_BASED" ? "EVENT_BASED" : "TASK";
    const frequency: AssignedTaskFrequency =
      body.frequency === "DAILY" || body.frequency === "WEEKLY"
        ? body.frequency
        : "ONE_TIME";
    const refreshTimeIST =
      frequency === "ONE_TIME"
        ? DEFAULT_REFRESH_TIME_IST
        : normalizeRefreshTimeIST(body.refreshTimeIST);
    const description = String(body.description || "").trim();
    const note = String(body.note || "").trim();
    const assignedTo = String(body.assignedTo || "").trim();

    if (!description) {
      return NextResponse.json(
        { error: "Task description is required." },
        { status: 400 }
      );
    }
    const isAllUsers = assignedTo.toUpperCase() === "ALL";
    let targetUsers: Array<{
      _id: mongoose.Types.ObjectId;
      name?: string;
      email?: string;
    }> = [];

    if (isAllUsers) {
      targetUsers = await User.find({ isActive: { $ne: false } })
        .select("_id name email")
        .sort({ name: 1 })
        .lean<
          Array<{ _id: mongoose.Types.ObjectId; name?: string; email?: string }>
        >();
      if (targetUsers.length === 0) {
        return NextResponse.json(
          { error: "No active users found to assign this task." },
          { status: 400 }
        );
      }
    } else {
      if (!mongoose.Types.ObjectId.isValid(assignedTo)) {
        return NextResponse.json(
          { error: "Please select a valid User to assign this task." },
          { status: 400 }
        );
      }

      const assignee = await User.findById(assignedTo)
        .select("_id name email isActive")
        .lean<{
          _id: mongoose.Types.ObjectId;
          name?: string;
          email?: string;
          isActive?: boolean;
        } | null>();
      if (!assignee || assignee.isActive === false) {
        return NextResponse.json(
          { error: "Selected user is unavailable or disabled." },
          { status: 400 }
        );
      }
      targetUsers = [assignee];
    }

    let eventId: string | null = null;
    let eventName = "";
    if (taskType === "EVENT_BASED") {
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

    const hasDeadline = Boolean(body.hasDeadline);
    const deadlineAt = parseIstDeadline(
      hasDeadline,
      body.deadlineDate,
      body.deadlineTime
    );
    if (hasDeadline && !deadlineAt) {
      return NextResponse.json(
        { error: "Please select a valid Deadline Date." },
        { status: 400 }
      );
    }

    const now = new Date();
    const currentCycleKey = getCycleKeyForFrequency(frequency, now, refreshTimeIST);

    const createdDocs = await AssignedTask.insertMany(
      targetUsers.map((u) => ({
        taskType,
        eventId,
        eventName,
        frequency,
        refreshTimeIST,
        description,
        note,
        assignedTo: u._id,
        assignedBy: actor.id,
        hasDeadline,
        deadlineAt,
        status: "PENDING",
        currentCycleKey,
      }))
    );

    const actorLabel = formatTaskActorLabel(actor.name, actor.role);
    const eventPrefix =
      taskType === "EVENT_BASED" && eventName ? `[Event: ${eventName}] ` : "";
    await Promise.all(
      createdDocs.map((doc) =>
        createTaskNotification({
          recipientId: doc.assignedTo,
          taskId: doc._id,
          type: "TASK_ASSIGNED",
          title:
            taskType === "EVENT_BASED"
              ? "New Event Task Assigned"
              : "New Task Assigned",
          message: `${actorLabel} assigned you for '${eventPrefix}${description}'.`,
          eventName,
          frequency,
          actorName: actor.name,
        })
      )
    );

    await recordAuditLog({
      req,
      actorId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "CREATE",
      module: "TASKS",
      targetId: createdDocs[0]?._id?.toString() || "",
      targetLabel: description.slice(0, 60),
      description: isAllUsers
        ? `Assigned ${frequency} ${taskType} task "${description}" to ALL active users (${createdDocs.length} users)`
        : `Assigned ${frequency} ${taskType} task "${description}" to ${
            targetUsers[0]?.name || targetUsers[0]?.email || "User"
          }`,
    });

    const userMap = await buildUserMap();
    const hydratedTasks = await hydrateAssignedTasks(
      createdDocs.map((d) => d.toObject() as unknown as RawAssignedTaskDoc),
      userMap
    );

    return NextResponse.json(
      {
        task: hydratedTasks[0],
        tasks: hydratedTasks,
        assignedCount: hydratedTasks.length,
        allUsers: isAllUsers,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/tasks/assign failed:", err);
    return NextResponse.json(
      { error: "Failed to assign task" },
      { status: 500 }
    );
  }
}
