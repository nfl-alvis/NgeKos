"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AlertCircle, ListFilter, RefreshCw, Search, X } from "lucide-react";
import AdminPageShell from "@/components/admin/AdminPageShell";
import { useSession } from "@/components/SessionProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type AdminKpiTone =
  | "neutral"
  | "terracotta"
  | "green"
  | "amber"
  | "red"
  | "blue";

export interface AdminKpiItem {
  label: string;
  value: string | number;
  note?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: AdminKpiTone;
}

export interface AdminTabOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

const ICON_TONES: Record<AdminKpiTone, string> = {
  neutral: "border-[#E5E4DE] bg-[#F6F5F2] text-[#3A2618]",
  terracotta: "border-[#F3DFD7] bg-[#FDF8F6] text-[#C2633B]",
  green: "border-[#BFDCC5] bg-[#E9F4EC] text-[#2F6B3C]",
  amber: "border-[#EAD9A8] bg-[#FBF3DC] text-[#8A6A1F]",
  red: "border-[#EBC4C0] bg-[#FAEAE8] text-[#9C3B32]",
  blue: "border-[#B9CCE4] bg-[#E8EFF8] text-[#33517C]",
};

/** Non-admin guard banner + server error retry banner shared across admin pages. */
export function AdminGuardBanners({
  authError,
  onRetry,
}: {
  authError: "auth" | "server" | null;
  onRetry: () => void;
}) {
  const t = useTranslations("admin.shared");
  const { user, login } = useSession();
  const [isSwitching, setIsSwitching] = useState(false);

  const roleDisplay = user
    ? user.role === "owner"
      ? t("roleOwner")
      : t("roleUser")
    : "";

  const showAuthBanner = !user || user.role !== "admin" || authError === "auth";

  return (
    <>
      {showAuthBanner && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-amber-950 shadow-2xs">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 size-5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-semibold text-amber-950">
                  {user && user.role !== "admin"
                    ? t("nonAdminRole", {
                        role: roleDisplay,
                        identity: user.email || user.name,
                      })
                    : t("nonAdminNeed")}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-amber-900">
                  {t("nonAdminDesc")}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={isSwitching}
              onClick={async () => {
                setIsSwitching(true);
                try {
                  await login("admin@ngekost.id", "Password123!", "admin");
                  window.location.reload();
                } catch {
                  setIsSwitching(false);
                }
              }}
            >
              {isSwitching ? t("nonAdminSwitching") : t("nonAdminSwitch")}
            </Button>
          </div>
        </div>
      )}

      {authError === "server" && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32] shadow-2xs"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {t("loadError")}
          </span>
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {t("retryBtn")}
          </Button>
        </div>
      )}
    </>
  );
}

/** Elevated discrete KPI metric cards with semantic tonal icon anchors (3 or 4 columns). */
export function AdminKpiStrip({
  ariaLabel,
  items,
}: {
  ariaLabel: string;
  items: AdminKpiItem[];
}) {
  const colsClass =
    items.length === 3
      ? "sm:grid-cols-3"
      : "sm:grid-cols-2 lg:grid-cols-4";

  return (
    <section
      aria-label={ariaLabel}
      className={cn("mb-7 grid grid-cols-1 gap-4", colsClass)}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const tone = item.tone ?? "neutral";
        return (
          <div
            key={item.label}
            className="flex flex-col justify-between rounded-xl border border-[#E5E4DE] bg-nk-surface p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-colors hover:border-[#D4D1C8]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#57534E]">
                  {item.label}
                </p>
                <p className="mt-2.5 text-2xl leading-none font-semibold tracking-tight text-nk-text tabular-nums">
                  {item.value}
                </p>
              </div>
              {Icon && (
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg border",
                    ICON_TONES[tone],
                  )}
                  aria-hidden="true"
                >
                  <Icon className="size-4" />
                </span>
              )}
            </div>
            {item.note && (
              <p className="mt-3.5 truncate border-t border-[#F1EFE9] pt-2.5 text-xs text-nk-text-muted tabular-nums">
                {item.note}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Framed full-card Skeleton loader matching discrete AdminKpiStrip cards. */
export function AdminKpiStripSkeleton({
  kpis = 4,
  showIcon = true,
}: {
  kpis?: 3 | 4;
  showIcon?: boolean;
}) {
  const colsClass = kpis === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4";
  return (
    <div className={cn("grid grid-cols-1 gap-4", colsClass)}>
      {Array.from({ length: kpis }).map((_, i) => (
        <Card
          key={i}
          className="rounded-xl border-[#E5E4DE] p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2.5">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-20" />
            </div>
            {showIcon && <Skeleton className="size-9 shrink-0 rounded-lg" />}
          </div>
          <div className="mt-3.5 border-t border-[#F1EFE9] pt-2.5">
            <Skeleton className="h-3 w-36" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** Elevated directory/panel card with warm header band and optional framed icon. */
export function AdminSurface({
  title,
  subtitle,
  icon: Icon,
  toolbar,
  className,
  children,
}: {
  title: React.ReactNode;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  toolbar?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "min-w-0 overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_3px_rgba(28,25,23,0.04)]",
        className,
      )}
    >
      <div className="flex flex-col gap-4 border-b border-nk-border bg-[#FAF8F4] px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <span
              className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#EAD9D1] bg-[#FDF8F6] text-[#C2633B] shadow-2xs"
              aria-hidden="true"
            >
              <Icon className="size-4" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-nk-text sm:text-lg">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-nk-text-muted">{subtitle}</p>
            )}
          </div>
        </div>
        {toolbar && <div className="shrink-0">{toolbar}</div>}
      </div>
      {children}
    </section>
  );
}

/** Search field with clear action. */
export function AdminSearchInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  const t = useTranslations("admin.shared");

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
          aria-label={t("clearSearch")}
          className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm text-nk-text-muted hover:text-nk-text focus-visible:outline-2 focus-visible:outline-nk-accent"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Accessible shadcn DropdownMenu triggered by a compact filter icon button. */
export function AdminFilterTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
}: {
  tabs: AdminTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  const activeTab = tabs.find((tab) => tab.id === value) ?? tabs[0];
  const defaultId = tabs[0]?.id;
  const isFiltered = Boolean(defaultId) && value !== defaultId;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`${ariaLabel}: ${activeTab?.label ?? ""}`}
          className={cn(
            "size-9 shrink-0 shadow-2xs transition-colors",
            isFiltered
              ? "border-[#C2633B]/60 bg-[#FDF8F6] text-[#9A4928] hover:border-[#C2633B] hover:bg-[#F3DFD7]/50"
              : "bg-nk-surface text-nk-text-muted hover:text-nk-text",
          )}
        >
          <ListFilter className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs font-medium text-nk-text-muted">
          {ariaLabel}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as T)}
        >
          {tabs.map((tab) => (
            <DropdownMenuRadioItem
              key={tab.id}
              value={tab.id}
              className="flex cursor-pointer items-center justify-between gap-2 text-xs"
            >
              <span className="truncate font-medium text-nk-text">
                {tab.label}
              </span>
              {tab.count !== undefined && (
                <span className="ml-auto rounded-md bg-nk-warm px-1.5 py-0.5 text-xs text-nk-text-muted tabular-nums">
                  {tab.count}
                </span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Constructive empty state with framed icon container and optional recovery CTA. */
export function AdminEmptyState({
  icon: Icon,
  title,
  subtitle,
  onReset,
  resetLabel,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  onReset?: () => void;
  resetLabel?: string;
}) {
  const t = useTranslations("admin.shared");

  return (
    <div className="px-6 py-16 text-center">
      <div
        className="mx-auto mb-3.5 flex size-12 items-center justify-center rounded-xl border border-[#EAD9D1] bg-[#FDF8F6] text-[#C2633B] shadow-2xs"
        aria-hidden="true"
      >
        <Icon className="size-5" />
      </div>
      <p className="text-sm font-semibold text-nk-text">{title}</p>
      {subtitle && (
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-nk-text-muted">
          {subtitle}
        </p>
      )}
      {onReset && (
        <div className="mt-4">
          <Button variant="outline" size="sm" onClick={onReset}>
            {resetLabel || t("resetFilters")}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Full-card shadcn Base Skeleton loader covering KPI cards + directory panel. */
export function AdminDirectorySkeleton({
  title,
  kpis = 3,
  rows = 5,
  showBadge = true,
  actionButtons = 1,
  showSearch = true,
  showTabs = true,
}: {
  title: string;
  kpis?: 0 | 3 | 4;
  rows?: number;
  showBadge?: boolean;
  actionButtons?: number;
  showSearch?: boolean;
  showTabs?: boolean;
}) {
  return (
    <AdminPageShell
      title={title}
      badge={showBadge ? <Skeleton className="h-5 w-20 rounded-full" /> : undefined}
      actions={
        actionButtons > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {Array.from({ length: actionButtons }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-24 rounded-lg" />
            ))}
          </div>
        ) : undefined
      }
    >
      <div aria-busy="true" className="space-y-7">
        {kpis > 0 && <AdminKpiStripSkeleton kpis={kpis === 3 ? 3 : 4} />}

        <Card className="overflow-hidden rounded-xl border-[#E5E4DE] shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
          <CardHeader className="flex flex-col gap-4 border-b border-nk-border bg-[#FAF8F4] px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-start gap-3">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3.5 w-72 max-w-full" />
              </div>
            </div>
            {(showSearch || showTabs) && (
              <div className="flex items-center gap-2">
                {showSearch && <Skeleton className="h-9 flex-1 sm:w-72 sm:flex-initial" />}
                {showTabs && <Skeleton className="size-9 shrink-0 rounded-lg" />}
              </div>
            )}
          </CardHeader>
          <CardContent className="divide-y divide-nk-border p-0">
            {Array.from({ length: rows }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="size-8 shrink-0 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                </div>
                <div className="hidden space-y-1.5 md:block">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="hidden h-4 w-24 sm:block" />
                <Skeleton className="h-6 w-16 rounded-full" />
                <Skeleton className="size-8 rounded-md" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AdminPageShell>
  );
}
