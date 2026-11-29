import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { validateInviteToken } from "@/lib/registrationInvite";

const ALLOWED_FOLDERS = new Set([
  "ytk/sevak_photos",
  "ytk/latest_photos",
  "ytk/bapa_interactions",
]);

function getCloudinaryConfig() {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME ||
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });

  return { cloudName, apiKey, apiSecret };
}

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

    const cfg = getCloudinaryConfig();
    if (!cfg) {
      return NextResponse.json(
        { error: "Cloudinary credentials are missing in environment variables." },
        { status: 500 }
      );
    }

    const folder = sanitizeFolder(searchParams.get("folder"));
    const timestamp = Math.round(Date.now() / 1000);
    const signature = cloudinary.utils.api_sign_request(
      { folder, timestamp },
      cfg.apiSecret
    );

    return NextResponse.json({
      cloudName: cfg.cloudName,
      apiKey: cfg.apiKey,
      timestamp,
      signature,
      folder,
    });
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

    const cfg = getCloudinaryConfig();
    if (!cfg) {
      return NextResponse.json(
        { error: "Cloudinary credentials are missing in environment variables." },
        { status: 500 }
      );
    }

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

    const folder = sanitizeFolder(String(fd.get("folder") || ""));
    const buffer = Buffer.from(await file.arrayBuffer());

    const result = await new Promise<{ secure_url?: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder, resource_type: "auto" },
        (error, uploaded) => {
          if (error || !uploaded) {
            reject(error || new Error("Cloudinary upload failed"));
          } else {
            resolve(uploaded);
          }
        }
      );
      stream.end(buffer);
    });

    if (!result.secure_url) {
      return NextResponse.json(
        { error: "Upload succeeded without URL." },
        { status: 500 }
      );
    }

    return NextResponse.json({ url: result.secure_url });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "File upload failed" },
      { status: 500 }
    );
  }
}
