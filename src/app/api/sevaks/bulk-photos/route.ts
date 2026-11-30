import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import { recordAuditLog } from "@/lib/auditLogger";
import Sevak from "@/models/Sevak";

function getCloudinarySigner() {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME ||
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });

  return { cloudName, apiKey, apiSecret };
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const { searchParams } = new URL(req.url);
  const batch = (searchParams.get("batch") || "").trim().toUpperCase();
  const folder = "ytk/bulk_photos";

  const filter = batch ? { talimBatch: batch } : {};
  const docs = await Sevak.find(filter)
    .select(
      "ytkId rollNumber talimBatch personal.firstName personal.middleName personal.lastName personal.sevakPhotoUrl personal.latestPhotoUrl"
    )
    .sort({ rollNumber: 1 })
    .lean<
      Array<{
        _id: unknown;
        ytkId?: string;
        rollNumber?: number;
        talimBatch?: string;
        personal?: {
          firstName?: string;
          middleName?: string;
          lastName?: string;
          sevakPhotoUrl?: string;
          latestPhotoUrl?: string;
        };
      }>
    >();

  const sevaks = docs.map((s) => ({
    _id: String(s._id),
    ytkId: String(s.ytkId || "").trim(),
    rollNumber: Number(s.rollNumber || 0),
    talimBatch: String(s.talimBatch || ""),
    fullName: [
      s.personal?.firstName,
      s.personal?.middleName,
      s.personal?.lastName,
    ]
      .filter(Boolean)
      .join(" "),
    sevakPhotoUrl: s.personal?.sevakPhotoUrl || "",
    latestPhotoUrl: s.personal?.latestPhotoUrl || "",
  }));

  const cfg = getCloudinarySigner();
  const timestamp = Math.round(Date.now() / 1000);
  const uploadAuth = cfg
    ? {
        cloudName: cfg.cloudName,
        apiKey: cfg.apiKey,
        timestamp,
        folder,
        signature: cloudinary.utils.api_sign_request(
          { folder, timestamp },
          cfg.apiSecret
        ),
      }
    : null;

  return NextResponse.json({ sevaks, uploadAuth });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const body = (await req.json()) as {
    targetField?: "latestPhotoUrl" | "sevakPhotoUrl" | "both";
    updates?: Array<{ sevakId: string; url: string }>;
  };

  const targetField =
    body.targetField === "sevakPhotoUrl" || body.targetField === "latestPhotoUrl"
      ? body.targetField
      : "both";

  const rawUpdates = Array.isArray(body.updates) ? body.updates : [];
  const validUpdates = rawUpdates.filter(
    (u) =>
      u &&
      mongoose.Types.ObjectId.isValid(u.sevakId) &&
      typeof u.url === "string" &&
      u.url.startsWith("http")
  );

  if (validUpdates.length === 0) {
    return NextResponse.json(
      { error: "No valid photo updates provided." },
      { status: 400 }
    );
  }

  const ops = validUpdates.map((u) => {
    const setFields: Record<string, string> =
      targetField === "both"
        ? {
            "personal.latestPhotoUrl": u.url,
            "personal.sevakPhotoUrl": u.url,
          }
        : {
            [`personal.${targetField}`]: u.url,
          };

    return {
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(u.sevakId) },
        update: { $set: setFields },
      },
    };
  });

  const result = await Sevak.bulkWrite(ops, { ordered: false });

  await recordAuditLog({
    session,
    req,
    action: "UPDATE",
    module: "BULK_PHOTOS",
    description: `Bulk uploaded/updated ${result.modifiedCount} Sevak photo(s) (matched ${result.matchedCount}, field: ${targetField})`,
    metadata: {
      targetField,
      submittedCount: validUpdates.length,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    },
  });

  return NextResponse.json({
    success: true,
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
  });
}
