"use client";

import { useState, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  MessageSquare,
  Wrench,
} from "lucide-react";
import { Label, Pie, PieChart } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";
import {
  summarizeOwnerRoomStatuses,
  type OwnerPropertyRoomLike,
} from "@/lib/owner-dashboard-metrics";
import { formatIDR } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";

const ROOM_STATUS_KEYS = ["occupied", "available", "reserved", "repair"] as const;

const STATUS_CHART_TOKENS: Record<"occupied" | "available" | "reserved" | "repair", string> = {
  occupied: "#2F6B3C",
  available: "#33517C",
  reserved: "#D97706",
  repair: "#DC2626",
};

interface InsightProperty extends OwnerPropertyRoomLike {
  id: string;
  slug: string;
  name: string;
  city: string;
  status?: string;
}

export interface InsightInvoiceInput {
  id: string;
  code?: string | null;
  status?: string | null;
  tenantName?: string | null;
  tenant?: { fullName?: string | null } | null;
  notes?: string | null;
  period?: string | null;
  amountSnapshot?: number | string | null;
  amount?: number | string | null;
  dueDate?: string | null;
}

interface ConversationSummaryDto {
  unreadCount?: number;
  unread?: number;
}

export default function OwnerDashboardInsights({
  pendingBookingsCount,
  properties: initialProperties,
  invoices: initialInvoices,
}: {
  pendingBookingsCount?: number;
  properties?: InsightProperty[];
  invoices?: InsightInvoiceInput[];
} = {}) {
  const t = useTranslations("owner.insights");
  const locale = useLocale();
  const isEn = locale === "en";
  const [fetchedProperties, setFetchedProperties] = useState<InsightProperty[]>([]);
  const [fetchedInvoices, setFetchedInvoices] = useState<InsightInvoiceInput[]>([]);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    if (!initialProperties) {
      fetch("/api/properties?mine=true", { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (Array.isArray(json?.data)) setFetchedProperties(json.data as InsightProperty[]);
        })
        .catch(() => {});
    }

    if (!initialInvoices) {
      fetch("/api/invoices", { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (Array.isArray(json?.data)) setFetchedInvoices(json.data as InsightInvoiceInput[]);
        })
        .catch(() => {});
    }

    fetch("/api/conversations", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (Array.isArray(json?.data)) {
          const unread = (json.data as ConversationSummaryDto[]).reduce(
            (sum, c) => sum + Number(c.unreadCount || c.unread || 0),
            0
          );
          setUnreadMessagesCount(unread);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [initialProperties, initialInvoices]);

  const properties = initialProperties ?? fetchedProperties;
  const rawInvoices = initialInvoices ?? fetchedInvoices;
  const unpaid = rawInvoices
    .filter((i) => i.status !== "PAID" && i.status !== "CANCELLED")
    .map((i) => ({
      id: i.code || i.id,
      tenantName: i.tenant?.fullName || i.tenantName || (isEn ? "Tenant" : "Penyewa"),
      period: i.notes || i.period || (isEn ? "Current billing cycle" : "Periode Berjalan"),
      amount: Number(i.amountSnapshot || i.amount || 0),
      dueDate: typeof i.dueDate === "string" ? i.dueDate.slice(0, 10) : "",
    }));

  const pendingCount = pendingBookingsCount ?? 0;
  const maintenanceCount = properties.reduce(
    (sum, p) => sum + summarizeOwnerRoomStatuses(p).repair,
    0
  );

  const actions = [
    {
      label: "bookings",
      count: pendingCount,
      href: "/owner/bookings",
      icon: CalendarClock,
      toneClass: pendingCount > 0 ? "text-[#8A6A1F]" : "text-nk-text-muted",
    },
    {
      label: "messages",
      count: unreadMessagesCount,
      href: "/owner/messages",
      icon: MessageSquare,
      toneClass: unreadMessagesCount > 0 ? "text-[#33517C]" : "text-nk-text-muted",
    },
    {
      label: "maintenance",
      count: maintenanceCount,
      href: "/owner/properties",
      icon: Wrench,
      toneClass: maintenanceCount > 0 ? "text-[#9C3B32]" : "text-nk-text-muted",
    },
  ] as const;

  const [selectedSlug, setSelectedSlug] = useState(properties[0]?.slug ?? "");
  const effectiveSelected =
    properties.find((property) => property.slug === selectedSlug) ?? properties[0];
  const selected = effectiveSelected;

  const roomConfig = {
    occupied: { label: t("occupied"), color: STATUS_CHART_TOKENS.occupied },
    available: { label: t("available"), color: STATUS_CHART_TOKENS.available },
    reserved: { label: t("reserved"), color: STATUS_CHART_TOKENS.reserved },
    repair: { label: t("repair"), color: STATUS_CHART_TOKENS.repair },
  } satisfies ChartConfig;

  const roomSummary = summarizeOwnerRoomStatuses(selected);
  const selectedTotal = roomSummary.total;
  const selectedFilled = roomSummary.occupied;
  const selectedCounts = ROOM_STATUS_KEYS.map((key) => ({
    key,
    count: roomSummary[key],
  }));
  const pieData = selectedCounts
    .filter((c) => c.count > 0)
    .map((c) => ({ name: c.key, value: c.count, fill: STATUS_CHART_TOKENS[c.key] }));

  return (
    <section className="mt-10 space-y-6" aria-labelledby="operations-title">
      <div>
        <h2 id="operations-title" className="text-lg font-semibold tracking-tight text-nk-text sm:text-xl">
          {t("title")}
        </h2>
        <p className="mt-1 text-sm text-nk-text-muted">
          {isEn
            ? "Overview of unit room availability and active rental payment status."
            : "Pantau ketersediaan unit kamar dan status tagihan sewa properti Anda."}
        </p>
      </div>

      {/* Unified Operational Shortcut Strip */}
      <div className="grid grid-cols-1 divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {actions.map((action) => (
          <Link
            key={action.label}
            href={action.href}
            className="group flex items-center justify-between px-5 py-4 transition-colors hover:bg-nk-warm/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-nk-accent"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-nk-text-muted">
                <action.icon className={`size-3.5 shrink-0 ${action.toneClass}`} aria-hidden="true" />
                <span>{t(action.label)}</span>
              </div>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                {action.count}
              </p>
            </div>
            <ArrowUpRight
              className="size-4 shrink-0 text-nk-text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-nk-accent"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>

      {/* 2 Operations Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Room Status by Property */}
        <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-nk-border pb-4">
            <div>
              <h3 className="text-base font-semibold text-nk-text">{t("properties")}</h3>
              <p className="text-xs text-nk-text-muted">
                {isEn ? "Room unit distribution" : "Distribusi status unit kamar"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger
                  className="flex items-center gap-1.5 rounded-lg border border-nk-border bg-nk-section px-3 py-1.5 text-xs font-medium text-nk-text transition-colors hover:bg-nk-warm focus:outline-none"
                  aria-label={t("properties")}
                >
                  <span className="max-w-[140px] truncate">{selected?.name ?? "-"}</span>
                  <ChevronDown className="size-3 text-nk-text-muted" aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuRadioGroup value={selectedSlug} onValueChange={setSelectedSlug}>
                    {properties.map((property) => (
                      <DropdownMenuRadioItem key={property.slug} value={property.slug}>
                        {property.name}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <Link
                href="/owner/properties"
                className="text-xs text-nk-accent underline underline-offset-4 hover:text-nk-accent-dark"
              >
                {t("manage")}
              </Link>
            </div>
          </div>

          {selected ? (
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <Link
                    href={`/owner/properties/${selected.slug}`}
                    className="font-medium text-nk-text hover:underline text-sm"
                  >
                    {selected.name}
                  </Link>
                  <p className="text-xs text-nk-text-muted">
                    {selected.city} ·{" "}
                    {selected.status === "VERIFIED"
                      ? t("verified")
                      : selected.status === "REJECTED"
                        ? t("rejected")
                        : t("pending")}
                  </p>
                </div>
                {selectedTotal > 0 && (
                  <StatusBadge color="green" className="tabular-nums">
                    {Math.round((selectedFilled / selectedTotal) * 100)}% {isEn ? "Occupied" : "Terisi"}
                  </StatusBadge>
                )}
              </div>

              {selectedTotal > 0 ? (
                <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
                  <ChartContainer
                    config={roomConfig}
                    className="mx-auto aspect-square h-[190px] flex-shrink-0"
                  >
                    <PieChart>
                      <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={58}
                        outerRadius={90}
                        strokeWidth={3}
                        stroke="var(--background)"
                      >
                        <Label
                          content={({ viewBox }) => {
                            if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                              return (
                                <text
                                  x={viewBox.cx}
                                  y={viewBox.cy}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                >
                                  <tspan
                                    x={viewBox.cx}
                                    y={viewBox.cy - 6}
                                    className="fill-nk-text text-xl font-bold"
                                  >
                                    {Math.round((selectedFilled / selectedTotal) * 100)}%
                                  </tspan>
                                  <tspan
                                    x={viewBox.cx}
                                    y={viewBox.cy + 13}
                                    className="fill-nk-text-muted text-[10px]"
                                  >
                                    {t("occupied")}
                                  </tspan>
                                </text>
                              );
                            }
                          }}
                        />
                      </Pie>
                    </PieChart>
                  </ChartContainer>

                  <div className="grid w-full grid-cols-2 gap-3 sm:flex-1 sm:grid-cols-1">
                    {selectedCounts.map(({ key, count }) => (
                      <div
                        key={key}
                        className="flex items-center justify-between rounded-lg border border-nk-border bg-nk-section/40 p-2.5 text-xs"
                      >
                        <span className="flex items-center gap-2 text-nk-text">
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: STATUS_CHART_TOKENS[key] }}
                            aria-hidden="true"
                          />
                          <span>{t(key)}</span>
                        </span>
                        <span className="font-bold tabular-nums text-nk-text">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs text-nk-text-muted">{t("noRooms")}</p>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-nk-text-muted">
              {isEn ? "No properties registered yet." : "Belum ada properti terdaftar."}
            </p>
          )}
        </div>

        {/* Unpaid Invoices */}
        <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <div className="mb-4 flex items-center justify-between border-b border-nk-border pb-4">
            <div>
              <h3 className="text-base font-semibold text-nk-text">{t("invoices")}</h3>
              <p className="text-xs text-nk-text-muted">
                {isEn ? "Tenants awaiting payment" : "Daftar tagihan yang belum dibayar"}
              </p>
            </div>
            <Link
              href="/owner/invoices"
              className="text-xs font-medium text-nk-accent underline underline-offset-4 hover:text-nk-accent-dark"
            >
              {t("seeInvoices")}
            </Link>
          </div>

          <div className="mb-4 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8]/70 p-4">
            <p className="text-xs font-medium text-[#9C3B32]">{t("outstanding")}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-[#9C3B32] tabular-nums">
              {formatIDR(unpaid.reduce((sum, invoice) => sum + invoice.amount, 0))}
            </p>
            <p className="mt-0.5 text-xs text-[#9C3B32]/80 tabular-nums">
              {t("invoiceCount", { count: unpaid.length })}
            </p>
          </div>

          <div className="divide-y divide-[#F1EFE9]">
            {unpaid.slice(0, 3).map((invoice) => {
              const dueLabel = invoice.dueDate
                ? new Date(`${invoice.dueDate}T00:00:00Z`).toLocaleDateString(
                    locale === "id" ? "id-ID" : "en-GB",
                    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }
                  )
                : "-";
              return (
                <div key={invoice.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <p className="font-semibold text-nk-text">{invoice.tenantName}</p>
                    <p className="font-semibold text-[#9C3B32] tabular-nums">
                      {formatIDR(invoice.amount)}
                    </p>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-nk-text-muted">
                    <span className="truncate">
                      {invoice.id} · {invoice.period}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {t("due", { date: dueLabel })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {unpaid.length === 0 && (
            <p className="py-6 text-center text-xs text-nk-text-muted">{t("emptyInvoices")}</p>
          )}
        </div>
      </div>
    </section>
  );
}
