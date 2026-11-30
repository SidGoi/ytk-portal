export const DEFAULT_ACCENT_COLOR = "#2563eb";
export const ACCENT_STORAGE_KEY = "ytk_accent_color";
export const ACCENT_VARS_CACHE_KEY = "ytk_accent_vars_cache";

export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "royal-blue", name: "Royal Blue", hex: "#2563eb" },
  { id: "indigo", name: "Indigo", hex: "#4f46e5" },
  { id: "violet", name: "Violet", hex: "#7c3aed" },
  { id: "emerald", name: "Emerald", hex: "#059669" },
  { id: "teal", name: "Teal", hex: "#0d9488" },
  { id: "cyan", name: "Ocean Cyan", hex: "#0891b2" },
  { id: "amber", name: "Saffron Amber", hex: "#d97706" },
  { id: "orange", name: "Bhagwa Orange", hex: "#ea580c" },
  { id: "rose", name: "Rose", hex: "#e11d48" },
  { id: "crimson", name: "Crimson", hex: "#dc2626" },
  { id: "slate", name: "Graphite", hex: "#475569" },
];

export interface AccentScale {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
  950: string;
  contrast: string;
}

export function normalizeHexColor(value: string): string | null {
  const cleaned = value.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split("")
      .map((ch) => ch + ch)
      .join("");
    return `#${expanded.toLowerCase()}`;
  }
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeHexColor(hex) || DEFAULT_ACCENT_COLOR;
  const int = parseInt(normalized.slice(1), 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
  );
}

function mixRgb(
  base: [number, number, number],
  target: [number, number, number],
  weight: number
): string {
  const w = Math.max(0, Math.min(1, weight));
  return rgbToHex(
    base[0] * (1 - w) + target[0] * w,
    base[1] * (1 - w) + target[1] * w,
    base[2] * (1 - w) + target[2] * w
  );
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function generateAccentScale(baseHex: string): AccentScale {
  const validHex = normalizeHexColor(baseHex) || DEFAULT_ACCENT_COLOR;
  const rgb = hexToRgb(validHex);
  const white: [number, number, number] = [255, 255, 255];
  const darkBase: [number, number, number] = [9, 9, 15];

  const luminance = getRelativeLuminance(validHex);
  const contrast = luminance > 0.45 ? "#0f172a" : "#ffffff";

  return {
    50: mixRgb(rgb, white, 0.92),
    100: mixRgb(rgb, white, 0.83),
    200: mixRgb(rgb, white, 0.67),
    300: mixRgb(rgb, white, 0.47),
    400: mixRgb(rgb, white, 0.24),
    500: mixRgb(rgb, white, 0.1),
    600: validHex,
    700: mixRgb(rgb, darkBase, 0.16),
    800: mixRgb(rgb, darkBase, 0.32),
    900: mixRgb(rgb, darkBase, 0.48),
    950: mixRgb(rgb, darkBase, 0.68),
    contrast,
  };
}

export function buildAccentCssVars(baseHex: string): Record<string, string> {
  const scale = generateAccentScale(baseHex);
  return {
    "--accent-50": scale[50],
    "--accent-100": scale[100],
    "--accent-200": scale[200],
    "--accent-300": scale[300],
    "--accent-400": scale[400],
    "--accent-500": scale[500],
    "--accent-600": scale[600],
    "--accent-700": scale[700],
    "--accent-800": scale[800],
    "--accent-900": scale[900],
    "--accent-950": scale[950],
    "--accent-contrast": scale.contrast,
  };
}

export function applyAccentColorToDom(baseHex: string): string {
  const normalized = normalizeHexColor(baseHex) || DEFAULT_ACCENT_COLOR;
  const vars = buildAccentCssVars(normalized);

  if (typeof document !== "undefined") {
    const root = document.documentElement;
    for (const [key, val] of Object.entries(vars)) {
      root.style.setProperty(key, val);
    }
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
      window.localStorage.setItem(ACCENT_VARS_CACHE_KEY, JSON.stringify(vars));
    } catch {
      // ignore storage quota errors
    }
  }

  return normalized;
}
