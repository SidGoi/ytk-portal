import mongoose from "mongoose";
import {
  generateVAPIDKeys,
  sendNotification,
  setVapidDetails,
} from "web-push";
import { connectDB } from "@/lib/db";
import PushConfig from "@/models/PushConfig";
import PushSubscription from "@/models/PushSubscription";

interface VapidDetails {
  publicKey: string;
  privateKey: string;
  subject: string;
}

const globalForVapid = globalThis as typeof globalThis & {
  __ytkVapidCache?: VapidDetails;
};

/**
 * Resolves VAPID credentials from environment variables or auto-generates and
 * persists a permanent VAPID keypair in MongoDB so push works out-of-the-box.
 */
export async function ensureVapidConfig(): Promise<VapidDetails> {
  if (globalForVapid.__ytkVapidCache) {
    return globalForVapid.__ytkVapidCache;
  }

  const envPub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const envSub =
    process.env.VAPID_SUBJECT?.trim() || "mailto:admin@ytkportal.local";

  if (envPub && envPriv) {
    const resolved = { publicKey: envPub, privateKey: envPriv, subject: envSub };
    globalForVapid.__ytkVapidCache = resolved;
    return resolved;
  }

  await connectDB();
  let doc = await PushConfig.findOne({ key: "YTK_VAPID" }).lean<{
    publicKey?: string;
    privateKey?: string;
    subject?: string;
  } | null>();

  if (!doc?.publicKey || !doc?.privateKey) {
    const generated = generateVAPIDKeys();
    doc = await PushConfig.findOneAndUpdate(
      { key: "YTK_VAPID" },
      {
        $setOnInsert: {
          key: "YTK_VAPID",
          publicKey: generated.publicKey,
          privateKey: generated.privateKey,
          subject: envSub,
        },
      },
      { upsert: true, new: true }
    ).lean<{ publicKey?: string; privateKey?: string; subject?: string } | null>();
  }

  const resolved: VapidDetails = {
    publicKey: doc?.publicKey || "",
    privateKey: doc?.privateKey || "",
    subject: doc?.subject || envSub,
  };
  if (resolved.publicKey && resolved.privateKey) {
    globalForVapid.__ytkVapidCache = resolved;
  }
  return resolved;
}

export async function getPublicVapidKey(): Promise<string> {
  const cfg = await ensureVapidConfig();
  return cfg.publicKey;
}

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  taskId?: string | null;
}

/**
 * Dispatches real background Web Push alerts to all registered Android, iOS PWA,
 * and Desktop subscriptions belonging to `userId`.
 */
export async function sendWebPushToUser(
  userId: string,
  payload: WebPushPayload
): Promise<{ sent: number; failed: number }> {
  try {
    await connectDB();
    const subscriptions = await PushSubscription.find({
      userId,
      isActive: true,
    }).lean<
      Array<{
        _id: mongoose.Types.ObjectId;
        endpoint: string;
        keys: { p256dh: string; auth: string };
      }>
    >();

    if (subscriptions.length === 0) {
      return { sent: 0, failed: 0 };
    }

    const vapid = await ensureVapidConfig();
    if (!vapid.publicKey || !vapid.privateKey) {
      return { sent: 0, failed: subscriptions.length };
    }

    setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
    const jsonPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || "/tasks",
      tag: payload.tag || "ytk-task-alert",
      taskId: payload.taskId || null,
    });

    const usedIds: mongoose.Types.ObjectId[] = [];
    const expiredIds: mongoose.Types.ObjectId[] = [];

    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.keys.p256dh,
                auth: sub.keys.auth,
              },
            },
            jsonPayload,
            { TTL: 86_400, urgency: "high" }
          );
          usedIds.push(sub._id);
          return true;
        } catch (err: unknown) {
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          // 404 / 410 indicate expired or revoked browser push endpoint; prune cleanly
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub._id);
          }
          throw err;
        }
      })
    );

    if (usedIds.length > 0 || expiredIds.length > 0) {
      await Promise.all([
        usedIds.length > 0
          ? PushSubscription.updateMany(
              { _id: { $in: usedIds } },
              { $set: { lastUsedAt: new Date() } }
            )
          : Promise.resolve(),
        expiredIds.length > 0
          ? PushSubscription.deleteMany({ _id: { $in: expiredIds } })
          : Promise.resolve(),
      ]);
    }

    let sent = 0;
    let failed = 0;
    for (const r of results) {
      if (r.status === "fulfilled") sent += 1;
      else failed += 1;
    }
    return { sent, failed };
  } catch (err) {
    console.error("sendWebPushToUser failed:", err);
    return { sent: 0, failed: 1 };
  }
}
