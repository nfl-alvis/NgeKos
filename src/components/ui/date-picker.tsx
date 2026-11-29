"use client";

import { useState } from "react";
import type { Matcher } from "react-day-picker";
import { enGB, id as idLocale } from "date-fns/locale";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function parseISODate(iso?: string): Date | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const parsed = new Date(`${iso}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/**
 * shadcn DatePicker built with Popover + Calendar (react-day-picker v10).
 * Accepts and emits ISO "YYYY-MM-DD" strings or "" when cleared.
 */
export function DatePicker({
  value,
  onChange,
  placeholder = "Select date",
  ariaLabel,
  locale = "en",
  minDate,
  maxDate,
  clearLabel = "Clear",
  className,
}: {
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  locale?: string;
  minDate?: string;
  maxDate?: string;
  clearLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  const selected = parseISODate(value);
  const minBound = parseISODate(minDate);
  const maxBound = parseISODate(maxDate);

  const disabled: Matcher[] = [];
  if (minBound) disabled.push({ before: minBound });
  if (maxBound) disabled.push({ after: maxBound });

  const formatted = selected
    ? selected.toLocaleDateString(locale === "id" ? "id-ID" : "en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  const currentYear = new Date().getFullYear();

  return (
    <div className={cn("relative inline-flex items-center", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label={ariaLabel ?? placeholder}
          className={cn(
            "flex h-9 w-full items-center gap-2 rounded-lg border border-nk-border bg-nk-surface px-2.5 text-left text-xs text-nk-text shadow-2xs transition-colors hover:border-[#C2633B]/55 focus-visible:outline-2 focus-visible:outline-nk-accent data-[open]:border-[#C2633B]",
            selected && "pr-7",
          )}
        >
          <CalendarIcon
            className={cn(
              "size-3.5 shrink-0",
              selected ? "text-[#C2633B]" : "text-nk-text-muted",
            )}
            aria-hidden="true"
          />
          <span
            className={cn(
              "truncate tabular-nums",
              !formatted && "text-nk-text-muted",
            )}
          >
            {formatted ?? placeholder}
          </span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            captionLayout="dropdown"
            selected={selected}
            defaultMonth={selected ?? maxBound ?? minBound ?? new Date()}
            locale={locale === "id" ? idLocale : enGB}
            startMonth={new Date(2024, 0, 1)}
            endMonth={new Date(currentYear + 1, 11, 31)}
            disabled={disabled.length > 0 ? disabled : undefined}
            onSelect={(day) => {
              if (day) {
                onChange(toISODate(day));
                setOpen(false);
              }
            }}
          />
          {selected && (
            <div className="flex justify-end border-t border-nk-border px-3 py-2">
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="text-xs font-medium text-nk-text-muted transition-colors hover:text-nk-text"
              >
                {clearLabel}
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>

      {selected && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={`${clearLabel} ${ariaLabel ?? placeholder}`}
          className="absolute right-1.5 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm text-nk-text-muted transition-colors hover:bg-nk-warm hover:text-nk-text focus-visible:outline-2 focus-visible:outline-nk-accent"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
