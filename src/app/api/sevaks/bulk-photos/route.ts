import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import { recordAuditLog } from "@/lib/auditLogger";
import {
  resolveCloudinaryConfigWithDiagnostics,
  signUploadWithConfig,
} from "@/lib/cloudinaryConfig";
import Sevak from "@/models/Sevak";

export const maxDuration = 60;

export async function GET(req: Request) {
  try {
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

    const diag = await resolveCloudinaryConfigWithDiagnostics();
    const uploadAuth = diag.config
      ? signUploadWithConfig(diag.config, folder)
      : null;

    return NextResponse.json(
      {
        sevaks,
        uploadAuth,
        cloudinaryConfigured: Boolean(diag.config),
        uploadConfigNotice: diag.config ? null : diag.issue,
        uploadConfigError: null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("GET /api/sevaks/bulk-photos error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Sevak ID index." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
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
        (u.url.startsWith("http") ||
          (u.url.startsWith("data:image/") && u.url.length <= 800_000))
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

    try {
      revalidatePath("/");
      revalidatePath("/sevaks");
    } catch {
      // Ignore revalidation errors outside request cache context
    }

    return NextResponse.json({
      success: true,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    });
  } catch (err: unknown) {
    console.error("POST /api/sevaks/bulk-photos error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save bulk photo updates." },
      { status: 500 }
    );
  }
}
