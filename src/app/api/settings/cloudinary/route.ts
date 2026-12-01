import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { recordAuditLog } from "@/lib/auditLogger";
import {
  cleanCredentialValue,
  invalidateCloudinaryCache,
  isPlaceholderCredential,
  resolveCloudinaryConfigWithDiagnostics,
  testCloudinaryCredentials,
  type CloudinaryDiagnostics,
} from "@/lib/cloudinaryConfig";
import StorageConfig from "@/models/StorageConfig";

function serializeDiagnostics(diag: CloudinaryDiagnostics) {
  return {
    configured: diag.configured,
    source: diag.source,
    cloudName: diag.cloudName,
    maskedApiKey: diag.maskedApiKey,
    hasSecret: diag.hasSecret,
    issue: diag.issue,
    envStatus: diag.envStatus,
    placeholderVars: diag.placeholderVars,
    missingVars: diag.missingVars,
    dbConfigured: diag.dbConfigured,
    dbUpdatedAt: diag.dbUpdatedAt,
    dbUpdatedBy: diag.dbUpdatedBy,
  };
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as { role?: string }).role;
    if (role !== "SUPER_ADMIN" && role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const diag = await resolveCloudinaryConfigWithDiagnostics();
    return NextResponse.json(serializeDiagnostics(diag), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err: unknown) {
    console.error("GET /api/settings/cloudinary error:", err);
    return NextResponse.json(
      { error: "Failed to inspect Cloudinary configuration" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as { role?: string }).role;
    if (role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Only Super Admin can update or verify Cloudinary credentials." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      cloudName?: string;
      apiKey?: string;
      apiSecret?: string;
    };

    if (body.action === "verify") {
      const diag = await resolveCloudinaryConfigWithDiagnostics();
      if (!diag.config) {
        return NextResponse.json(
          {
            verified: false,
            error:
              diag.issue || "Cloudinary credentials are missing or invalid.",
            status: serializeDiagnostics(diag),
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const ping = await testCloudinaryCredentials(diag.config);
      return NextResponse.json(
        {
          verified: ping.ok,
          error: ping.ok ? null : ping.error || "Cloudinary verification failed.",
          status: serializeDiagnostics(diag),
        },
        {
          status: ping.ok ? 200 : 400,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const cloudName = cleanCredentialValue(body.cloudName);
    const apiKey = cleanCredentialValue(body.apiKey);
    const apiSecret = cleanCredentialValue(body.apiSecret);

    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json(
        { error: "Cloud Name, API Key, and API Secret are all required." },
        { status: 400 }
      );
    }

    if (
      isPlaceholderCredential(cloudName) ||
      isPlaceholderCredential(apiKey) ||
      isPlaceholderCredential(apiSecret)
    ) {
      return NextResponse.json(
        {
          error:
            "Placeholder values like 'your_api_key' cannot be saved. Enter your real Cloudinary credentials.",
        },
        { status: 400 }
      );
    }

    const ping = await testCloudinaryCredentials({ cloudName, apiKey, apiSecret });
    if (!ping.ok) {
      return NextResponse.json(
        {
          error: `Cloudinary rejected these credentials: ${
            ping.error || "Invalid API key, secret, or cloud name."
          }`,
        },
        { status: 400 }
      );
    }

    await connectDB();
    await StorageConfig.findOneAndUpdate(
      { key: "CLOUDINARY" },
      {
        $set: {
          key: "CLOUDINARY",
          cloudName,
          apiKey,
          apiSecret,
          updatedByName: session.user.name || "Super Admin",
          updatedByEmail: (session.user.email || "").toLowerCase(),
        },
      },
      { upsert: true, new: true }
    );

    invalidateCloudinaryCache();

    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "SETTINGS",
      targetId: "CLOUDINARY",
      targetLabel: `Cloudinary (${cloudName})`,
      description: `Verified and saved Cloud Media Storage credentials for cloud "${cloudName}".`,
      metadata: { cloudName },
    });

    const updatedDiag = await resolveCloudinaryConfigWithDiagnostics();
    return NextResponse.json(
      {
        saved: true,
        status: serializeDiagnostics(updatedDiag),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("POST /api/settings/cloudinary error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to save Cloudinary credentials",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = (session.user as { role?: string }).role;
    if (role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Only Super Admin can clear saved database credentials." },
        { status: 403 }
      );
    }

    await connectDB();
    await StorageConfig.deleteOne({ key: "CLOUDINARY" });
    invalidateCloudinaryCache();

    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "SETTINGS",
      targetId: "CLOUDINARY",
      targetLabel: "Cloud Media Storage (Database Fallback)",
      description: "Removed database-stored Cloudinary fallback credentials.",
    });

    const diag = await resolveCloudinaryConfigWithDiagnostics();
    return NextResponse.json(
      {
        deleted: true,
        status: serializeDiagnostics(diag),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("DELETE /api/settings/cloudinary error:", err);
    return NextResponse.json(
      { error: "Failed to remove saved Cloudinary credentials" },
      { status: 500 }
    );
  }
}
