import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { auth } from "@/lib/auth";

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

    const cfg = getCloudinaryConfig();
    if (!cfg) {
      return NextResponse.json(
        { error: "Cloudinary credentials are missing in environment variables." },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(req.url);
    const folder = String(searchParams.get("folder") || "ytk/uploads").trim();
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

    const cfg = getCloudinaryConfig();
    if (!cfg) {
      return NextResponse.json(
        { error: "Cloudinary credentials are missing in environment variables." },
        { status: 500 }
      );
    }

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

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const result = await new Promise<{
      secure_url: string;
      public_id: string;
      format: string;
    }>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: "auto",
        },
        (error, uploadResult) => {
          if (error || !uploadResult) {
            reject(error || new Error("Cloudinary upload returned empty result"));
          } else {
            resolve(uploadResult);
          }
        }
      );
      uploadStream.end(buffer);
    });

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
