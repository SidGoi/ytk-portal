import { NextResponse } from "next/server";
import { getLiveTaskActor } from "@/lib/taskHelpers";
import { sendWebPushToUser } from "@/lib/webPushServer";

export async function POST() {
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await sendWebPushToUser(actor.id, {
      title: "YTK Portal Device Alerts Active",
      body: `Push notifications are working on your device for ${actor.name}.`,
      url: "/tasks",
      tag: "ytk-push-test",
    });

    if (result.sent === 0) {
      return NextResponse.json(
        {
          error:
            "No active device push subscription found. Enable Device Push Alerts on this phone or browser first.",
          ...result,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("POST /api/push/test failed:", err);
    return NextResponse.json(
      { error: "Failed to send test push notification" },
      { status: 500 }
    );
  }
}
