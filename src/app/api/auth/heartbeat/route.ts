import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/auditLogger";
import {
  expireAllAuthCookies,
  getVerifiedAuthToken,
} from "@/lib/authCookieUtils";
import {
  IDLE_COOKIE_NAME,
  IDLE_TIMEOUT_MS,
  IDLE_TIMEOUT_SEC,
  SUPER_ADMIN_MAX_AGE_MS,
  isSessionExpiryEnforced,
} from "@/lib/sessionTimeout";

function readCookieFromHeader(cookieHeader: string, name: string): string {
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return "";
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

export async function POST(req: Request) {
  const token = await getVerifiedAuthToken(req);
  if (!token) {
    return expireAllAuthCookies(
      req,
      NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    );
  }

  const isHttps = isHttpsRequest(req);
  const sessionUser = {
    role: token.role,
    isPermanent: token.isPermanent,
  };
  if (!isSessionExpiryEnforced(sessionUser)) {
    const res = NextResponse.json({ ok: true, enforced: false });
    res.cookies.set(IDLE_COOKIE_NAME, "", {
      path: "/",
      maxAge: 0,
      expires: new Date(0),
      httpOnly: true,
      sameSite: "lax",
      ...(isHttps ? { secure: true } : {}),
    });
    return res;
  }

  const { searchParams } = new URL(req.url);
  const isInit = searchParams.get("init") === "1";
  const now = Date.now();
  const cookieHeader = req.headers.get("cookie") || "";
  const lastActiveRaw = readCookieFromHeader(cookieHeader, IDLE_COOKIE_NAME);
  const lastActiveMs = lastActiveRaw ? Number(lastActiveRaw) : NaN;
  const loginAtMs = Number(token.loginAt || 0);
  const inLoginGrace = loginAtMs > 0 && now - loginAtMs <= 30_000;
  const absoluteExpired =
    !isInit && loginAtMs > 0 && now - loginAtMs > SUPER_ADMIN_MAX_AGE_MS;

  if (!isInit) {
    const missingAfterGrace = !Number.isFinite(lastActiveMs) && !inLoginGrace;
    const expired = Number.isFinite(lastActiveMs) && now - lastActiveMs > IDLE_TIMEOUT_MS;

    if (missingAfterGrace || expired || absoluteExpired) {
      const res = NextResponse.json(
        {
          error: "Session expired due to inactivity. Please sign in again.",
          code: "SESSION_IDLE_EXPIRED",
        },
        { status: 401 }
      );
      return expireAllAuthCookies(req, res);
    }
  }

  const res = NextResponse.json({
    ok: true,
    enforced: true,
    lastActive: now,
    expiresAt: now + IDLE_TIMEOUT_MS,
    idleTimeoutMs: IDLE_TIMEOUT_MS,
  });

  res.cookies.set(IDLE_COOKIE_NAME, String(now), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    ...(isHttps ? { secure: true } : {}),
    maxAge: IDLE_TIMEOUT_SEC,
  });

  return res;
}

export async function DELETE(req: Request) {
  const token = await getVerifiedAuthToken(req);
  const { searchParams } = new URL(req.url);
  const reason = (searchParams.get("reason") || "").trim();

  if (token && reason === "idle_expired") {
    const actorId = String(token.id || token.sub || "");
    const actorEmail = String(token.email || "");
    const actorName = String(token.name || actorEmail || "User");
    const actorRole = String(token.role || "USER");
    await recordAuditLog({
      actorId,
      actorName,
      actorEmail,
      actorRole,
      action: "LOGOUT",
      module: "AUTH",
      status: "SUCCESS",
      severity: "INFO",
      targetId: actorId,
      targetLabel: String(actorEmail || actorName),
      description: "Super Admin session automatically signed out due to user inactivity",
      metadata: { reason: "idle_expired" },
    });
  }

  const res = NextResponse.json({ ok: true });
  return expireAllAuthCookies(req, res);
}
