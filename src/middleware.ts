import { NextResponse, type NextRequest } from "next/server";
import {
  PERMISSION_MODULES,
  hasModulePermission,
  mapPathnameToModule,
  type PermissionAction,
} from "@/lib/permissions";
import {
  IDLE_COOKIE_NAME,
  IDLE_TIMEOUT_MS,
  IDLE_TIMEOUT_SEC,
  SUPER_ADMIN_MAX_AGE_MS,
  isSessionExpiryEnforced,
} from "@/lib/sessionTimeout";
import {
  expireAllAuthCookies,
  getVerifiedAuthToken,
} from "@/lib/authCookieUtils";

function isSuperAdminSessionExpired(
  lastActiveRaw: string | undefined,
  loginAt: unknown,
  now: number
): boolean {
  const loginAtMs = typeof loginAt === "number" ? loginAt : Number(loginAt || 0);
  if (loginAtMs > 0 && now - loginAtMs > SUPER_ADMIN_MAX_AGE_MS) {
    return true;
  }
  const lastActiveMs = lastActiveRaw ? Number(lastActiveRaw) : NaN;
  if (Number.isFinite(lastActiveMs) && lastActiveMs > 0) {
    return now - lastActiveMs > IDLE_TIMEOUT_MS;
  }
  // Allow brief grace immediately after fresh login before first heartbeat/navigation cookie lands
  if (loginAtMs > 0 && now - loginAtMs <= 20_000) {
    return false;
  }
  return true;
}

const MODULE_DEFAULT_ROUTES: Record<string, string> = {
  dashboard: "/",
  sevaks: "/sevaks",
  attendance: "/attendance",
  rooms: "/rooms/allocate",
  seating: "/seating",
  exams: "/exams",
  groups: "/groups",
  groth: "/groth",
  masters: "/masters",
  logs: "/logs",
  tasks: "/tasks",
  assignTasks: "/tasks/assign",
  users: "/users",
  settings: "/settings",
};

export default async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Public authentication, PWA assets, self-registration invite portal, and geo lookup endpoints
  if (
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/public") ||
    pathname === "/api/locations" ||
    pathname === "/api/seed" ||
    pathname === "/sw.js" ||
    pathname === "/manifest.webmanifest" ||
    pathname.startsWith("/register/")
  ) {
    return NextResponse.next();
  }

  const token = await getVerifiedAuthToken(req);
  const sessionUser = token
    ? {
        role: token.role,
        isPermanent: token.isPermanent,
        permissions: token.permissions,
      }
    : undefined;
  const isLoggedIn = Boolean(sessionUser);

  const isBackgroundPoll =
    pathname === "/api/task-notifications" && req.method.toUpperCase() === "GET";
  const now = Date.now();
  const enforceSessionExpiry = isLoggedIn && isSessionExpiryEnforced(sessionUser);
  const lastActiveCookie = req.cookies.get(IDLE_COOKIE_NAME)?.value;
  const sessionLoginAt = token?.loginAt;
  const expiredDueToIdle =
    enforceSessionExpiry &&
    isSuperAdminSessionExpired(lastActiveCookie, sessionLoginAt, now);

  const isHttps =
    req.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase() === "https" ||
    req.nextUrl.protocol === "https:";

  const applyIdleCookie = (res: NextResponse, slideCookie: boolean) => {
    if (enforceSessionExpiry && slideCookie) {
      res.cookies.set(IDLE_COOKIE_NAME, String(now), {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        ...(isHttps ? { secure: true } : {}),
        maxAge: IDLE_TIMEOUT_SEC,
      });
    } else if (isLoggedIn && !enforceSessionExpiry && lastActiveCookie) {
      // Remove any leftover idle cookie for non-Super Admin staff so their session stays active
      res.cookies.set(IDLE_COOKIE_NAME, "", {
        path: "/",
        maxAge: 0,
        expires: new Date(0),
        httpOnly: true,
        sameSite: "lax",
        ...(isHttps ? { secure: true } : {}),
      });
    }
    return res;
  };

  // Reject unauthenticated or unauthorized API requests cleanly
  if (pathname.startsWith("/api/")) {
    if (!isLoggedIn) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (expiredDueToIdle) {
      return expireAllAuthCookies(
        req,
        NextResponse.json(
          {
            error: "Session expired due to inactivity. Please sign in again.",
            code: "SESSION_IDLE_EXPIRED",
          },
          { status: 401 }
        )
      );
    }

    const mod = mapPathnameToModule(pathname);
    if (mod) {
      const method = req.method.toUpperCase();
      // Allow any signed-in user to read dropdown master lists and look up sevaks in permitted forms
      if (mod === "masters" && method === "GET") {
        return applyIdleCookie(NextResponse.next(), !isBackgroundPoll);
      }
      if (mod === "masters" && method === "POST") {
        const canQuickAdd =
          hasModulePermission(sessionUser, "masters", "edit") ||
          hasModulePermission(sessionUser, "sevaks", "edit") ||
          hasModulePermission(sessionUser, "rooms", "edit") ||
          hasModulePermission(sessionUser, "exams", "edit") ||
          hasModulePermission(sessionUser, "groups", "edit") ||
          hasModulePermission(sessionUser, "assignTasks", "edit");
        if (!canQuickAdd) {
          return NextResponse.json({ error: "Permission denied" }, { status: 403 });
        }
        return applyIdleCookie(NextResponse.next(), true);
      }

      const action: PermissionAction =
        method === "DELETE"
          ? "delete"
          : method === "POST" || method === "PATCH" || method === "PUT"
          ? "edit"
          : "view";

      if (mod !== "tasks" && mod !== "assignTasks" && !hasModulePermission(sessionUser, mod, action)) {
        return NextResponse.json({ error: "Permission denied" }, { status: 403 });
      }
    }

    return applyIdleCookie(NextResponse.next(), !isBackgroundPoll);
  }

  if (!isLoggedIn && pathname !== "/login") {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  if (isLoggedIn) {
    if (pathname === "/login") {
      if (
        req.nextUrl.searchParams.get("reason") === "idle_expired" ||
        expiredDueToIdle
      ) {
        return expireAllAuthCookies(req, NextResponse.next());
      }
      const firstPermittedMod = PERMISSION_MODULES.find((m) =>
        hasModulePermission(sessionUser, m.key, "view")
      );
      const firstPermittedPath = firstPermittedMod
        ? MODULE_DEFAULT_ROUTES[firstPermittedMod.key]
        : null;
      // Only redirect away from /login if the user actually has at least one viewable route
      if (firstPermittedPath) {
        return NextResponse.redirect(new URL(firstPermittedPath, req.url));
      }
      return NextResponse.next();
    }

    if (expiredDueToIdle) {
      return expireAllAuthCookies(
        req,
        NextResponse.redirect(new URL("/login?reason=idle_expired", req.url))
      );
    }

    const firstPermittedMod = PERMISSION_MODULES.find((m) =>
      hasModulePermission(sessionUser, m.key, "view")
    );
    const firstPermittedPath = firstPermittedMod
      ? MODULE_DEFAULT_ROUTES[firstPermittedMod.key]
      : null;

    const mod = mapPathnameToModule(pathname);
    if (
      mod &&
      mod !== "tasks" &&
      mod !== "assignTasks" &&
      !hasModulePermission(sessionUser, mod, "view")
    ) {
      if (firstPermittedPath && firstPermittedPath !== pathname) {
        return NextResponse.redirect(new URL(firstPermittedPath, req.url));
      }
      if (!firstPermittedPath) {
        return NextResponse.redirect(new URL("/login?error=no_access", req.url));
      }
    }

    return applyIdleCookie(NextResponse.next(), true);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|api/upload|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
