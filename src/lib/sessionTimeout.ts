export const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes of inactivity
export const IDLE_TIMEOUT_SEC = Math.floor(IDLE_TIMEOUT_MS / 1000);
export const IDLE_WARNING_MS = 60 * 1000; // 60-second warning prompt before auto signout
export const SESSION_MAX_AGE_SEC = 8 * 60 * 60; // 8 hours absolute session & cookie lifetime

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
  IDLE_COOKIE_NAME,
] as const;
