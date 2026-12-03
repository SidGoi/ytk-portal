import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { recordAuditLog } from "@/lib/auditLogger";
import {
  AUTH_COOKIE_NAMES,
  IDLE_COOKIE_NAME,
  IDLE_TIMEOUT_MS,
  IDLE_TIMEOUT_SEC,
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

function expireAuthCookies(res: NextResponse) {
  for (const name of AUTH_COOKIE_NAMES) {
    res.cookies.set(name, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
    });
  }
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const isInit = searchParams.get("init") === "1";
  const now = Date.now();
  const cookieHeader = req.headers.get("cookie") || "";
  const lastActiveRaw = readCookieFromHeader(cookieHeader, IDLE_COOKIE_NAME);
  const lastActiveMs = lastActiveRaw ? Number(lastActiveRaw) : NaN;
  const loginAtMs = Number((session as { loginAt?: number }).loginAt || 0);
  const inLoginGrace = loginAtMs > 0 && now - loginAtMs <= 30_000;

  if (!isInit) {
    const missingAfterGrace = !Number.isFinite(lastActiveMs) && !inLoginGrace;
    const expired = Number.isFinite(lastActiveMs) && now - lastActiveMs > IDLE_TIMEOUT_MS;

    if (missingAfterGrace || expired) {
      const res = NextResponse.json(
        {
          error: "Session expired due to inactivity. Please sign in again.",
          code: "SESSION_IDLE_EXPIRED",
        },
        { status: 401 }
      );
      expireAuthCookies(res);
      return res;
    }
  }

  const res = NextResponse.json({
    ok: true,
    lastActive: now,
    expiresAt: now + IDLE_TIMEOUT_MS,
    idleTimeoutMs: IDLE_TIMEOUT_MS,
  });

  res.cookies.set(IDLE_COOKIE_NAME, String(now), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: IDLE_TIMEOUT_SEC,
  });

  return res;
}

export async function DELETE(req: Request) {
  const session = await auth();
  const { searchParams } = new URL(req.url);
  const reason = (searchParams.get("reason") || "").trim();

  if (session?.user && reason === "idle_expired") {
    const u = session.user as { id?: string; name?: string | null; email?: string | null; role?: string };
    await recordAuditLog({
      actorId: String(u.id || ""),
      actorName: String(u.name || u.email || "User"),
      actorEmail: String(u.email || ""),
      actorRole: String(u.role || "USER"),
      action: "LOGOUT",
      module: "AUTH",
      status: "SUCCESS",
      severity: "INFO",
      targetId: String(u.id || ""),
      targetLabel: String(u.email || u.name || ""),
      description: "Session automatically signed out due to user inactivity",
      metadata: { reason: "idle_expired" },
    });
  }

  const res = NextResponse.json({ ok: true });
  expireAuthCookies(res);
  return res;
}
