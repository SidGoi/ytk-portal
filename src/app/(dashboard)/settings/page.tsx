"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Sun, Moon, Monitor, Check, Palette } from "lucide-react";

type ThemeChoice = "light" | "dark" | "system";

const emptySubscribe = () => () => {};

function useIsMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const THEME_OPTIONS: {
  id: ThemeChoice;
  title: string;
  description: string;
  icon: typeof Sun;
}[] = [
  {
    id: "light",
    title: "Light",
    description: "Bright, crisp white surfaces for daytime clarity.",
    icon: Sun,
  },
  {
    id: "dark",
    title: "Dark",
    description: "Deep slate surfaces designed to reduce eye strain.",
    icon: Moon,
  },
  {
    id: "system",
    title: "System",
    description: "Automatically follows your device appearance preference.",
    icon: Monitor,
  },
];

export default function SettingsPage() {
  const mounted = useIsMounted();
  const { theme, resolvedTheme, setTheme } = useTheme();

  const currentTheme: ThemeChoice =
    mounted && (theme === "light" || theme === "dark" || theme === "system")
      ? theme
      : "system";

  const handleSelectTheme = (next: ThemeChoice) => {
    setTheme(next);
    const label =
      next === "system"
        ? "System default theme"
        : next === "dark"
        ? "Dark mode"
        : "Light mode";
    toast.success(`Switched to ${label}.`);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Customize your workspace appearance and application preferences.
        </p>
      </div>

      {/* Appearance / Theme Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Appearance &amp; Theme
              </h2>
              <p className="text-xs text-slate-500">
                Choose how Yuva Talim Kendra Portal looks across all pages.
              </p>
            </div>
          </div>

          {mounted && (
            <span className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              Active:{" "}
              <span className="font-semibold text-slate-900 capitalize">
                {currentTheme}
              </span>
              {currentTheme === "system" && resolvedTheme ? (
                <span className="text-slate-500">
                  {" "}
                  ({resolvedTheme === "dark" ? "Dark" : "Light"})
                </span>
              ) : null}
            </span>
          )}
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = mounted && currentTheme === option.id;

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectTheme(option.id)}
                aria-pressed={isSelected}
                className={`group text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                  isSelected
                    ? "border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/20"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                }`}
              >
                {/* Mini Theme Preview (fixed swatch colors independent of active theme) */}
                <div className="mb-3.5 rounded-xl overflow-hidden border border-slate-200 h-24 flex">
                  {option.id === "light" && (
                    <div
                      className="w-full h-full p-2.5 flex gap-2"
                      style={{ backgroundColor: "#f8fafc" }}
                    >
                      <div
                        className="w-7 rounded-md p-1 space-y-1"
                        style={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}
                      >
                        <div className="h-1.5 w-full rounded" style={{ backgroundColor: "#3b82f6" }} />
                        <div className="h-1 w-4 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                        <div className="h-1 w-4 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                      </div>
                      <div
                        className="flex-1 rounded-md p-2 space-y-1.5"
                        style={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}
                      >
                        <div className="h-2 w-1/2 rounded" style={{ backgroundColor: "#334155" }} />
                        <div className="h-1.5 w-3/4 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                        <div className="h-5 w-full rounded mt-2" style={{ backgroundColor: "#f1f5f9" }} />
                      </div>
                    </div>
                  )}

                  {option.id === "dark" && (
                    <div
                      className="w-full h-full p-2.5 flex gap-2"
                      style={{ backgroundColor: "#000000" }}
                    >
                      <div
                        className="w-7 rounded-md p-1 space-y-1"
                        style={{ backgroundColor: "#111111", border: "1px solid #262626" }}
                      >
                        <div className="h-1.5 w-full rounded" style={{ backgroundColor: "#e5e5e5" }} />
                        <div className="h-1 w-4 rounded" style={{ backgroundColor: "#333333" }} />
                        <div className="h-1 w-4 rounded" style={{ backgroundColor: "#333333" }} />
                      </div>
                      <div
                        className="flex-1 rounded-md p-2 space-y-1.5"
                        style={{ backgroundColor: "#111111", border: "1px solid #262626" }}
                      >
                        <div className="h-2 w-1/2 rounded" style={{ backgroundColor: "#e5e5e5" }} />
                        <div className="h-1.5 w-3/4 rounded" style={{ backgroundColor: "#333333" }} />
                        <div className="h-5 w-full rounded mt-2" style={{ backgroundColor: "#222222" }} />
                      </div>
                    </div>
                  )}

                  {option.id === "system" && (
                    <div className="w-full h-full flex">
                      <div
                        className="w-1/2 h-full p-2 flex flex-col gap-1.5"
                        style={{ backgroundColor: "#f8fafc" }}
                      >
                        <div className="h-2 w-3/4 rounded" style={{ backgroundColor: "#334155" }} />
                        <div
                          className="flex-1 rounded p-1.5 space-y-1"
                          style={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}
                        >
                          <div className="h-1.5 w-full rounded" style={{ backgroundColor: "#3b82f6" }} />
                          <div className="h-1.5 w-2/3 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                        </div>
                      </div>
                      <div
                        className="w-1/2 h-full p-2 flex flex-col gap-1.5"
                        style={{ backgroundColor: "#000000" }}
                      >
                        <div className="h-2 w-3/4 rounded" style={{ backgroundColor: "#e5e5e5" }} />
                        <div
                          className="flex-1 rounded p-1.5 space-y-1"
                          style={{ backgroundColor: "#111111", border: "1px solid #262626" }}
                        >
                          <div className="h-1.5 w-full rounded" style={{ backgroundColor: "#e5e5e5" }} />
                          <div className="h-1.5 w-2/3 rounded" style={{ backgroundColor: "#222222" }} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                        isSelected
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-900">
                      {option.title}
                    </span>
                  </div>

                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
