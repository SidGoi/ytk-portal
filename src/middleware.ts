import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";
import { NextResponse } from "next/server";
import {
  PERMISSION_MODULES,
  hasModulePermission,
  mapPathnameToModule,
  type PermissionAction,
} from "@/lib/permissions";

const { auth } = NextAuth(authConfig);

const MODULE_DEFAULT_ROUTES: Record<string, string> = {
  dashboard: "/",
  sevaks: "/sevaks",
  attendance: "/attendance",
  rooms: "/rooms/allocate",
  seating: "/seating",
  exams: "/exams",
  groups: "/groups",
  masters: "/masters",
  logs: "/logs",
  users: "/users",
  settings: "/settings",
};

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isLoggedIn = !!req.auth;
  const sessionUser = req.auth?.user as
    | { role?: string; isPermanent?: boolean; permissions?: unknown }
    | undefined;

  // Public authentication, self-registration invite portal, and geo lookup endpoints
  if (
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/public") ||
    pathname === "/api/locations" ||
    pathname === "/api/seed" ||
    pathname.startsWith("/register/")
  ) {
    return NextResponse.next();
  }

  // Reject unauthenticated or unauthorized API requests cleanly
  if (pathname.startsWith("/api/")) {
    if (!isLoggedIn) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const mod = mapPathnameToModule(pathname);
    if (mod) {
      const method = req.method.toUpperCase();
      // Allow any signed-in user to read dropdown master lists and look up sevaks in permitted forms
      if (mod === "masters" && method === "GET") {
        return NextResponse.next();
      }
      if (mod === "masters" && method === "POST") {
        const canQuickAdd =
          hasModulePermission(sessionUser, "masters", "edit") ||
          hasModulePermission(sessionUser, "sevaks", "edit") ||
          hasModulePermission(sessionUser, "rooms", "edit") ||
          hasModulePermission(sessionUser, "exams", "edit") ||
          hasModulePermission(sessionUser, "groups", "edit");
        if (!canQuickAdd) {
          return NextResponse.json({ error: "Permission denied" }, { status: 403 });
        }
        return NextResponse.next();
      }

      const action: PermissionAction =
        method === "DELETE"
          ? "delete"
          : method === "POST" || method === "PATCH" || method === "PUT"
          ? "edit"
          : "view";

      if (!hasModulePermission(sessionUser, mod, action)) {
        return NextResponse.json({ error: "Permission denied" }, { status: 403 });
      }
    }
    return NextResponse.next();
  }

  if (!isLoggedIn && pathname !== "/login") {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  if (isLoggedIn && pathname === "/login") {
    return NextResponse.redirect(new URL("/", req.url));
  }

  if (isLoggedIn) {
    const mod = mapPathnameToModule(pathname);
    if (mod && !hasModulePermission(sessionUser, mod, "view")) {
      const fallbackMod = PERMISSION_MODULES.find(
        (m) =>
          m.key !== mod &&
          hasModulePermission(sessionUser, m.key, "view")
      );
      const fallbackPath = fallbackMod
        ? MODULE_DEFAULT_ROUTES[fallbackMod.key]
        : "/login";
      if (fallbackPath !== pathname) {
        return NextResponse.redirect(new URL(fallbackPath, req.url));
      }
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/upload|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
