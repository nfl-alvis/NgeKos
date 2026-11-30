"use client";

import { ListFilter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface FilterDropdownOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

/** Search input with clear (`×`) button matching the Admin/Dashboard toolbar ergonomics. */
export function DashboardSearchInput({
  value,
  onChange,
  placeholder,
  clearAriaLabel = "Clear search",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  clearAriaLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative min-w-0 flex-1 sm:flex-initial", className)}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-nk-text-muted"
        aria-hidden="true"
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 w-full bg-nk-surface pl-9 pr-8 shadow-2xs sm:w-72"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={clearAriaLabel}
          className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm text-nk-text-muted hover:text-nk-text focus-visible:outline-2 focus-visible:outline-nk-accent"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Compact filter icon button opening a radio dropdown with live option counts. */
export function DashboardFilterDropdown<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: FilterDropdownOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  const activeOption = options.find((opt) => opt.id === value) ?? options[0];
  const defaultId = options[0]?.id;
  const isFiltered = Boolean(defaultId) && value !== defaultId;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`${ariaLabel}: ${activeOption?.label ?? ""}`}
          className={cn(
            "size-9 shrink-0 shadow-2xs transition-colors",
            isFiltered
              ? "border-[#C2633B]/60 bg-[#FDF8F6] text-[#9A4928] hover:border-[#C2633B] hover:bg-[#F3DFD7]/50"
              : "bg-nk-surface text-nk-text-muted hover:text-nk-text"
          )}
        >
          <ListFilter className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="text-xs font-medium text-nk-text-muted">
          {ariaLabel}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as T)}
        >
          {options.map((opt) => (
            <DropdownMenuRadioItem
              key={opt.id}
              value={opt.id}
              className="flex cursor-pointer items-center justify-between gap-2 text-xs"
            >
              <span className="truncate font-medium text-nk-text">{opt.label}</span>
              {opt.count !== undefined && (
                <span className="ml-auto rounded-md bg-nk-warm px-1.5 py-0.5 text-xs tabular-nums text-nk-text-muted">
                  {opt.count}
                </span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
