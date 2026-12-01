import { NextResponse, connection } from "next/server";
import { getLiveTaskActor } from "@/lib/taskHelpers";
import { getPublicVapidKey } from "@/lib/webPushServer";
import PushSubscription from "@/models/PushSubscription";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

function detectDeviceType(ua: string): "ios" | "android" | "desktop" | "unknown" {
  const lower = ua.toLowerCase();
  if (/iphone|ipad|ipod/.test(lower)) return "ios";
  if (/android/.test(lower)) return "android";
  if (/windows|macintosh|linux/.test(lower)) return "desktop";
  return "unknown";
}

export async function GET() {
  await connection();
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [publicKey, subscriptionCount] = await Promise.all([
      getPublicVapidKey(),
      PushSubscription.countDocuments({ userId: actor.id, isActive: true }),
    ]);

    return NextResponse.json(
      { publicKey, subscriptionCount },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/push/subscribe failed:", err);
    return NextResponse.json(
      { error: "Failed to initialize push settings" },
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

    const body = (await req.json()) as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
      deviceType?: "ios" | "android" | "desktop" | "unknown";
    };

    const endpoint = String(body.endpoint || "").trim();
    const p256dh = String(body.keys?.p256dh || "").trim();
    const authKey = String(body.keys?.auth || "").trim();

    if (!endpoint || !/^https:\/\//i.test(endpoint) || !p256dh || !authKey) {
      return NextResponse.json(
        { error: "Valid HTTPS push subscription endpoint and keys are required." },
        { status: 400 }
      );
    }

    const ua = (req.headers.get("user-agent") || "").slice(0, 240);
    const deviceType = body.deviceType || detectDeviceType(ua);

    await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        $set: {
          userId: actor.id,
          endpoint,
          keys: { p256dh, auth: authKey },
          deviceType,
          userAgent: ua,
          isActive: true,
          lastUsedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    const subscriptionCount = await PushSubscription.countDocuments({
      userId: actor.id,
      isActive: true,
    });

    return NextResponse.json({ ok: true, subscriptionCount });
  } catch (err) {
    console.error("POST /api/push/subscribe failed:", err);
    return NextResponse.json(
      { error: "Failed to register device notification subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const actor = await getLiveTaskActor();
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { endpoint?: string };
    const endpoint = String(body.endpoint || "").trim();

    if (endpoint) {
      await PushSubscription.deleteMany({ endpoint, userId: actor.id });
    } else {
      await PushSubscription.deleteMany({ userId: actor.id });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/push/subscribe failed:", err);
    return NextResponse.json(
      { error: "Failed to remove device subscription" },
      { status: 500 }
    );
  }
}
