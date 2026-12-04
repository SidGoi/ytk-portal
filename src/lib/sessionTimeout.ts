export const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes of inactivity (Super Admin only)
export const IDLE_TIMEOUT_SEC = Math.floor(IDLE_TIMEOUT_MS / 1000);
export const IDLE_WARNING_MS = 60 * 1000; // 60-second warning prompt before auto signout

export const SUPER_ADMIN_MAX_AGE_SEC = 8 * 60 * 60; // 8 hours absolute Super Admin lifetime
export const SUPER_ADMIN_MAX_AGE_MS = SUPER_ADMIN_MAX_AGE_SEC * 1000;
export const STAFF_SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 days persistent cookie for staff alerts

export const IDLE_COOKIE_NAME = "ytk_last_active";
export const AUTH_SYNC_CHANNEL = "ytk-auth-sync";
export const AUTH_SYNC_STORAGE_KEY = "ytk_ui_last_active";
export const AUTH_LOGOUT_STORAGE_KEY = "ytk_ui_logged_out_at";

export const AUTH_COOKIE_NAMES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
  "authjs.callback-url",
  "__Secure-authjs.callback-url",
  "authjs.csrf-token",
  "__Host-authjs.csrf-token",
  "next-auth.session-token",
  "__Secure-next-auth.session-token",
  "next-auth.callback-url",
  "__Secure-next-auth.callback-url",
  "next-auth.csrf-token",
  "__Host-next-auth.csrf-token",
  IDLE_COOKIE_NAME,
] as const;

const AUTH_COOKIE_PREFIXES = [
  "authjs.",
  "__Secure-authjs.",
  "__Host-authjs.",
  "next-auth.",
  "__Secure-next-auth.",
  "__Host-next-auth.",
];

export function isAuthRelatedCookieName(name: string): boolean {
  if (!name) return false;
  if (name === IDLE_COOKIE_NAME) return true;
  return AUTH_COOKIE_PREFIXES.some((prefix) => name.startsWith(prefix));
}

export function collectCookieNamesToExpire(existingNames: Iterable<string>): string[] {
  const names = new Set<string>(AUTH_COOKIE_NAMES);
  for (const name of existingNames) {
    if (isAuthRelatedCookieName(name)) {
      names.add(name);
    }
  }
  return Array.from(names);
}

export function isSessionExpiryEnforced(
  user?: { role?: unknown; isPermanent?: unknown } | null
): boolean {
  if (!user) return false;
  return (
    Boolean(user.isPermanent) ||
    String(user.role || "").trim().toUpperCase() === "SUPER_ADMIN"
  );
}
