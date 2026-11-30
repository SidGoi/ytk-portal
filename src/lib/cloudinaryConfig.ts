import { v2 as cloudinary } from "cloudinary";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

function cleanEnv(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

/**
 * Resolves Cloudinary credentials reliably across local `.env.local` and Vercel
 * serverless environments, supporting individual vars and `CLOUDINARY_URL`.
 */
export function getCloudinaryConfig(): CloudinaryConfig | null {
  let cloudName = cleanEnv(
    process.env.CLOUDINARY_CLOUD_NAME ||
      process.env["NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME"] ||
      process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
  );
  let apiKey = cleanEnv(process.env.CLOUDINARY_API_KEY);
  let apiSecret = cleanEnv(process.env.CLOUDINARY_API_SECRET);

  if (!cloudName || !apiKey || !apiSecret) {
    const cloudinaryUrl = cleanEnv(process.env.CLOUDINARY_URL);
    const parsed = cloudinaryUrl.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/i);
    if (parsed) {
      apiKey = apiKey || cleanEnv(parsed[1]);
      apiSecret = apiSecret || cleanEnv(parsed[2]);
      cloudName = cloudName || cleanEnv(parsed[3]);
    }
  }

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  return { cloudName, apiKey, apiSecret };
}

export function createCloudinarySignature(folder: string) {
  const cfg = getCloudinaryConfig();
  if (!cfg) return null;
  const cleanFolder = cleanEnv(folder) || "ytk/uploads";
  const timestamp = Math.round(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request(
    { folder: cleanFolder, timestamp },
    cfg.apiSecret
  );
  return {
    cloudName: cfg.cloudName,
    apiKey: cfg.apiKey,
    timestamp,
    folder: cleanFolder,
    signature,
  };
}

export async function uploadBufferToCloudinary(
  buffer: Buffer,
  folder: string
): Promise<{ secure_url: string; public_id: string; format: string }> {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error("Cloudinary credentials are missing in environment variables.");
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: cleanEnv(folder) || "ytk/uploads",
        resource_type: "auto",
        timeout: 55000,
      },
      (error, uploadResult) => {
        if (error || !uploadResult?.secure_url) {
          reject(
            error instanceof Error
              ? error
              : new Error(
                  (error as { message?: string } | undefined)?.message ||
                    "Cloudinary upload failed"
                )
          );
        } else {
          resolve({
            secure_url: uploadResult.secure_url,
            public_id: uploadResult.public_id,
            format: uploadResult.format || "",
          });
        }
      }
    );
    stream.end(buffer);
  });
}
