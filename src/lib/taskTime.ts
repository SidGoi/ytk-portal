export const DEFAULT_REFRESH_TIME_IST = "04:00";

const IST_OFFSET_MIN = 330; // UTC+05:30

/**
 * Normalizes a 24-hour time string into "HH:MM" (default "04:00" = 4:00 AM IST).
 */
export function normalizeRefreshTimeIST(raw?: string | null): string {
  const clean = String(raw || "").trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return DEFAULT_REFRESH_TIME_IST;

  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (
    !Number.isInteger(hh) ||
    !Number.isInteger(mm) ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59
  ) {
    return DEFAULT_REFRESH_TIME_IST;
  }

  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/**
 * Returns a millisecond offset so UTC midnight aligns with the given IST refresh time.
 * For "04:00" (240m): (330 - 240) * 60_000 = +5,400,000 ms (+1h30m).
 */
export function getShiftMsForRefreshTimeIST(refreshTimeIST?: string | null): number {
  const normalized = normalizeRefreshTimeIST(refreshTimeIST);
  const [hh, mm] = normalized.split(":").map(Number);
  return (IST_OFFSET_MIN - (hh * 60 + mm)) * 60_000;
}

/**
 * Formats "HH:MM" into a readable 12-hour IST label (e.g., "4:00 AM IST").
 */
export function formatRefreshTimeISTLabel(refreshTimeIST?: string | null): string {
  const normalized = normalizeRefreshTimeIST(refreshTimeIST);
  const [hh, mm] = normalized.split(":").map(Number);
  const period = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${period} IST`;
}
