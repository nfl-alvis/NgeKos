"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Coins,
  Flag,
  RefreshCw,
  Star,
  Undo2,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/components/SessionProvider";
import AdminPageShell from "@/components/admin/AdminPageShell";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatIDR } from "@/lib/utils";

interface DashboardSummary {
  kpis: {
    grossRevenue: number;
    totalFee: number;
    settledCount: number;
    activeBookings: number;
    awaitingPaymentBookings: number;
    occupancyPct: number;
    occupiedRooms: number;
    totalRooms: number;
    totalUsers: number;
    ownersCount: number;
    seekersCount: number;
  };
  queues: {
    pendingVerifications: number;
    pendingPayouts: number;
    pendingPayoutAmount: number;
    pendingRefunds: number;
    openReports: number;
  };
  settlementTimeline: Array<{
    amount: number;
    fee: number;
    at: string;
  }>;
  recentTransactions: Array<{
    id: string;
    payer: string;
    propertyName: string;
    method: string;
    amount: number;
    fee: number;
    at: string;
  }>;
  verificationQueue: Array<{
    id: string;
    submittedAt: string;
    daysWaiting: number;
    propertyName: string;
    propertySlug: string;
    city: string;
    ownerName: string;
  }>;
  openReportsList: Array<{
    id: string;
    targetType: string;
    reason: string;
    createdAt: string;
  }>;
  topProperties: Array<{
    id: string;
    slug: string;
    name: string;
    city: string;
    averageRating: number;
    reviewCount: number;
    minMonthlyPrice: number;
    totalRooms: number;
    occupiedRooms: number;
    occupancyPct: number;
  }>;
}

const chartConfig = {
  gross: { label: "Volume", color: "var(--chart-1)" },
} satisfies ChartConfig;

function buildTrailingSixMonths(
  timeline: DashboardSummary["settlementTimeline"],
  locale: string,
) {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    month: "short",
  });
  const buckets = new Map<
    string,
    { label: string; gross: number; fee: number }
  >();

  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1),
    );
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.set(key, { label: fmt.format(d), gross: 0, fee: 0 });
  }

  for (const item of timeline) {
    const parsed = new Date(item.at);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, "0")}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.gross += Number(item.amount || 0);
      bucket.fee += Number(item.fee || 0);
    }
  }

  return Array.from(buckets.values());
}

export default function AdminDashboardPage() {
  const t = useTranslations("admin.dashboard");
  const tu = useTranslations("admin.units");
  const locale = useLocale();
  const dateLocale = locale === "id" ? "id-ID" : "en-GB";
  const { user, login } = useSession();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);

  const reloadSummary = useCallback(async () => {
    setLoading(true);
    setFetchError(false);
    try {
      const res = await fetch("/api/admin/summary");
      if (!res.ok) {
        setFetchError(true);
        return;
      }
      const json = (await res.json()) as { data?: DashboardSummary };
      if (json?.data) {
        setSummary(json.data);
      }
    } catch {
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/summary")
      .then((res) => {
        if (!res.ok) throw new Error("summary_error");
        return res.json() as Promise<{ data?: DashboardSummary }>;
      })
      .then((json) => {
        if (active && json?.data) {
          setSummary(json.data);
        }
      })
      .catch(() => {
        if (active) setFetchError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const kpis = summary?.kpis;
  const queues = summary?.queues;
  const attentionCount = queues
    ? queues.pendingVerifications +
      queues.pendingPayouts +
      queues.pendingRefunds +
      queues.openReports
    : 0;

  const chartData = useMemo(
    () => buildTrailingSixMonths(summary?.settlementTimeline ?? [], locale),
    [summary?.settlementTimeline, locale],
  );
  const hasChartData = useMemo(
    () => chartData.some((d) => d.gross > 0),
    [chartData],
  );
  const chartTotals = useMemo(
    () =>
      chartData.reduce(
        (acc, d) => ({ gross: acc.gross + d.gross, fee: acc.fee + d.fee }),
        { gross: 0, fee: 0 },
      ),
    [chartData],
  );

  const actionItems = [
    {
      href: "/admin/verification",
      label: t("qaVerification"),
      count: queues?.pendingVerifications ?? 0,
      detail:
        (queues?.pendingVerifications ?? 0) > 0
          ? t("qaOpen", { count: queues?.pendingVerifications ?? 0 })
          : t("qaClear"),
      icon: CheckCircle2,
    },
    {
      href: "/admin/finance",
      label: t("qaPayouts"),
      count: queues?.pendingPayouts ?? 0,
      detail:
        (queues?.pendingPayouts ?? 0) > 0
          ? t("qaOpenAmount", {
              count: queues?.pendingPayouts ?? 0,
              amount: formatIDR(queues?.pendingPayoutAmount ?? 0),
            })
          : t("qaClear"),
      icon: Coins,
    },
    {
      href: "/admin/refunds",
      label: t("qaRefunds"),
      count: queues?.pendingRefunds ?? 0,
      detail:
        (queues?.pendingRefunds ?? 0) > 0
          ? t("qaOpen", { count: queues?.pendingRefunds ?? 0 })
          : t("qaClear"),
      icon: Undo2,
    },
    {
      href: "/admin/reports",
      label: t("qaReports"),
      count: queues?.openReports ?? 0,
      detail:
        (queues?.openReports ?? 0) > 0
          ? t("qaOpen", { count: queues?.openReports ?? 0 })
          : t("qaClear"),
      icon: Flag,
    },
  ];

  const roleDisplay =
    user?.role === "owner" ? t("roleOwner") : t("roleUser");

  if (loading) {
    return (
      <AdminPageShell
        title={t("title")}
        badge={<Skeleton className="h-5 w-28 rounded-full" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-8 w-32 rounded-lg" />
            <Skeleton className="h-8 w-36 rounded-lg" />
          </div>
        }
      >
        <div aria-busy="true" className="space-y-6">
          {/* 4-card KPI summary skeleton */}
          <Card className="grid grid-cols-1 divide-y divide-nk-border overflow-hidden sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2.5 px-5 py-4">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-7 w-32" />
                <Skeleton className="h-3 w-36" />
              </div>
            ))}
          </Card>

          {/* 4-tile operational attention bar skeleton */}
          <Card className="grid grid-cols-1 divide-y divide-nk-border overflow-hidden sm:grid-cols-2 sm:divide-x sm:divide-y xl:grid-cols-4 xl:divide-y-0">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 px-5 py-3.5">
                <Skeleton className="size-4 shrink-0 rounded-full" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            ))}
          </Card>

          {/* Asymmetric 2-column full-card skeletons */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="flex flex-col gap-6 xl:col-span-8">
              <Card>
                <CardHeader className="flex-row items-start justify-between gap-3 p-5 sm:p-6">
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-52" />
                    <Skeleton className="h-3.5 w-72 max-w-full" />
                  </div>
                  <Skeleton className="h-4 w-28 shrink-0" />
                </CardHeader>
                <CardContent className="px-5 pb-5 sm:px-6 sm:pb-6">
                  <div className="flex h-52 items-end gap-4 pt-4">
                    {[28, 36, 85, 82, 24, 48].map((h, i) => (
                      <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                        <Skeleton
                          className="w-full max-w-11"
                          style={{ height: `${h}%` }}
                        />
                        <Skeleton className="h-3 w-8" />
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex gap-5 border-t border-nk-border/60 pt-3">
                    <Skeleton className="h-3.5 w-36" />
                    <Skeleton className="h-3.5 w-32" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex-row items-center justify-between gap-3 border-b border-nk-border px-5 py-4">
                  <div className="space-y-1.5">
                    <Skeleton className="h-5 w-36" />
                    <Skeleton className="h-3.5 w-64 max-w-full" />
                  </div>
                  <Skeleton className="h-3.5 w-24" />
                </CardHeader>
                <CardContent className="divide-y divide-nk-border p-0">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-4 px-5 py-3.5"
                    >
                      <Skeleton className="h-4 w-44" />
                      <Skeleton className="h-4 w-16" />
                      <Skeleton className="hidden h-3 w-28 sm:block" />
                      <Skeleton className="hidden h-4 w-20 sm:block" />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-col gap-6 xl:col-span-4">
              {[0, 1, 2].map((cardIdx) => (
                <Card key={cardIdx}>
                  <CardHeader className="flex-row items-center justify-between gap-2 border-b border-nk-border px-5 py-4">
                    <Skeleton className="h-5 w-36" />
                    <Skeleton className="h-3.5 w-16" />
                  </CardHeader>
                  <CardContent className="divide-y divide-nk-border p-0">
                    {(cardIdx === 0 ? [0] : cardIdx === 1 ? [0, 1, 2, 3, 4] : [0, 1, 2]).map(
                      (rowIdx) => (
                        <div
                          key={rowIdx}
                          className="flex items-center justify-between gap-3 px-5 py-3.5"
                        >
                          <div className="space-y-1.5">
                            <Skeleton className="h-4 w-36" />
                            <Skeleton className="h-3 w-24" />
                          </div>
                          <Skeleton className="h-4 w-20" />
                        </div>
                      ),
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        summary ? (
          <StatusBadge
            color={attentionCount > 0 ? "yellow" : "gray"}
            className="tabular-nums"
          >
            {attentionCount > 0
              ? t("badgeAttention", { count: attentionCount })
              : t("badgeClear")}
          </StatusBadge>
        ) : null
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" href="/admin/verification">
            {t("actionVerification")}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
          <Button variant="outline" size="sm" href="/admin/finance">
            {t("actionFinance")}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      }
    >
      {/* Non-admin role warning */}
      {(!user || user.role !== "admin") && (
        <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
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

      {fetchError && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {t("loadError")}
          </span>
          <Button variant="outline" size="sm" onClick={reloadSummary}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {t("retryBtn")}
          </Button>
        </div>
      )}

      {/* Unified hairline-divided KPI ledger strip */}
      <section
        aria-label={t("title")}
        className="mb-6 grid grid-cols-1 divide-y divide-nk-border overflow-hidden rounded-lg border border-nk-border bg-nk-surface sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statRevenue")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {loading ? "—" : formatIDR(kpis?.grossRevenue ?? 0)}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {loading
              ? "—"
              : t("statRevenueNote", {
                  count: kpis?.settledCount ?? 0,
                  fee: formatIDR(kpis?.totalFee ?? 0),
                })}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statBookings")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {loading ? "—" : (kpis?.activeBookings ?? 0)}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {loading
              ? "—"
              : t("statBookingsNote", {
                  awaiting: kpis?.awaitingPaymentBookings ?? 0,
                })}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statOccupancy")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {loading ? "—" : `${kpis?.occupancyPct ?? 0}%`}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {loading
              ? "—"
              : t("statOccupancyNote", {
                  occupied: kpis?.occupiedRooms ?? 0,
                  rooms: kpis?.totalRooms ?? 0,
                })}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statUsers")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {loading ? "—" : (kpis?.totalUsers ?? 0)}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {loading
              ? "—"
              : t("statUsersNote", {
                  owners: kpis?.ownersCount ?? 0,
                  seekers: kpis?.seekersCount ?? 0,
                })}
          </p>
        </div>
      </section>

      {/* Operational attention bar (4 concise non-truncated queues) */}
      <section className="mb-6 grid grid-cols-1 overflow-hidden rounded-lg border border-nk-border bg-nk-surface divide-y divide-nk-border sm:grid-cols-2 sm:divide-x sm:divide-y xl:grid-cols-4 xl:divide-y-0">
        {actionItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-nk-warm/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
          >
            <div className="flex min-w-0 items-center gap-3">
              <item.icon
                className="size-4 shrink-0 text-nk-text-muted"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-nk-text">
                  {item.label}
                </p>
                <p className="truncate text-xs text-nk-text-muted tabular-nums">
                  {loading ? "—" : item.detail}
                </p>
              </div>
            </div>
            {!loading && item.count > 0 && (
              <span
                className="size-2 shrink-0 rounded-full bg-[#8A6A1F]"
                aria-hidden="true"
              />
            )}
          </Link>
        ))}
      </section>

      {/* Asymmetric two-column operational workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Primary left column (8 cols) */}
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-8">
          {/* Monthly settlement volume chart */}
          <section className="rounded-lg border border-nk-border bg-nk-surface p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-nk-text">
                  {t("revenueTitle")}
                </h2>
                <p className="mt-0.5 text-xs text-nk-text-muted">
                  {t("revenueSubtitle")}
                </p>
              </div>
              <span className="text-xs font-medium text-nk-text-muted tabular-nums">
                {t("feeYtd", { value: formatIDR(kpis?.totalFee ?? 0) })}
              </span>
            </div>

            {!hasChartData ? (
              <div className="flex h-56 flex-col items-center justify-center px-4 text-center">
                <BarChart3
                  className="mb-2 size-6 text-nk-text-muted"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-nk-text">
                  {t("chartEmptyTitle")}
                </p>
                <p className="mt-1 max-w-sm text-xs text-nk-text-muted">
                  {t("chartEmptyDesc")}
                </p>
              </div>
            ) : (
              <>
                <ChartContainer config={chartConfig} className="h-56 w-full">
                <BarChart
                  accessibilityLayer
                  data={chartData}
                  margin={{ top: 8, left: 4, right: 8 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    fontSize={12}
                    interval="preserveStartEnd"
                    minTickGap={14}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    fontSize={12}
                    tickFormatter={(v) => {
                      const n = Number(v || 0);
                      if (n >= 1_000_000)
                        return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
                      if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
                      return String(n);
                    }}
                  />
                  <ChartTooltip
                    cursor={{ fill: "var(--color-nk-warm)" }}
                    content={
                      <ChartTooltipContent
                        formatter={(value, _name, item) => {
                          const feeValue = Number(item?.payload?.fee ?? 0);
                          return (
                            <div className="flex flex-col gap-1 text-xs tabular-nums">
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-nk-text-muted">
                                  {t("chartVolumeLabel")}
                                </span>
                                <span className="font-medium text-nk-text">
                                  {formatIDR(Number(value) || 0)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-nk-text-muted">
                                  {t("chartFeeLabel")}
                                </span>
                                <span className="font-medium text-nk-text">
                                  {formatIDR(feeValue)}
                                </span>
                              </div>
                            </div>
                          );
                        }}
                      />
                    }
                  />
                  <Bar
                    dataKey="gross"
                    fill="var(--chart-1)"
                    maxBarSize={44}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ChartContainer>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-nk-border/60 pt-3 text-xs text-nk-text-muted tabular-nums">
                <span className="flex items-center gap-1.5">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: "var(--chart-1)" }}
                  />
                  {t("chartVolumeLabel")}:{" "}
                  <strong className="font-medium text-nk-text">
                    {formatIDR(chartTotals.gross)}
                  </strong>
                </span>
                <span>
                  {t("chartFeeLabel")}:{" "}
                  <strong className="font-medium text-nk-text">
                    {formatIDR(chartTotals.fee)}
                  </strong>
                </span>
              </div>
              </>
            )}
          </section>

          {/* Top verified properties & live occupancy */}
          <section className="min-w-0 overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
            <div className="flex items-center justify-between gap-3 border-b border-nk-border px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-nk-text">
                  {t("topTitle")}
                </h2>
                <p className="mt-0.5 text-xs text-nk-text-muted">
                  {t("topSubtitle")}
                </p>
              </div>
              <Link
                href="/admin/properties"
                className="shrink-0 text-xs font-medium text-nk-accent underline underline-offset-4 hover:opacity-80"
              >
                {t("topSeeAll")}
              </Link>
            </div>

            {!summary?.topProperties.length ? (
              <p className="px-5 py-10 text-center text-sm text-nk-text-muted">
                {t("topEmpty")}
              </p>
            ) : (
              <>
                <div className="divide-y divide-nk-border sm:hidden">
                  {summary.topProperties.map((p) => (
                    <div key={p.id} className="space-y-1.5 px-4 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <Link
                          href={`/kost/${p.slug}`}
                          className="truncate text-sm font-medium text-nk-text hover:underline"
                        >
                          {p.name}
                        </Link>
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-nk-text">
                          <Star
                            className="size-3.5 text-nk-star"
                            aria-hidden="true"
                          />
                          {p.averageRating.toFixed(1)} ({p.reviewCount})
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-nk-text-muted">
                        <span>{p.city}</span>
                        <span className="tabular-nums">
                          {p.occupiedRooms}/{p.totalRooms} ({p.occupancyPct}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden min-w-0 sm:block">
                  <Table className="w-full table-fixed text-sm">
                    <TableHeader>
                      <TableRow className="border-b border-nk-border bg-nk-bg/60 text-xs text-nk-text-muted hover:bg-transparent">
                        <TableHead className="w-[40%] px-5 py-3 font-medium">
                          {t("topColProperty")}
                        </TableHead>
                        <TableHead className="w-[18%] px-3 py-3 font-medium">
                          {t("topColRating")}
                        </TableHead>
                        <TableHead className="w-[24%] px-3 py-3 font-medium">
                          {t("topColOccupancy")}
                        </TableHead>
                        <TableHead className="w-[18%] px-5 py-3 font-medium">
                          {t("topColCity")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.topProperties.map((p) => (
                        <TableRow
                          key={p.id}
                          className="border-b border-nk-border last:border-b-0 hover:bg-nk-warm/40"
                        >
                          <TableCell className="px-5 py-3.5">
                            <Link
                              href={`/kost/${p.slug}`}
                              className="block truncate font-medium text-nk-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
                            >
                              {p.name}
                            </Link>
                          </TableCell>
                          <TableCell className="px-3 py-3.5">
                            <span className="inline-flex items-center gap-1 tabular-nums text-nk-text">
                              <Star
                                className="size-3.5 fill-none text-nk-star"
                                aria-hidden="true"
                                strokeWidth={1.6}
                              />
                              <span className="text-nk-star">
                                {p.averageRating.toFixed(1)}
                              </span>
                              <span className="text-xs text-nk-text-muted">
                                ({p.reviewCount})
                              </span>
                            </span>
                          </TableCell>
                          <TableCell className="px-3 py-3.5">
                            <div className="flex items-center gap-2">
                              <Progress
                                value={p.occupancyPct}
                                className="h-1.5 w-16 bg-nk-border"
                              />
                              <span className="text-xs tabular-nums text-nk-text-muted">
                                {p.occupancyPct}% ({p.occupiedRooms}/
                                {p.totalRooms})
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="truncate px-5 py-3.5 text-nk-text-muted">
                            {p.city}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </section>
        </div>

        {/* Operational right rail (4 cols) */}
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-4">
          {/* Pending verifications */}
          <section className="overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
            <div className="flex items-center justify-between gap-2 border-b border-nk-border px-5 py-4">
              <h2 className="text-lg font-semibold tracking-tight text-nk-text">
                {t("verifTitle")}
              </h2>
              <Link
                href="/admin/verification"
                className="text-xs font-medium text-nk-accent underline underline-offset-4 hover:opacity-80"
              >
                {t("verifSeeAll")}
              </Link>
            </div>
            {!summary?.verificationQueue.length ? (
              <div className="flex items-center justify-between gap-3 px-5 py-5 text-xs text-nk-text-muted">
                <span>{t("verifEmpty")}</span>
                <Link
                  href="/admin/verification/history"
                  className="shrink-0 font-medium text-nk-accent underline underline-offset-4 hover:opacity-80"
                >
                  {t("verifHistoryLink")}
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-nk-border">
                {summary.verificationQueue.map((item) => {
                  const subDate = new Date(item.submittedAt);
                  const days = item.daysWaiting;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-nk-text">
                          {item.propertyName}
                        </p>
                        <p className="truncate text-xs text-nk-text-muted">
                          {item.ownerName} ·{" "}
                          {subDate.toLocaleDateString(dateLocale, {
                            day: "numeric",
                            month: "short",
                          })}
                        </p>
                      </div>
                      <StatusBadge color={days >= 5 ? "red" : "yellow"}>
                        {tu("days", { count: days })}
                      </StatusBadge>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent settled payments */}
          <section className="overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
            <div className="flex items-center justify-between gap-2 border-b border-nk-border px-5 py-4">
              <h2 className="text-lg font-semibold tracking-tight text-nk-text">
                {t("txTitle")}
              </h2>
              <Link
                href="/admin/payments"
                className="text-xs font-medium text-nk-accent underline underline-offset-4 hover:opacity-80"
              >
                {t("txSeeAll")}
              </Link>
            </div>
            {!summary?.recentTransactions.length ? (
              <p className="px-5 py-6 text-xs text-nk-text-muted">
                {t("txEmpty")}
              </p>
            ) : (
              <div className="divide-y divide-nk-border">
                {summary.recentTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-baseline justify-between gap-3 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-nk-text">
                        {tx.propertyName}
                      </p>
                      <p className="truncate text-xs text-nk-text-muted">
                        {tx.payer} ·{" "}
                        {new Date(tx.at).toLocaleDateString(dateLocale, {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-nk-text tabular-nums">
                      {formatIDR(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Open moderation reports */}
          <section className="overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
            <div className="flex items-center justify-between gap-2 border-b border-nk-border px-5 py-4">
              <h2 className="text-lg font-semibold tracking-tight text-nk-text">
                {t("reportsTitle")}
              </h2>
              <Link
                href="/admin/reports"
                className="text-xs font-medium text-nk-accent underline underline-offset-4 hover:opacity-80"
              >
                {t("reportsSeeAll")}
              </Link>
            </div>
            {!summary?.openReportsList.length ? (
              <p className="px-5 py-5 text-xs text-nk-text-muted">
                {t("reportsEmpty")}
              </p>
            ) : (
              <div className="divide-y divide-nk-border">
                {summary.openReportsList.map((r) => (
                  <div key={r.id} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge color="red">{r.targetType}</StatusBadge>
                      <span className="text-xs tabular-nums text-nk-text-muted">
                        {new Date(r.createdAt).toLocaleDateString(dateLocale, {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-nk-text">
                      {r.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AdminPageShell>
  );
}
