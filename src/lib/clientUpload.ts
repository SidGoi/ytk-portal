export interface UploadSignaturePayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
}

const IMAGE_EXT_RE = /\.(jpg|jpeg|png|webp|bmp|heic|heif)$/i;
const VERCEL_SAFE_PROXY_BYTES = 3.6 * 1024 * 1024; // Strictly under Vercel 4.5 MB limit

export async function safeReadJson<T extends Record<string, unknown>>(
  res: Response
): Promise<{ data: T | null; rawText: string }> {
  const rawText = await res.text().catch(() => "");
  if (!rawText) return { data: null, rawText: "" };
  try {
    return { data: JSON.parse(rawText) as T, rawText };
  } catch {
    return { data: null, rawText };
  }
}

async function decodeDrawableImage(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void } | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  if (typeof Image === "undefined") return null;
  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        close: () => URL.revokeObjectURL(objUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(null);
    };
    img.src = objUrl;
  });
}

async function compressPass(file: File, maxDim: number, quality: number): Promise<File | null> {
  const source = await decodeDrawableImage(file);
  if (!source || !source.width || !source.height) {
    source?.close();
    return null;
  }

  try {
    const scale = Math.min(1, maxDim / Math.max(source.width, source.height));
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    source.draw(ctx, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) return null;
    const base = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } finally {
    source.close();
  }
}

function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || IMAGE_EXT_RE.test(file.name);
}

/**
 * Compresses image files adaptively so they stay fast and strictly within both
 * Vercel's 4.5 MB serverless limit and Cloudinary's free tier 10 MB limit.
 */
export async function compressImageToLimit(
  file: File,
  softThresholdBytes = 900 * 1024
): Promise<File> {
  const isAnimatedOrVector =
    file.type === "image/gif" || file.type === "image/svg+xml";
  if (isAnimatedOrVector || !isImageFile(file) || file.size <= softThresholdBytes) {
    return file;
  }

  try {
    let out = await compressPass(file, 1440, 0.84);
    if (!out) return file;
    if (out.size > 2.4 * 1024 * 1024) {
      out = (await compressPass(out, 1100, 0.75)) || out;
    }
    if (out.size > 3.2 * 1024 * 1024) {
      out = (await compressPass(out, 820, 0.65)) || out;
    }
    return out.size < file.size || file.size > VERCEL_SAFE_PROXY_BYTES ? out : file;
  } catch {
    return file;
  }
}

async function compressImageForEmbeddedFallback(file: File): Promise<File> {
  if (!isImageFile(file)) return file;
  const targetMax = 350 * 1024;
  try {
    let out = await compressPass(file, 720, 0.74);
    if (out && out.size > targetMax) {
      out = (await compressPass(out, 540, 0.64)) || out;
    }
    if (out && out.size > targetMax) {
      out = (await compressPass(out, 420, 0.56)) || out;
    }
    return out && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

export async function fetchFreshUploadSignature(
  folder: string,
  publicToken?: string
): Promise<{
  authPayload: UploadSignaturePayload | null;
  errorMessage?: string;
  code?: string;
}> {
  const url = publicToken
    ? `/api/public/upload?token=${encodeURIComponent(publicToken)}&folder=${encodeURIComponent(folder)}`
    : `/api/upload?folder=${encodeURIComponent(folder)}`;

  try {
    const res = await fetch(url, { cache: "no-store" });
    const { data, rawText } = await safeReadJson<{
      cloudName?: string;
      apiKey?: string;
      timestamp?: number;
      folder?: string;
      signature?: string;
      code?: string;
      error?: string;
    }>(res);

    if (
      res.ok &&
      data?.cloudName &&
      data?.apiKey &&
      data?.signature &&
      typeof data?.timestamp === "number"
    ) {
      return {
        authPayload: {
          cloudName: String(data.cloudName).trim(),
          apiKey: String(data.apiKey).trim(),
          timestamp: data.timestamp,
          folder: String(data.folder || folder).trim(),
          signature: String(data.signature).trim(),
        },
      };
    }

    return {
      authPayload: null,
      code: data?.code,
      errorMessage:
        data?.error || (rawText ? rawText.slice(0, 140) : `HTTP ${res.status}`),
    };
  } catch (err: unknown) {
    return {
      authPayload: null,
      errorMessage: err instanceof Error ? err.message : "Network error fetching upload signature",
    };
  }
}

async function tryDirectCloudinaryUpload(
  file: File,
  authPayload: UploadSignaturePayload
): Promise<{ url?: string; error?: string; status?: number }> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("api_key", String(authPayload.apiKey));
  fd.append("timestamp", String(authPayload.timestamp));
  fd.append("signature", String(authPayload.signature));
  fd.append("folder", String(authPayload.folder));

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(authPayload.cloudName)}/auto/upload`,
    { method: "POST", body: fd }
  );
  const { data, rawText } = await safeReadJson<{
    secure_url?: string;
    error?: { message?: string };
  }>(res);

  if (res.ok && data?.secure_url) {
    return { url: data.secure_url };
  }
  return {
    status: res.status,
    error:
      data?.error?.message ||
      (rawText ? rawText.slice(0, 140) : `Cloudinary HTTP ${res.status}`),
  };
}

/**
 * Reliable client-side media upload:
 * 1. Compresses images cleanly below Vercel/Cloudinary thresholds.
 * 2. Tries direct signed Cloudinary upload (retries once with fresh signature on 400/401).
 * 3. Falls back to server upload proxy when file is <= 3.6 MB.
 */
export async function uploadMediaFile(params: {
  file: File;
  folder: string;
  publicToken?: string;
  cachedAuth?: UploadSignaturePayload | null;
  knownUnconfigured?: boolean;
}): Promise<string> {
  const { file, folder, publicToken, cachedAuth, knownUnconfigured } = params;
  let prepared = await compressImageToLimit(file);
  let directError = "";
  let unconfigured = Boolean(knownUnconfigured);

  let activeAuth = cachedAuth || null;
  if (!activeAuth && !unconfigured) {
    const fresh = await fetchFreshUploadSignature(folder, publicToken);
    activeAuth = fresh.authPayload;
    if (fresh.code === "CLOUDINARY_UNCONFIGURED") {
      unconfigured = true;
    }
    if (fresh.errorMessage) directError = fresh.errorMessage;
  }

  if (unconfigured && isImageFile(file)) {
    prepared = await compressImageForEmbeddedFallback(file);
  }

  if (activeAuth) {
    try {
      const attempt1 = await tryDirectCloudinaryUpload(prepared, activeAuth);
      if (attempt1.url) return attempt1.url;
      directError = attempt1.error || "";

      // If cached timestamp/signature went stale or first attempt got 400/401, fetch fresh signature & retry once
      if (attempt1.status === 400 || attempt1.status === 401) {
        const refreshed = await fetchFreshUploadSignature(folder, publicToken);
        if (refreshed.authPayload) {
          const attempt2 = await tryDirectCloudinaryUpload(
            prepared,
            refreshed.authPayload
          );
          if (attempt2.url) return attempt2.url;
          directError = attempt2.error || directError;
        }
      }
    } catch (err: unknown) {
      directError =
        err instanceof Error ? err.message : "Direct Cloudinary upload failed";
    }
  }

  if (prepared.size > VERCEL_SAFE_PROXY_BYTES) {
    throw new Error(
      directError
        ? `File exceeds direct proxy size (${(prepared.size / (1024 * 1024)).toFixed(1)} MB) and direct upload failed: ${directError}`
        : `File size (${(prepared.size / (1024 * 1024)).toFixed(1)} MB) exceeds 3.6 MB proxy fallback limit.`
    );
  }

  const proxyUrl = publicToken
    ? `/api/public/upload?token=${encodeURIComponent(publicToken)}`
    : "/api/upload";

  const proxyFd = new FormData();
  proxyFd.append("file", prepared);
  proxyFd.append("folder", folder);
  if (publicToken) {
    proxyFd.append("token", publicToken);
  }

  const proxyRes = await fetch(proxyUrl, { method: "POST", body: proxyFd });
  const { data: proxyData, rawText } = await safeReadJson<{
    url?: string;
    error?: string;
  }>(proxyRes);

  if (!proxyRes.ok || !proxyData?.url) {
    const proxyError =
      proxyData?.error ||
      (proxyRes.status === 413
        ? "File exceeded Vercel request size limit"
        : rawText
        ? rawText.slice(0, 140)
        : `HTTP ${proxyRes.status}`);
    throw new Error(
      directError && directError !== proxyError
        ? `${proxyError} (Direct: ${directError})`
        : proxyError
    );
  }

  return proxyData.url;
}
