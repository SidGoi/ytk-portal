import { NextResponse } from "next/server";
import { validateInviteToken } from "@/lib/registrationInvite";
import {
  resolveCloudinaryConfigWithDiagnostics,
  signUploadWithConfig,
  tryBuildEmbeddedImageFallback,
  uploadBufferToCloudinary,
} from "@/lib/cloudinaryConfig";

const ALLOWED_FOLDERS = new Set([
  "ytk/sevak_photos",
  "ytk/latest_photos",
  "ytk/bapa_interactions",
]);

export const maxDuration = 60;

function sanitizeFolder(raw: string | null): string {
  const folder = String(raw || "ytk/sevak_photos").trim();
  return ALLOWED_FOLDERS.has(folder) ? folder : "ytk/sevak_photos";
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const token =
      req.headers.get("x-register-token") || searchParams.get("token") || "";
    const check = await validateInviteToken(token);
    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const folder = sanitizeFolder(searchParams.get("folder"));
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
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare upload" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const fd = await req.formData();
    const token =
      req.headers.get("x-register-token") ||
      searchParams.get("token") ||
      String(fd.get("token") || "");

    const check = await validateInviteToken(token);
    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const diag = await resolveCloudinaryConfigWithDiagnostics();

    const file = fd.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }
    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File exceeds 15 MB limit." },
        { status: 400 }
      );
    }

    const mime = file.type || "";
    if (
      !mime.startsWith("image/") &&
      !mime.startsWith("audio/") &&
      mime !== "application/pdf"
    ) {
      return NextResponse.json(
        { error: "Only image, audio, or PDF files are allowed." },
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

    const folder = sanitizeFolder(String(fd.get("folder") || ""));
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadBufferToCloudinary(buffer, folder);

    return NextResponse.json({ url: result.secure_url });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "File upload failed" },
      { status: 500 }
    );
  }
}
