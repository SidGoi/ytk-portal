"use client";
import { useState } from "react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  isWithinInterval,
} from "date-fns";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";

interface CalendarPickerProps {
  label: string;
  mode?: "single" | "range";
  value?: string; // ISO string for single
  fromValue?: string;
  toValue?: string;
  onChangeSingle?: (iso: string) => void;
  onChangeRange?: (fromIso: string, toIso: string) => void;
  required?: boolean;
}

export function CalendarPicker({
  label,
  mode = "single",
  value,
  fromValue,
  toValue,
  onChangeSingle,
  onChangeRange,
  required,
}: CalendarPickerProps) {
  const [open, setOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState<Date>(value ? new Date(value) : new Date());

  const selectedDate = value ? new Date(value) : null;
  const fromDate = fromValue ? new Date(fromValue) : null;
  const toDate = toValue ? new Date(toValue) : null;

  const handleDayClick = (day: Date) => {
    if (mode === "single") {
      onChangeSingle?.(day.toISOString());
      setOpen(false);
      return;
    }

    // Range selection inside the same opened calendar
    if (!fromDate || (fromDate && toDate)) {
      onChangeRange?.(day.toISOString(), "");
    } else if (day < fromDate) {
      onChangeRange?.(day.toISOString(), fromDate.toISOString());
      setOpen(false);
    } else {
      onChangeRange?.(fromDate.toISOString(), day.toISOString());
      setOpen(false);
    }
  };

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const gridStart = startOfWeek(monthStart);
  const gridEnd = endOfWeek(monthEnd);

  const days: Date[] = [];
  let cursor = gridStart;
  while (cursor <= gridEnd) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }

  const displayValue =
    mode === "single"
      ? selectedDate
        ? format(selectedDate, "dd-MM-yyyy")
        : ""
      : fromDate
      ? `${format(fromDate, "dd-MM-yyyy")} → ${toDate ? format(toDate, "dd-MM-yyyy") : "Select To Date"}`
      : "";

  return (
    <div className="relative space-y-1.5">
      <label className="block text-xs font-semibold text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-left text-slate-800 hover:border-slate-400 focus:border-blue-600 focus:outline-none"
      >
        <span className={displayValue ? "text-slate-900" : "text-slate-400"}>
          {displayValue || (mode === "single" ? "dd-mm-yyyy" : "Select From - To Date")}
        </span>
        <CalendarIcon className="w-4 h-4 text-slate-400" />
      </button>

      {open && (
        <div className="absolute z-40 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-900">{format(currentMonth, "MMMM yyyy")}</span>
            <button
              type="button"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-slate-400 mb-1">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {days.map((day, idx) => {
              const inMonth = isSameMonth(day, monthStart);
              const isSelected =
                (selectedDate && isSameDay(day, selectedDate)) ||
                (fromDate && isSameDay(day, fromDate)) ||
                (toDate && isSameDay(day, toDate));
              const inRange =
                fromDate && toDate && isWithinInterval(day, { start: fromDate, end: toDate });

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDayClick(day)}
                  className={`py-1.5 rounded-lg transition ${
                    !inMonth ? "text-slate-300" : "text-slate-700 hover:bg-blue-50"
                  } ${isSelected ? "bg-blue-600 text-white font-bold hover:bg-blue-700" : ""} ${
                    inRange && !isSelected ? "bg-blue-50 text-blue-700" : ""
                  }`}
                >
                  {format(day, "d")}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}