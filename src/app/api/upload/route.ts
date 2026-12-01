import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  resolveCloudinaryConfigWithDiagnostics,
  signUploadWithConfig,
  tryBuildEmbeddedImageFallback,
  uploadBufferToCloudinary,
} from "@/lib/cloudinaryConfig";

export const maxDuration = 60;

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object") {
    const obj = err as { message?: unknown; error?: { message?: unknown } };
    if (typeof obj.message === "string" && obj.message) return obj.message;
    if (typeof obj.error?.message === "string" && obj.error.message) {
      return obj.error.message;
    }
  }
  return fallback;
}

// Returns a short-lived signed Cloudinary payload so the client can upload directly
// (avoids Vercel 4.5MB serverless body limits and Next.js FormData buffering issues).
export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const folder = String(searchParams.get("folder") || "ytk/uploads").trim();
    const diag = await resolveCloudinaryConfigWithDiagnostics();
    if (!diag.config) {
      return NextResponse.json(
        {
          code: "CLOUDINARY_UNCONFIGURED",
          error:
            diag.issue || "Cloudinary credentials are missing or invalid.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const signed = signUploadWithConfig(diag.config, folder);
    return NextResponse.json(signed, { headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to generate upload signature") },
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

    const diag = await resolveCloudinaryConfigWithDiagnostics();

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch (parseErr: unknown) {
      console.error("POST /api/upload formData parse error:", parseErr);
      return NextResponse.json(
        {
          error:
            "Unable to read uploaded file body. Please try a smaller file or retry.",
        },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    const folder = String(formData.get("folder") || "ytk/uploads").trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No valid file provided" }, { status: 400 });
    }

    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File size must be under 15 MB" },
        { status: 400 }
      );
    }

    if (!diag.config) {
      const embedded = await tryBuildEmbeddedImageFallback(file, diag);
      if (embedded) {
        return NextResponse.json({
          url: embedded.url,
          fallback: "embedded",
          warning: embedded.warning,
        });
      }
      return NextResponse.json(
        {
          code: "CLOUDINARY_UNCONFIGURED",
          error:
            diag.issue || "Cloudinary credentials are missing or invalid.",
        },
        { status: 503 }
      );
    }

    const bytes = await file.arrayBuffer();
    const result = await uploadBufferToCloudinary(Buffer.from(bytes), folder);

    return NextResponse.json({
      url: result.secure_url,
      publicId: result.public_id,
      format: result.format,
    });
  } catch (error: unknown) {
    console.error("POST /api/upload error:", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to upload file to Cloudinary") },
      { status: 500 }
    );
  }
}
