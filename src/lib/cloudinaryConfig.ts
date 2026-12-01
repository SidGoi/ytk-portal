import { v2 as cloudinary } from "cloudinary";
import { connectDB } from "@/lib/db";
import StorageConfig from "@/models/StorageConfig";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface SignedCloudinaryPayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
}

export type CloudinaryConfigSource =
  | "env"
  | "database"
  | "invalid_placeholder"
  | "missing";

export interface CloudinaryDiagnostics {
  configured: boolean;
  source: CloudinaryConfigSource;
  config: CloudinaryConfig | null;
  cloudName: string;
  maskedApiKey: string;
  hasSecret: boolean;
  issue: string | null;
  envStatus: "valid" | "placeholder" | "missing";
  placeholderVars: string[];
  missingVars: string[];
  dbConfigured: boolean;
  dbUpdatedAt: string | null;
  dbUpdatedBy: string | null;
}

interface DbCacheEntry {
  expiresAt: number;
  config: CloudinaryConfig | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

const DB_CACHE_TTL_MS = 60_000;
let dbCache: DbCacheEntry | null = null;

export function cleanCredentialValue(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

const PLACEHOLDER_PREFIX_REGEX =
  /^(your[_-]?|my[_-]?|enter[_-]?|replace[_-]?|sample[_-]?|demo[_-]?|dummy[_-]?|fake[_-]?|test[_-]?api|placeholder|changeme|example|xxx|<[^>]+>|\[[^\]]+\])/i;

const PLACEHOLDER_EXACT_VALUES = new Set([
  "api_key",
  "api_secret",
  "cloud_name",
  "cloudinary_api_key",
  "cloudinary_api_secret",
  "cloudinary_cloud_name",
  "cloudinary_url",
  "null",
  "undefined",
  "none",
  "secret",
  "key",
]);

/**
 * Returns true when a non-empty credential string looks like a documentation
 * placeholder (e.g. "your_api_key", "your_cloud_name", "<secret>").
 */
export function isPlaceholderCredential(raw: unknown): boolean {
  const val = cleanCredentialValue(raw);
  if (!val) return false;
  if (PLACEHOLDER_PREFIX_REGEX.test(val)) return true;
  if (PLACEHOLDER_EXACT_VALUES.has(val.toLowerCase())) return true;
  if (/^cloudinary:\/\/your[_-]/i.test(val)) return true;
  return false;
}

export function maskApiKey(apiKey: string): string {
  const clean = cleanCredentialValue(apiKey);
  if (!clean) return "";
  if (clean.length <= 4) return "****";
  return `${"*".repeat(Math.min(10, clean.length - 4))}${clean.slice(-4)}`;
}

export function invalidateCloudinaryCache() {
  dbCache = null;
}

interface EnvInspectionResult {
  envStatus: "valid" | "placeholder" | "missing";
  config: CloudinaryConfig | null;
  placeholderVars: string[];
  missingVars: string[];
  rawCloudName: string;
  rawApiKey: string;
  hasRawSecret: boolean;
}

function inspectEnvCloudinary(): EnvInspectionResult {
  let cloudName = cleanCredentialValue(
    process.env.CLOUDINARY_CLOUD_NAME ||
      process.env["NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME"] ||
      process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
  );
  let apiKey = cleanCredentialValue(process.env.CLOUDINARY_API_KEY);
  let apiSecret = cleanCredentialValue(process.env.CLOUDINARY_API_SECRET);

  if (!cloudName || !apiKey || !apiSecret) {
    const cloudinaryUrl = cleanCredentialValue(process.env.CLOUDINARY_URL);
    const parsed = cloudinaryUrl.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/i);
    if (parsed) {
      apiKey = apiKey || cleanCredentialValue(parsed[1]);
      apiSecret = apiSecret || cleanCredentialValue(parsed[2]);
      cloudName = cloudName || cleanCredentialValue(parsed[3]);
    }
  }

  const missingVars: string[] = [];
  const placeholderVars: string[] = [];

  if (!cloudName) {
    missingVars.push("CLOUDINARY_CLOUD_NAME");
  } else if (isPlaceholderCredential(cloudName)) {
    placeholderVars.push("CLOUDINARY_CLOUD_NAME");
  }

  if (!apiKey) {
    missingVars.push("CLOUDINARY_API_KEY");
  } else if (isPlaceholderCredential(apiKey)) {
    placeholderVars.push("CLOUDINARY_API_KEY");
  }

  if (!apiSecret) {
    missingVars.push("CLOUDINARY_API_SECRET");
  } else if (isPlaceholderCredential(apiSecret)) {
    placeholderVars.push("CLOUDINARY_API_SECRET");
  }

  if (placeholderVars.length === 0 && missingVars.length === 0) {
    return {
      envStatus: "valid",
      config: { cloudName, apiKey, apiSecret },
      placeholderVars,
      missingVars,
      rawCloudName: cloudName,
      rawApiKey: apiKey,
      hasRawSecret: true,
    };
  }

  return {
    envStatus: placeholderVars.length > 0 ? "placeholder" : "missing",
    config: null,
    placeholderVars,
    missingVars,
    rawCloudName: cloudName,
    rawApiKey: apiKey,
    hasRawSecret: Boolean(apiSecret),
  };
}

async function getDatabaseCloudinaryConfig(): Promise<{
  config: CloudinaryConfig | null;
  updatedAt: string | null;
  updatedBy: string | null;
}> {
  const now = Date.now();
  if (dbCache && dbCache.expiresAt > now) {
    return {
      config: dbCache.config,
      updatedAt: dbCache.updatedAt,
      updatedBy: dbCache.updatedBy,
    };
  }

  try {
    await connectDB();
    const doc = await StorageConfig.findOne({ key: "CLOUDINARY" })
      .select("cloudName apiKey apiSecret updatedAt updatedByName updatedByEmail")
      .lean<{
        cloudName?: string;
        apiKey?: string;
        apiSecret?: string;
        updatedAt?: Date;
        updatedByName?: string;
        updatedByEmail?: string;
      } | null>();

    const cloudName = cleanCredentialValue(doc?.cloudName);
    const apiKey = cleanCredentialValue(doc?.apiKey);
    const apiSecret = cleanCredentialValue(doc?.apiSecret);

    const valid =
      Boolean(cloudName && apiKey && apiSecret) &&
      !isPlaceholderCredential(cloudName) &&
      !isPlaceholderCredential(apiKey) &&
      !isPlaceholderCredential(apiSecret);

    if (valid && cloudName && apiKey && apiSecret) {
      dbCache = {
        expiresAt: now + DB_CACHE_TTL_MS,
        config: { cloudName, apiKey, apiSecret },
        updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
        updatedBy: doc?.updatedByName || doc?.updatedByEmail || null,
      };
    } else {
      // Never cache missing credentials so DB updates in Settings take effect immediately across workers
      dbCache = null;
    }

    return {
      config: valid ? { cloudName, apiKey, apiSecret } : null,
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
      updatedBy: doc?.updatedByName || doc?.updatedByEmail || null,
    };
  } catch (err) {
    console.error("Failed to load StorageConfig from MongoDB:", err);
    return { config: null, updatedAt: null, updatedBy: null };
  }
}

function buildConfigIssueMessage(env: EnvInspectionResult): string {
  if (env.placeholderVars.length > 0) {
    return (
      `Server environment contains placeholder Cloudinary credentials (${env.placeholderVars.join(
        ", "
      )}, e.g. "your_api_key"). Replace them in Vercel Project Settings -> Environment Variables, or save valid Cloudinary credentials in Portal Settings -> Cloud Media Storage.`
    );
  }
  return (
    `Cloudinary credentials are missing (${env.missingVars.join(
      ", "
    )}). Set them in Vercel Environment Variables or save them in Portal Settings -> Cloud Media Storage.`
  );
}

/**
 * Inspects environment variables and MongoDB StorageConfig fallback to return
 * active Cloudinary credentials plus safe diagnostics (never exposing apiSecret).
 */
export async function resolveCloudinaryConfigWithDiagnostics(): Promise<CloudinaryDiagnostics> {
  const env = inspectEnvCloudinary();

  if (env.config) {
    return {
      configured: true,
      source: "env",
      config: env.config,
      cloudName: env.config.cloudName,
      maskedApiKey: maskApiKey(env.config.apiKey),
      hasSecret: true,
      issue: null,
      envStatus: env.envStatus,
      placeholderVars: env.placeholderVars,
      missingVars: env.missingVars,
      dbConfigured: false,
      dbUpdatedAt: null,
      dbUpdatedBy: null,
    };
  }

  const dbRes = await getDatabaseCloudinaryConfig();
  if (dbRes.config) {
    return {
      configured: true,
      source: "database",
      config: dbRes.config,
      cloudName: dbRes.config.cloudName,
      maskedApiKey: maskApiKey(dbRes.config.apiKey),
      hasSecret: true,
      issue:
        env.placeholderVars.length > 0
          ? `Using Portal Database credentials because env var(s) ${env.placeholderVars.join(
              ", "
            )} hold placeholder values.`
          : null,
      envStatus: env.envStatus,
      placeholderVars: env.placeholderVars,
      missingVars: env.missingVars,
      dbConfigured: true,
      dbUpdatedAt: dbRes.updatedAt,
      dbUpdatedBy: dbRes.updatedBy,
    };
  }

  const source: CloudinaryConfigSource =
    env.placeholderVars.length > 0 ? "invalid_placeholder" : "missing";

  return {
    configured: false,
    source,
    config: null,
    cloudName: isPlaceholderCredential(env.rawCloudName) ? "" : env.rawCloudName,
    maskedApiKey: isPlaceholderCredential(env.rawApiKey)
      ? ""
      : maskApiKey(env.rawApiKey),
    hasSecret: env.hasRawSecret && !env.placeholderVars.includes("CLOUDINARY_API_SECRET"),
    issue: buildConfigIssueMessage(env),
    envStatus: env.envStatus,
    placeholderVars: env.placeholderVars,
    missingVars: env.missingVars,
    dbConfigured: false,
    dbUpdatedAt: dbRes.updatedAt,
    dbUpdatedBy: dbRes.updatedBy,
  };
}

/**
 * Returns active Cloudinary config from valid env vars or MongoDB StorageConfig.
 */
export async function resolveCloudinaryConfig(): Promise<CloudinaryConfig | null> {
  const diag = await resolveCloudinaryConfigWithDiagnostics();
  return diag.config;
}

export function signUploadWithConfig(
  cfg: CloudinaryConfig,
  folder: string
): SignedCloudinaryPayload {
  const cleanFolder = cleanCredentialValue(folder) || "ytk/uploads";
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

export async function createCloudinarySignature(
  folder: string
): Promise<SignedCloudinaryPayload | null> {
  const cfg = await resolveCloudinaryConfig();
  if (!cfg) return null;
  return signUploadWithConfig(cfg, folder);
}

export async function uploadBufferToCloudinary(
  buffer: Buffer,
  folder: string
): Promise<{ secure_url: string; public_id: string; format: string }> {
  const diag = await resolveCloudinaryConfigWithDiagnostics();
  if (!diag.config) {
    throw new Error(
      diag.issue || "Cloudinary credentials are missing or invalid."
    );
  }

  const cfg = diag.config;
  cloudinary.config({
    cloud_name: cfg.cloudName,
    api_key: cfg.apiKey,
    api_secret: cfg.apiSecret,
    secure: true,
  });

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        cloud_name: cfg.cloudName,
        api_key: cfg.apiKey,
        api_secret: cfg.apiSecret,
        folder: cleanCredentialValue(folder) || "ytk/uploads",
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

const EMBEDDED_IMAGE_EXT_RE = /\.(jpg|jpeg|png|webp|bmp|heic|heif)$/i;
const MAX_EMBEDDED_IMAGE_BYTES = 450 * 1024;

/**
 * When Cloudinary credentials are unavailable or hold placeholders, allows small
 * compressed image uploads to fall back cleanly to an inline base64 Data URL so
 * registrations do not stall. Larger files or PDFs/audio still require Cloudinary.
 */
export async function tryBuildEmbeddedImageFallback(
  file: File,
  diag: CloudinaryDiagnostics
): Promise<{ url: string; warning: string } | null> {
  const mime = String(file.type || "").toLowerCase();
  const isImage =
    mime.startsWith("image/") || EMBEDDED_IMAGE_EXT_RE.test(file.name);
  if (!isImage || file.size > MAX_EMBEDDED_IMAGE_BYTES) {
    return null;
  }

  const outMime = mime.startsWith("image/") ? mime : "image/jpeg";
  const buf = Buffer.from(await file.arrayBuffer());
  return {
    url: `data:${outMime};base64,${buf.toString("base64")}`,
    warning:
      diag.issue ||
      "Cloudinary is not configured yet; photo saved inline.",
  };
}

/**
 * Verifies candidate Cloudinary credentials live against Cloudinary Admin Ping API
 * without mutating global module state.
 */
export async function testCloudinaryCredentials(
  cfg: CloudinaryConfig
): Promise<{ ok: boolean; error?: string }> {
  try {
    await cloudinary.api.ping({
      cloud_name: cfg.cloudName,
      api_key: cfg.apiKey,
      api_secret: cfg.apiSecret,
    });
    return { ok: true };
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : (err as { error?: { message?: string }; message?: string } | undefined)
            ?.error?.message ||
          (err as { message?: string } | undefined)?.message ||
          "Cloudinary rejected the provided credentials.";
    return { ok: false, error: msg };
  }
}
