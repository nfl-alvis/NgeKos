"use client";

import { useState, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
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
import { StatusBadge } from "@/components/StatusBadge";

const ROOM_STATUS_KEYS = ["occupied", "available", "reserved", "repair"] as const;

const STATUS_CHART_TOKENS: Record<(typeof ROOM_STATUS_KEYS)[number], string> = {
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
  paidAt?: string | null;
  dueDate?: string | null;
}

/** Room unit distribution card for a single selectable owner property. */
export default function OwnerDashboardInsights({
  properties: initialProperties,
}: {
  pendingBookingsCount?: number;
  properties?: InsightProperty[];
  invoices?: InsightInvoiceInput[];
} = {}) {
  const t = useTranslations("owner.insights");
  const locale = useLocale();
  const isEn = locale === "en";
  const [fetchedProperties, setFetchedProperties] = useState<InsightProperty[]>([]);

  useEffect(() => {
    if (initialProperties) return;
    const controller = new AbortController();
    fetch("/api/properties?mine=true", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (Array.isArray(json?.data)) setFetchedProperties(json.data as InsightProperty[]);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [initialProperties]);

  const properties = initialProperties ?? fetchedProperties;
  const [selectedSlug, setSelectedSlug] = useState(properties[0]?.slug ?? "");
  const selected =
    properties.find((property) => property.slug === selectedSlug) ?? properties[0];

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
    <div className="flex h-full flex-col rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <div className="flex items-start justify-between gap-2 border-b border-nk-border p-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-nk-text">{t("properties")}</h2>
          <p className="text-xs text-nk-text-muted">
            {isEn ? "Room unit distribution" : "Distribusi status unit kamar"}
          </p>
        </div>
        <Link
          href={selected ? `/owner/properties/${selected.slug}` : "/owner/properties"}
          className="shrink-0 text-xs font-medium text-nk-accent underline underline-offset-4 hover:text-nk-accent-dark"
        >
          {t("manage")}
        </Link>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        {selected ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger
                  className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-nk-border bg-nk-section px-3 py-1.5 text-xs font-medium text-nk-text transition-colors hover:bg-nk-warm focus:outline-none cursor-pointer"
                  aria-label={t("properties")}
                >
                  <span className="max-w-[170px] truncate">{selected.name}</span>
                  <ChevronDown className="size-3 shrink-0 text-nk-text-muted" aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-64 overflow-y-auto">
                  <DropdownMenuRadioGroup value={selected.slug} onValueChange={setSelectedSlug}>
                    {properties.map((property) => (
                      <DropdownMenuRadioItem key={property.slug} value={property.slug}>
                        {property.name}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>

              {selectedTotal > 0 && (
                <StatusBadge color="green" className="tabular-nums">
                  {roomSummary.occupancyPct}% {isEn ? "Occupied" : "Terisi"}
                </StatusBadge>
              )}
            </div>

            {selectedTotal > 0 ? (
              <div className="mt-4 flex flex-col items-center gap-4">
                <ChartContainer
                  config={roomConfig}
                  className="mx-auto aspect-square h-[156px] shrink-0"
                >
                  <PieChart>
                    <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={74}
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
                                  className="fill-nk-text text-lg font-bold"
                                >
                                  {Math.round((selectedFilled / selectedTotal) * 100)}%
                                </tspan>
                                <tspan
                                  x={viewBox.cx}
                                  y={viewBox.cy + 12}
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

                <div className="grid w-full grid-cols-2 gap-2">
                  {selectedCounts.map(({ key, count }) => (
                    <div
                      key={key}
                      className="flex items-center justify-between rounded-lg border border-nk-border bg-nk-section/40 px-2.5 py-2 text-xs"
                    >
                      <span className="flex items-center gap-1.5 text-nk-text min-w-0">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: STATUS_CHART_TOKENS[key] }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{t(key)}</span>
                      </span>
                      <span className="font-semibold tabular-nums text-nk-text">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-nk-text-muted">{t("noRooms")}</p>
            )}
          </>
        ) : (
          <p className="py-8 text-center text-xs text-nk-text-muted">
            {isEn ? "No properties registered yet." : "Belum ada properti terdaftar."}
          </p>
        )}
      </div>
    </div>
  );
}
