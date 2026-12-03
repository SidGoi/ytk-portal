"use client";

import { useState } from "react";
import { PieChart } from "lucide-react";

export interface PieSlice {
  label: string;
  count: number;
  color: string;
}

interface RegisteredSevakPieChartProps {
  totalSevaks: number;
  statusSlices: PieSlice[];
  batchSlices: PieSlice[];
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcSlice(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
) {
  const outerStart = polarToCartesian(cx, cy, outerR, endAngle);
  const outerEnd = polarToCartesian(cx, cy, outerR, startAngle);
  const innerStart = polarToCartesian(cx, cy, innerR, endAngle);
  const innerEnd = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 0 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 1 ${innerStart.x} ${innerStart.y}`,
    "Z",
  ].join(" ");
}

export function RegisteredSevakPieChart({
  totalSevaks,
  statusSlices,
  batchSlices,
}: RegisteredSevakPieChartProps) {
  const [view, setView] = useState<"status" | "batch">("status");
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const slices = view === "status" ? statusSlices : batchSlices;
  const nonZeroSlices = slices.filter((s) => s.count > 0);
  const activeSlice =
    hoveredIndex !== null && slices[hoveredIndex] ? slices[hoveredIndex] : null;

  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 92;
  const innerR = 56;

  // Precompute slice angles cleanly
  const computedArcs = nonZeroSlices.reduce<
    Array<PieSlice & { startAngle: number; endAngle: number; originalIndex: number }>
  >((acc, slice) => {
    const prevEnd = acc.length > 0 ? acc[acc.length - 1].endAngle : 0;
    const sweep = totalSevaks > 0 ? (slice.count / totalSevaks) * 360 : 0;
    const originalIndex = slices.findIndex((s) => s.label === slice.label);
    acc.push({
      ...slice,
      startAngle: prevEnd,
      endAngle: prevEnd + sweep,
      originalIndex,
    });
    return acc;
  }, []);

  return (
    <div className="bg-white/95 dark:bg-[#111216] p-5 sm:p-6 rounded-3xl border border-slate-200/75 dark:border-zinc-800/85 shadow-[0_6px_28px_-10px_rgba(15,23,42,0.06)] dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/60 dark:ring-blue-500/20 flex items-center justify-center shrink-0">
            <PieChart className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              Registered Sevaks Distribution
            </h2>
            <p className="text-xs text-slate-500">
              Total registered Sevaks:{" "}
              <span className="font-semibold text-slate-800 tabular-nums">{totalSevaks}</span>
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-full bg-slate-100/90 dark:bg-zinc-900 p-1 text-xs font-medium border border-slate-200/60 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => {
              setView("status");
              setHoveredIndex(null);
            }}
            className={`px-3.5 py-1.5 rounded-full transition-all cursor-pointer ${
              view === "status"
                ? "bg-white dark:bg-[#191b22] text-slate-900 shadow-xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            By Status
          </button>
          <button
            type="button"
            onClick={() => {
              setView("batch");
              setHoveredIndex(null);
            }}
            className={`px-3.5 py-1.5 rounded-full transition-all cursor-pointer ${
              view === "batch"
                ? "bg-white dark:bg-[#191b22] text-slate-900 shadow-xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            By Batch
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        {/* Pie / Donut SVG */}
        <div className="flex justify-center">
          <div className="relative w-[220px] h-[220px]">
            <svg
              viewBox={`0 0 ${size} ${size}`}
              className="w-full h-full overflow-visible"
              role="img"
              aria-label={`Pie chart indicating ${totalSevaks} total registered Sevaks`}
            >
              {totalSevaks === 0 || computedArcs.length === 0 ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={(outerR + innerR) / 2}
                  fill="none"
                  className="stroke-slate-200 dark:stroke-[#2c2c2c]"
                  strokeWidth={outerR - innerR}
                />
              ) : computedArcs.length === 1 ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={(outerR + innerR) / 2}
                  fill="none"
                  stroke={computedArcs[0].color}
                  strokeWidth={outerR - innerR}
                  className="transition-opacity duration-150 cursor-pointer"
                  onMouseEnter={() => setHoveredIndex(computedArcs[0].originalIndex)}
                  onMouseLeave={() => setHoveredIndex(null)}
                />
              ) : (
                computedArcs.map((arc) => {
                  const isHovered = hoveredIndex === arc.originalIndex;
                  const dimmed = hoveredIndex !== null && !isHovered;
                  return (
                    <path
                      key={arc.label}
                      d={describeArcSlice(
                        cx,
                        cy,
                        isHovered ? outerR + 4 : outerR,
                        innerR,
                        arc.startAngle,
                        arc.endAngle
                      )}
                      fill={arc.color}
                      strokeWidth={2}
                      opacity={dimmed ? 0.45 : 1}
                      className="transition-all duration-150 cursor-pointer stroke-white dark:stroke-[#111111]"
                      onMouseEnter={() => setHoveredIndex(arc.originalIndex)}
                      onMouseLeave={() => setHoveredIndex(null)}
                    />
                  );
                })
              )}
            </svg>

            {/* Center Total / Hovered Callout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
              <span className="text-3xl font-bold tracking-tight text-slate-900 leading-none tabular-nums">
                {activeSlice ? activeSlice.count : totalSevaks}
              </span>
              <span className="text-[11px] font-medium text-slate-500 mt-1.5 leading-tight truncate max-w-[104px]">
                {activeSlice ? activeSlice.label : "Registered Sevaks"}
              </span>
              {activeSlice && totalSevaks > 0 && (
                <span className="mt-1 inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-600 tabular-nums">
                  {Math.round((activeSlice.count / totalSevaks) * 100)}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Legend & Breakdown */}
        <div className="space-y-2.5">
          {slices.length === 0 ? (
            <p className="text-xs text-slate-400">
              No registered Sevaks found yet.
            </p>
          ) : (
            slices.map((slice, idx) => {
              const pct =
                totalSevaks > 0 ? Math.round((slice.count / totalSevaks) * 100) : 0;
              const isHovered = hoveredIndex === idx;
              return (
                <div
                  key={slice.label}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border transition-all duration-150 cursor-pointer ${
                    isHovered
                      ? "bg-white border-slate-300 shadow-xs"
                      : "bg-slate-50/80 border-slate-200/60 hover:bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white dark:ring-[#111216]"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-xs font-medium text-slate-700 truncate">
                      {slice.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-slate-900 tabular-nums">
                      {slice.count}
                    </span>
                    <span className="inline-flex items-center justify-center rounded-full bg-slate-100/90 dark:bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-slate-500 min-w-[38px] tabular-nums">
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
