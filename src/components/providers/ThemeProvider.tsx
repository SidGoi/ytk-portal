"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import {
  ACCENT_STORAGE_KEY,
  DEFAULT_ACCENT_COLOR,
  applyAccentColorToDom,
  generateAccentScale,
  normalizeHexColor,
  type AccentScale,
} from "@/lib/themeColors";

interface AccentThemeContextValue {
  accentColor: string;
  palette: AccentScale;
  setAccentColor: (hex: string) => void;
  resetAccentColor: () => void;
}

const AccentThemeContext = createContext<AccentThemeContextValue>({
  accentColor: DEFAULT_ACCENT_COLOR,
  palette: generateAccentScale(DEFAULT_ACCENT_COLOR),
  setAccentColor: () => {},
  resetAccentColor: () => {},
});

export function useAccentTheme() {
  return useContext(AccentThemeContext);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [accentColor, setAccentColorState] = useState<string>(() => {
    if (typeof window === "undefined") return DEFAULT_ACCENT_COLOR;
    try {
      const saved = window.localStorage.getItem(ACCENT_STORAGE_KEY) || "";
      return normalizeHexColor(saved) || DEFAULT_ACCENT_COLOR;
    } catch {
      return DEFAULT_ACCENT_COLOR;
    }
  });

  useEffect(() => {
    applyAccentColorToDom(accentColor);
  }, [accentColor]);

  const setAccentColor = useCallback((hex: string) => {
    const normalized = normalizeHexColor(hex);
    if (!normalized) return;
    applyAccentColorToDom(normalized);
    setAccentColorState(normalized);
  }, []);

  const resetAccentColor = useCallback(() => {
    applyAccentColorToDom(DEFAULT_ACCENT_COLOR);
    setAccentColorState(DEFAULT_ACCENT_COLOR);
  }, []);

  const palette = useMemo(() => generateAccentScale(accentColor), [accentColor]);

  const contextValue = useMemo(
    () => ({
      accentColor,
      palette,
      setAccentColor,
      resetAccentColor,
    }),
    [accentColor, palette, setAccentColor, resetAccentColor]
  );

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <AccentThemeContext.Provider value={contextValue}>
        {children}
      </AccentThemeContext.Provider>
    </NextThemesProvider>
  );
}
