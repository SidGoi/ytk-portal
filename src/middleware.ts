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
  tasks: "/tasks",
  assignTasks: "/tasks/assign",
  users: "/users",
  settings: "/settings",
};

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const sessionUser = req.auth?.user as
    | { role?: string; isPermanent?: boolean; permissions?: unknown }
    | undefined;
  const isLoggedIn = Boolean(sessionUser);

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
          hasModulePermission(sessionUser, "groups", "edit") ||
          hasModulePermission(sessionUser, "assignTasks", "edit");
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

      if (mod !== "tasks" && mod !== "assignTasks" && !hasModulePermission(sessionUser, mod, action)) {
        return NextResponse.json({ error: "Permission denied" }, { status: 403 });
      }
    }
    return NextResponse.next();
  }

  if (!isLoggedIn && pathname !== "/login") {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  if (isLoggedIn) {
    const firstPermittedMod = PERMISSION_MODULES.find((m) =>
      hasModulePermission(sessionUser, m.key, "view")
    );
    const firstPermittedPath = firstPermittedMod
      ? MODULE_DEFAULT_ROUTES[firstPermittedMod.key]
      : null;

    if (pathname === "/login") {
      // Only redirect away from /login if the user actually has at least one viewable route
      if (firstPermittedPath) {
        return NextResponse.redirect(new URL(firstPermittedPath, req.url));
      }
      return NextResponse.next();
    }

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
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|api/upload|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
