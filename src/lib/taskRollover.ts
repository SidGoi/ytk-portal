import mongoose from "mongoose";
import AssignedTask, { type AssignedTaskFrequency } from "@/models/AssignedTask";
import TaskCycleLog from "@/models/TaskCycleLog";
import User from "@/models/User";

// 4:00 AM IST cutoff: IST = UTC+5:30 (+19,800,000 ms).
// Shifting by +5h30m - 4h00m = +1h30m (+5,400,000 ms) aligns UTC midnight with 4:00 AM IST.
const IST_4AM_SHIFT_MS = 5_400_000;
const DAY_MS = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Daily cycle key ("YYYY-MM-DD") anchored to 4:00 AM IST. */
export function getDailyCycleKeyIST(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + IST_4AM_SHIFT_MS);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(
    shifted.getUTCDate()
  )}`;
}

/** ISO week key ("YYYY-Www") anchored to Monday 4:00 AM IST. */
export function getWeeklyCycleKeyIST(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + IST_4AM_SHIFT_MS);
  const utc = new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate())
  );
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${utc.getUTCFullYear()}-W${pad2(weekNo)}`;
}

export function getCycleKeyForFrequency(
  frequency: AssignedTaskFrequency,
  date: Date = new Date()
): string {
  if (frequency === "DAILY") return getDailyCycleKeyIST(date);
  if (frequency === "WEEKLY") return getWeeklyCycleKeyIST(date);
  return "ONCE";
}

export function formatCycleDateLabel(
  frequency: AssignedTaskFrequency,
  cycleKey: string
): string {
  if (frequency === "ONE_TIME" || cycleKey === "ONCE") return "One-Time";
  if (frequency === "DAILY" && /^\d{4}-\d{2}-\d{2}$/.test(cycleKey)) {
    const [y, m, d] = cycleKey.split("-").map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    return utcDate.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  const weekMatch = cycleKey.match(/^(\d{4})-W(\d{2})$/);
  if (weekMatch) {
    return `Week ${weekMatch[2]} (${weekMatch[1]})`;
  }
  return cycleKey;
}

function enumerateDailyKeysBetween(fromKey: string, targetKey: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromKey) || !/^\d{4}-\d{2}-\d{2}$/.test(targetKey)) {
    return [];
  }
  if (fromKey >= targetKey) return [];
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = targetKey.split("-").map(Number);
  let cursor = Date.UTC(fy, fm - 1, fd);
  const end = Date.UTC(ty, tm - 1, td);
  const out: string[] = [];
  let steps = 0;
  while (cursor < end && steps < 90) {
    const d = new Date(cursor);
    out.push(
      `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
    );
    cursor += DAY_MS;
    steps += 1;
  }
  return out;
}

function isoWeekMondayUtc(year: number, week: number): number {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const mondayWeek1 = jan4.getTime() - (jan4Day - 1) * DAY_MS;
  return mondayWeek1 + (week - 1) * 7 * DAY_MS;
}

function enumerateWeeklyKeysBetween(fromKey: string, targetKey: string): string[] {
  const fm = fromKey.match(/^(\d{4})-W(\d{2})$/);
  const tm = targetKey.match(/^(\d{4})-W(\d{2})$/);
  if (!fm || !tm || fromKey >= targetKey) return [];
  let cursor = isoWeekMondayUtc(Number(fm[1]), Number(fm[2]));
  const end = isoWeekMondayUtc(Number(tm[1]), Number(tm[2]));
  const out: string[] = [];
  let steps = 0;
  while (cursor < end && steps < 26) {
    const d = new Date(cursor);
    out.push(getWeeklyCycleKeyIST(new Date(d.getTime() + 6 * 3_600_000)));
    cursor += 7 * DAY_MS;
    steps += 1;
  }
  return out;
}

/**
 * Refreshes Daily tasks every morning at 4:00 AM IST and Weekly tasks every Monday 4:00 AM IST.
 * Persists missed cycles (`NOT_COMPLETED`) and completed cycles (`COMPLETED`) cleanly into TaskCycleLog
 * so both Super Admin and assigned users can inspect incomplete dates ("Date Task Not Completed").
 */
export async function ensureRecurringTaskRefreshIST(
  now: Date = new Date()
): Promise<{ refreshedCount: number; dailyKey: string; weeklyKey: string }> {
  const dailyKey = getDailyCycleKeyIST(now);
  const weeklyKey = getWeeklyCycleKeyIST(now);

  const recurringTasks = await AssignedTask.find({
    $or: [
      { frequency: "DAILY", currentCycleKey: { $lt: dailyKey } },
      { frequency: "WEEKLY", currentCycleKey: { $lt: weeklyKey } },
    ],
  }).lean<
    Array<{
      _id: mongoose.Types.ObjectId;
      assignedTo: mongoose.Types.ObjectId;
      taskType: "TASK" | "EVENT_BASED";
      eventName?: string;
      frequency: "ONE_TIME" | "DAILY" | "WEEKLY";
      description: string;
      status: "PENDING" | "COMPLETED";
      currentCycleKey: string;
      completedAt?: Date | null;
      deadlineAt?: Date | null;
    }>
  >();

  if (recurringTasks.length === 0) {
    return { refreshedCount: 0, dailyKey, weeklyKey };
  }

  const userIds = Array.from(new Set(recurringTasks.map((t) => String(t.assignedTo))));
  const users = await User.find({ _id: { $in: userIds } })
    .select("name email")
    .lean<Array<{ _id: { toString(): string }; name?: string; email?: string }>>();
  const userMap = new Map<string, string>();
  for (const u of users) {
    userMap.set(u._id.toString(), u.name?.trim() || u.email || "User");
  }

  let refreshedCount = 0;

  for (const task of recurringTasks) {
    const targetKey = task.frequency === "WEEKLY" ? weeklyKey : dailyKey;
    if (task.currentCycleKey >= targetKey) continue;

    // Atomically lock rollover on previous cycleKey so concurrent requests never double-process
    const locked = await AssignedTask.findOneAndUpdate(
      { _id: task._id, currentCycleKey: task.currentCycleKey },
      {
        $set: {
          currentCycleKey: targetKey,
          status: "PENDING",
          completedAt: null,
          completedBy: null,
        },
      },
      { new: false }
    );
    if (!locked) continue;

    const missedOrDoneCycles =
      task.frequency === "WEEKLY"
        ? enumerateWeeklyKeysBetween(task.currentCycleKey, targetKey)
        : enumerateDailyKeysBetween(task.currentCycleKey, targetKey);

    const assigneeName = userMap.get(String(task.assignedTo)) || "User";

    for (let i = 0; i < missedOrDoneCycles.length; i++) {
      const cycleKey = missedOrDoneCycles[i];
      const wasPrevCycle = i === 0;
      const logStatus =
        wasPrevCycle && task.status === "COMPLETED" ? "COMPLETED" : "NOT_COMPLETED";

      await TaskCycleLog.findOneAndUpdate(
        { taskId: task._id, cycleKey },
        {
          $setOnInsert: {
            taskId: task._id,
            assignedTo: task.assignedTo,
            assignedToName: assigneeName,
            taskType: task.taskType,
            eventName: task.eventName || "",
            frequency: task.frequency,
            description: task.description,
            cycleKey,
            cycleDateLabel: formatCycleDateLabel(task.frequency, cycleKey),
            status: logStatus,
            completedAt: logStatus === "COMPLETED" ? task.completedAt || null : null,
            deadlineAt: wasPrevCycle ? task.deadlineAt || null : null,
          },
        },
        { upsert: true }
      );
    }

    refreshedCount += 1;
  }

  return { refreshedCount, dailyKey, weeklyKey };
}
