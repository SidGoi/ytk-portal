import { NextResponse, connection } from "next/server";
import mongoose from "mongoose";
import TaskNotification from "@/models/TaskNotification";
import { getLiveTaskActor } from "@/lib/taskHelpers";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  await connection();
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [notifications, unreadCount] = await Promise.all([
      TaskNotification.find({ recipientId: actor.id })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
      TaskNotification.countDocuments({ recipientId: actor.id, isRead: false }),
    ]);

    return NextResponse.json(
      {
        unreadCount,
        notifications: notifications.map((n) => ({
          _id: n._id.toString(),
          taskId: n.taskId ? n.taskId.toString() : null,
          type: n.type,
          title: n.title,
          message: n.message,
          eventName: n.eventName || "",
          frequency: n.frequency || "ONE_TIME",
          actorName: n.actorName || "",
          isRead: Boolean(n.isRead),
          createdAt: n.createdAt
            ? new Date(n.createdAt).toISOString()
            : new Date().toISOString(),
        })),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/task-notifications failed:", err);
    return NextResponse.json(
      { error: "Failed to load notifications" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      markAllRead?: boolean;
      notificationId?: string;
    };

    const now = new Date();
    if (body.markAllRead) {
      await TaskNotification.updateMany(
        { recipientId: actor.id, isRead: false },
        { $set: { isRead: true, readAt: now } }
      );
    } else if (
      body.notificationId &&
      mongoose.Types.ObjectId.isValid(body.notificationId)
    ) {
      await TaskNotification.findOneAndUpdate(
        { _id: body.notificationId, recipientId: actor.id },
        { $set: { isRead: true, readAt: now } }
      );
    }

    const unreadCount = await TaskNotification.countDocuments({
      recipientId: actor.id,
      isRead: false,
    });

    return NextResponse.json({ ok: true, unreadCount });
  } catch (err) {
    console.error("PATCH /api/task-notifications failed:", err);
    return NextResponse.json(
      { error: "Failed to update notifications" },
      { status: 500 }
    );
  }
}
