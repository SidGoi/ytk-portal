"use client";

import * as React from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface AppSelectOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

interface AppSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: AppSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  title?: string;
  "aria-label"?: string;
  className?: string;
  contentClassName?: string;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
  size?: "sm" | "default";
}

export function AppSelect({
  value,
  onValueChange,
  options,
  placeholder = "Select...",
  disabled = false,
  required = false,
  title,
  "aria-label": ariaLabel,
  className,
  contentClassName,
  align = "start",
  side = "bottom",
  size = "default",
}: AppSelectProps) {
  const selected = React.useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  return (
    <Select
      value={value}
      onValueChange={(next) => onValueChange(next ?? "")}
      disabled={disabled}
      required={required}
    >
      <SelectTrigger
        size={size}
        title={title}
        aria-label={ariaLabel}
        className={className}
      >
        <SelectValue placeholder={placeholder}>
          {selected ? selected.label : placeholder}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align={align} side={side} className={contentClassName}>
        {options.map((opt, idx) => (
          <SelectItem
            key={`${opt.value}-${idx}`}
            value={opt.value}
            disabled={opt.disabled}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
