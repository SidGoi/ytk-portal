import { NextResponse, connection } from "next/server";
import AssignedTask from "@/models/AssignedTask";
import { ensureRecurringTaskRefreshIST } from "@/lib/taskRollover";
import {
  buildUserMap,
  getLiveTaskActor,
  hydrateAssignedTasks,
  type RawAssignedTaskDoc,
} from "@/lib/taskHelpers";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  await connection();
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!actor.canViewTasks) {
      return NextResponse.json({ error: "Permission denied" }, { status: 403 });
    }

    const rollover = await ensureRecurringTaskRefreshIST();

    const [docs, userMap] = await Promise.all([
      AssignedTask.find({ assignedTo: actor.id })
        .sort({ status: 1, hasDeadline: -1, deadlineAt: 1, createdAt: -1 })
        .lean<RawAssignedTaskDoc[]>(),
      buildUserMap(),
    ]);

    const tasks = await hydrateAssignedTasks(docs, userMap);

    return NextResponse.json(
      {
        rollover,
        tasks,
        viewer: {
          id: actor.id,
          name: actor.name,
          canEditTasks: actor.canEditTasks,
          canAssignTasks: actor.canAssignTasks,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/tasks failed:", err);
    return NextResponse.json({ error: "Failed to load tasks" }, { status: 500 });
  }
}
