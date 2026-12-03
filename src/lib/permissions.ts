export type PermissionAction = "view" | "edit" | "delete";

export interface ModulePermission {
  view: boolean;
  edit: boolean;
  delete: boolean;
}

export const PERMISSION_MODULES = [
  { key: "dashboard", label: "Dashboard" },
  { key: "sevaks", label: "Sevak Registration & Directory" },
  { key: "attendance", label: "Attendance" },
  { key: "rooms", label: "Room Allocation" },
  { key: "seating", label: "Seating Arrangement" },
  { key: "exams", label: "Exams & Marks" },
  { key: "groups", label: "Group Allocation" },
  { key: "groth", label: "Groth (Sevak Evaluation)" },
  { key: "masters", label: "Master Data Hub" },
  { key: "logs", label: "Audit Logs" },
  { key: "tasks", label: "My Task (To-Do List)" },
  { key: "assignTasks", label: "Assign Task (Super Admin)" },
  { key: "users", label: "Users & Roles" },
  { key: "settings", label: "Settings & Registration Links" },
] as const;

export type PermissionModuleKey = (typeof PERMISSION_MODULES)[number]["key"];
export type UserPermissionsMap = Record<PermissionModuleKey, ModulePermission>;

function makeAll(val: ModulePermission): UserPermissionsMap {
  return {
    dashboard: { ...val },
    sevaks: { ...val },
    attendance: { ...val },
    rooms: { ...val },
    seating: { ...val },
    exams: { ...val },
    groups: { ...val },
    groth: { ...val },
    masters: { ...val },
    logs: { ...val },
    tasks: { ...val },
    assignTasks: { ...val },
    users: { ...val },
    settings: { ...val },
  };
}

export function getDefaultPermissions(role?: string): UserPermissionsMap {
  const r = String(role || "OPERATOR").toUpperCase();
  if (r === "SUPER_ADMIN") {
    return makeAll({ view: true, edit: true, delete: true });
  }
  if (r === "ADMIN") {
    const base = makeAll({ view: true, edit: true, delete: true });
    base.assignTasks = { view: false, edit: false, delete: false };
    base.users = { view: false, edit: false, delete: false };
    return base;
  }
  // OPERATOR default
  return {
    dashboard: { view: true, edit: false, delete: false },
    sevaks: { view: true, edit: true, delete: false },
    attendance: { view: true, edit: true, delete: false },
    rooms: { view: true, edit: true, delete: false },
    seating: { view: true, edit: true, delete: false },
    exams: { view: true, edit: true, delete: false },
    groups: { view: true, edit: true, delete: false },
    groth: { view: true, edit: true, delete: false },
    masters: { view: true, edit: false, delete: false },
    logs: { view: false, edit: false, delete: false },
    tasks: { view: true, edit: true, delete: false },
    assignTasks: { view: false, edit: false, delete: false },
    users: { view: false, edit: false, delete: false },
    settings: { view: true, edit: false, delete: false },
  };
}

/** Counts how many feature modules have at least `view` access enabled. */
export function countViewableModules(permissions?: unknown, role?: string, isPermanent?: boolean): number {
  const effective = resolveEffectivePermissions(role, permissions, isPermanent);
  return PERMISSION_MODULES.filter((m) => Boolean(effective[m.key]?.view)).length;
}

export function sanitizePermissions(
  role: string | undefined,
  raw: unknown
): UserPermissionsMap {
  const defaults = getDefaultPermissions(role);
  if (!raw || typeof raw !== "object") return defaults;

  const input = raw as Record<string, unknown>;
  const out = { ...defaults };

  for (const mod of PERMISSION_MODULES) {
    const entry = input[mod.key];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const edit = typeof obj.edit === "boolean" ? obj.edit : defaults[mod.key].edit;
    const del = typeof obj.delete === "boolean" ? obj.delete : defaults[mod.key].delete;
    // If edit or delete is granted, view must be enabled so the user can open the module
    const view =
      typeof obj.view === "boolean" ? obj.view || edit || del : defaults[mod.key].view || edit || del;
    out[mod.key] = { view, edit, delete: del };
  }

  return out;
}

export function resolveEffectivePermissions(
  role?: string,
  custom?: unknown,
  isPermanent?: boolean
): UserPermissionsMap {
  if (isPermanent) {
    return makeAll({ view: true, edit: true, delete: true });
  }
  return sanitizePermissions(role, custom);
}

export function hasModulePermission(
  user:
    | {
        role?: string;
        permissions?: unknown;
        isPermanent?: boolean;
      }
    | undefined
    | null,
  moduleKey: PermissionModuleKey,
  action: PermissionAction
): boolean {
  if (!user) return false;
  if (user.isPermanent) return true;
  if (user.role === "SUPER_ADMIN" && !user.permissions) return true;
  const effective = resolveEffectivePermissions(
    user.role,
    user.permissions,
    user.isPermanent
  );
  return Boolean(effective[moduleKey]?.[action]);
}

export function isProtectedPermanentUser(
  user: {
    email?: unknown;
    name?: unknown;
    role?: unknown;
    isPermanent?: unknown;
  },
  masterAdminEmail?: string
): boolean {
  if (user.isPermanent === true) return true;
  const email = String(user.email || "").trim().toLowerCase();
  const master = String(masterAdminEmail || "").trim().toLowerCase();
  if (master && email && email === master) return true;
  return (
    String(user.role || "") === "SUPER_ADMIN" &&
    String(user.name || "").trim() === "YTK Master Super Admin"
  );
}

export function mapPathnameToModule(
  pathname: string
): PermissionModuleKey | null {
  if (pathname === "/") return "dashboard";
  if (pathname.startsWith("/sevaks") || pathname.startsWith("/api/sevaks")) {
    return "sevaks";
  }
  if (pathname.startsWith("/attendance") || pathname.startsWith("/api/attendance")) {
    return "attendance";
  }
  if (pathname.startsWith("/rooms") || pathname.startsWith("/api/room")) {
    return "rooms";
  }
  if (pathname.startsWith("/seating") || pathname.startsWith("/api/seating")) {
    return "seating";
  }
  if (pathname.startsWith("/exams") || pathname.startsWith("/api/exam")) {
    return "exams";
  }
  if (
    pathname.startsWith("/groups") ||
    pathname.startsWith("/group") ||
    pathname.startsWith("/api/groups")
  ) {
    return "groups";
  }
  if (pathname.startsWith("/groth") || pathname.startsWith("/api/groth")) {
    return "groth";
  }
  if (pathname.startsWith("/masters") || pathname.startsWith("/api/masters")) {
    return "masters";
  }
  if (pathname.startsWith("/logs") || pathname.startsWith("/api/logs")) {
    return "logs";
  }
  if (
    pathname.startsWith("/tasks/assign") ||
    pathname.startsWith("/api/tasks/assign")
  ) {
    return "assignTasks";
  }
  if (
    pathname.startsWith("/tasks") ||
    pathname.startsWith("/api/tasks") ||
    pathname.startsWith("/api/task-notifications")
  ) {
    return "tasks";
  }
  if (
    pathname.startsWith("/users") ||
    pathname === "/api/user" ||
    pathname === "/api/users"
  ) {
    return "users";
  }
  if (
    pathname.startsWith("/settings") ||
    pathname.startsWith("/api/settings") ||
    pathname.startsWith("/api/registration-links")
  ) {
    return "settings";
  }
  return null;
}
