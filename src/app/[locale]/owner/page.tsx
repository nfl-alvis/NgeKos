"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  AlertCircle,
  Award,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Ellipsis,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import DashboardShell from "@/components/DashboardShell";
import OwnerDashboardInsights, { type InsightInvoiceInput } from "@/components/OwnerDashboardInsights";
import { StatusBadge } from "@/components/StatusBadge";
import { getKosImage } from "@/lib/kosImages";
import {
  computeOwnerChartData,
  computeOwnerStarDistribution,
  type OwnerPropertyRoomLike,
  type OwnerRevenueRange,
} from "@/lib/owner-dashboard-metrics";
import { cn, formatIDR } from "@/lib/utils";
import { useSession } from "@/components/SessionProvider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type RevenueRange = OwnerRevenueRange;

interface OwnerPropertyDto extends OwnerPropertyRoomLike {
  id: string;
  slug: string;
  name: string;
  city: string;
  status?: string;
  verified?: boolean;
  rating: number;
  reviewCount: number;
  imageSeed?: string;
}

interface OwnerBookingDto {
  id: string;
  code?: string | null;
  status: string;
  createdAt: string;
  propertyId?: string;
  propertyName?: string;
  roomType?: { name?: string | null } | string | null;
  roomNumber?: string;
  roomUnit?: { number?: string | null } | null;
  property?: { slug?: string | null; name?: string | null } | null;
  applicant?: { fullName?: string | null } | null;
  applicantName?: string | null;
  monthlyPriceSnapshot?: number | string | null;
  monthlyPrice?: number | string | null;
}

interface OwnerReviewDto {
  id: string;
  rating?: number | null;
  body?: string | null;
  createdAt?: string | null;
  author?: { fullName?: string | null } | null;
}

const ACTIVITY_COLORS = {
  approved: "bg-[#E9F4EC] text-[#2F6B3C] border border-[#BFDCC5]",
  booking: "bg-[#FBF3DC] text-[#8A6A1F] border border-[#EAD9A8]",
  expired: "bg-nk-section text-nk-text-muted border border-nk-border",
};

function StarIcon({ className }: { className?: string }) {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 xl:col-span-5">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="mt-3 h-9 w-48" />
          <Skeleton className="mt-6 h-3.5 w-56" />
        </div>
        <div className="grid grid-cols-1 divide-y divide-[#F1EFE9] rounded-xl border border-[#E5E4DE] bg-nk-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0 xl:col-span-7">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="p-5 space-y-2.5">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 space-y-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-44 w-full rounded-lg" />
          </div>
          <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 space-y-3">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
        <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 space-y-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}

interface OverviewPayload {
  walletSummary: { balance: number; heldBalance: number };
  props: OwnerPropertyDto[];
  hasProperties: boolean;
  books: OwnerBookingDto[];
  invs: InsightInvoiceInput[];
  revs: OwnerReviewDto[];
  dynMetrics: {
    revenue: number;
    filled: number;
    totalRooms: number;
    arrears: number;
    arrearsSum: number;
    pendingCount: number;
  } | null;
}

async function requestOwnerOverview(hasUser: boolean, signal?: AbortSignal): Promise<OverviewPayload> {
  const [propRes, bookRes, invRes, revRes, walletRes] = await Promise.all([
    fetch("/api/properties?mine=true", { signal }),
    fetch("/api/bookings", { signal }),
    fetch("/api/invoices", { signal }),
    fetch("/api/reviews", { signal }),
    fetch("/api/wallet", { signal }),
  ]);

  let walletSummary = { balance: 0, heldBalance: 0 };
  if (walletRes.ok) {
    const wJson = await walletRes.json().catch(() => null);
    if (wJson?.data) {
      walletSummary = {
        balance: Number(wJson.data.balance || 0),
        heldBalance: Number(wJson.data.heldBalance || 0),
      };
    }
  }

  if (!propRes.ok) {
    throw new Error("Failed to fetch properties");
  }

  const propJson = await propRes.json();
  const props = (Array.isArray(propJson.data) ? propJson.data : []) as OwnerPropertyDto[];

  if (hasUser && props.length === 0) {
    return {
      walletSummary,
      props,
      hasProperties: false,
      books: [],
      invs: [],
      revs: [],
      dynMetrics: null,
    };
  }

  const books = (bookRes.ok ? (await bookRes.json())?.data || [] : []) as OwnerBookingDto[];
  const invs = (invRes.ok ? (await invRes.json())?.data || [] : []) as InsightInvoiceInput[];
  const revs = (revRes.ok ? (await revRes.json())?.data || [] : []) as OwnerReviewDto[];

  let totalRoomsCalc = 0;
  for (const p of props) {
    if (Array.isArray(p.roomTypes)) {
      for (const rt of p.roomTypes) {
        totalRoomsCalc += rt.total || 0;
      }
    }
  }

  const pendingCalc = books.filter((b) => b.status === "PENDING").length;
  const filledCalc = books.filter((b) => b.status === "ACTIVE").length;
  const paidInvs = invs.filter((i) => i.status === "PAID");
  const revenueCalc = paidInvs.reduce(
    (acc, i) => acc + Number(i.amount || i.amountSnapshot || 0),
    0
  );
  const unpaidInvs = invs.filter((i) => i.status !== "PAID");
  const arrearsSumCalc = unpaidInvs.reduce(
    (acc, i) => acc + Number(i.amount || i.amountSnapshot || 0),
    0
  );

  return {
    walletSummary,
    props,
    hasProperties: true,
    books,
    invs,
    revs,
    dynMetrics: {
      revenue: revenueCalc,
      filled: filledCalc,
      totalRooms: totalRoomsCalc,
      arrears: unpaidInvs.length,
      arrearsSum: arrearsSumCalc,
      pendingCount: pendingCalc,
    },
  };
}

export default function OwnerDashboardPage() {
  const t = useTranslations("owner");
  const router = useRouter();
  const locale = useLocale();
  const isEn = locale === "en";
  const { user, ready } = useSession();

  const [hasProperties, setHasProperties] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dbProps, setDbProps] = useState<OwnerPropertyDto[]>([]);
  const [dbBookings, setDbBookings] = useState<OwnerBookingDto[] | null>(null);
  const [dbInvoices, setDbInvoices] = useState<InsightInvoiceInput[]>([]);
  const [dbReviews, setDbReviews] = useState<OwnerReviewDto[]>([]);
  const [walletSummary, setWalletSummary] = useState<{ balance: number; heldBalance: number }>({
    balance: 0,
    heldBalance: 0,
  });
  const [dynMetrics, setDynMetrics] = useState<{
    revenue: number;
    filled: number;
    totalRooms: number;
    arrears: number;
    arrearsSum: number;
    pendingCount: number;
  } | null>(null);

  const [range, setRange] = useState<RevenueRange>("monthly");

  const applyOverviewPayload = (data: OverviewPayload) => {
    setLoadError(false);
    setWalletSummary(data.walletSummary);
    setDbProps(data.props);
    setHasProperties(data.hasProperties);
    setDbBookings(data.books);
    setDbInvoices(data.invs);
    setDbReviews(data.revs);
    setDynMetrics(data.dynMetrics);
  };

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    requestOwnerOverview(Boolean(user), controller.signal)
      .then((data) => {
        setLoadError(false);
        setWalletSummary(data.walletSummary);
        setDbProps(data.props);
        setHasProperties(data.hasProperties);
        setDbBookings(data.books);
        setDbInvoices(data.invs);
        setDbReviews(data.revs);
        setDynMetrics(data.dynMetrics);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(true);
        setHasProperties(true);
        setDbBookings((prev) => prev ?? []);
      });
    return () => controller.abort();
  }, [ready, user]);

  const handleRetry = () => {
    setIsRefreshing(true);
    requestOwnerOverview(Boolean(user))
      .then(applyOverviewPayload)
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  const monthNames = t.raw("months") as string[];

  // Pending bookings
  const dbPending = (dbBookings || [])
    .filter((b) => b.status === "PENDING")
    .map((b) => ({
      id: b.id,
      code: b.code || b.id,
      applicantName: b.applicant?.fullName || b.applicantName || (isEn ? "Applicant" : "Pemohon"),
      propertyName: b.property?.name || b.propertyName || "Kost",
      roomType:
        typeof b.roomType === "object" && b.roomType !== null
          ? b.roomType.name || (isEn ? "Room" : "Kamar")
          : b.roomType || (isEn ? "Room" : "Kamar"),
      roomNumber: b.roomUnit?.number || b.roomNumber || "-",
      createdAt: b.createdAt,
      status: "pending" as const,
    }));
  const pending = dbPending;

  const today = new Date().toLocaleDateString(locale === "id" ? "id-ID" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // Property performance rows
  const ownerProps = dbProps;
  const perfRows = ownerProps.map((p) => {
    let roomsCount = 0;
    let availCount = 0;
    if (Array.isArray(p.roomTypes)) {
      for (const rt of p.roomTypes) {
        roomsCount += rt.total || 0;
        availCount += rt.available || 0;
      }
    }
    const occ = Math.max(0, roomsCount - availCount);
    const pct = roomsCount > 0 ? Math.round((occ / roomsCount) * 100) : 0;
    const activeForProp = (dbBookings || []).filter(
      (b) => (b.property?.slug === p.slug || b.propertyId === p.id) && b.status === "ACTIVE"
    );
    const monthly = activeForProp.reduce(
      (sum, b) => sum + Number(b.monthlyPriceSnapshot || b.monthlyPrice || 0),
      0
    );
    return { property: p, rooms: roomsCount, occ, pct, monthly };
  });

  const best = [...perfRows]
    .filter((r) => r.property.rating > 0)
    .sort((a, b) => b.monthly * b.pct - a.monthly * a.pct)[0];

  const rated = perfRows.filter((r) => r.property.rating > 0);
  const reviewTotal =
    dbReviews.length > 0
      ? dbReviews.length
      : rated.reduce((s, r) => s + r.property.reviewCount, 0);
  const reviewAvg =
    dbReviews.length > 0
      ? dbReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / dbReviews.length
      : reviewTotal > 0
      ? rated.reduce((s, r) => s + r.property.rating * r.property.reviewCount, 0) / reviewTotal
      : 0;

  const dist = computeOwnerStarDistribution(dbReviews.map((rv) => ({ rating: rv.rating ?? 0 })));

  const fmtDate = (iso?: string | null) => {
    if (!iso) return "-";
    const parsed = new Date(iso.includes("T") ? iso : `${iso}T00:00:00Z`);
    if (isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleDateString(locale === "id" ? "id-ID" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  const exportCsv = () => {
    const header = isEn
      ? ["ID", "Applicant", "Property", "Room", "Status", "Monthly Price", "Submitted"]
      : ["ID", "Calon penyewa", "Properti", "Kamar", "Status", "Harga/bulan", "Diajukan"];
    const dbRows = (dbBookings || []).map((b) => {
      const rtName =
        typeof b.roomType === "object" && b.roomType !== null ? b.roomType.name : b.roomType;
      return [
        b.code || b.id,
        b.applicant?.fullName || b.applicantName || "-",
        b.property?.name || b.propertyName || "-",
        `${rtName || "-"} (${b.roomUnit?.number || b.roomNumber || "-"})`,
        b.status,
        String(b.monthlyPriceSnapshot ?? b.monthlyPrice ?? 0),
        b.createdAt,
      ];
    });
    const rows = dbRows;
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "booking-owner.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartLabels =
    range === "weekly"
      ? (t.raw("days") as string[])
      : range === "yearly"
        ? (t.raw("years") as string[])
        : monthNames;

  const chartData = computeOwnerChartData(
    dbInvoices.map((i) => ({
      amount: Number(i.amount || i.amountSnapshot || 0),
      status: i.status || undefined,
      dueDate: i.dueDate || undefined,
    })),
    range,
    chartLabels
  );

  const revenueTotal = chartData.reduce((a, v) => a + v.value, 0);
  const chartConfig = {
    value: { label: t("chartSeries"), color: "var(--nk-accent)" },
  } satisfies ChartConfig;

  const displayRevenue = dynMetrics ? dynMetrics.revenue : 0;
  const displayFilled = dynMetrics ? dynMetrics.filled : 0;
  const displayTotalRooms = dynMetrics ? dynMetrics.totalRooms : 0;
  const displayArrears = dynMetrics ? dynMetrics.arrears : 0;
  const displayArrearsSum = dynMetrics ? dynMetrics.arrearsSum : 0;
  const displayPending = dynMetrics ? dynMetrics.pendingCount : pending.length;
  const displayOccupancy = displayTotalRooms > 0 ? Math.round((displayFilled / displayTotalRooms) * 100) : 0;
  const isInitialLoading = hasProperties === null || dbBookings === null;

  if (hasProperties === false) {
    const displayName = user?.name ? user.name.split(" ")[0] : (isEn ? "Owner" : "Pemilik Kos");
    return (
      <DashboardShell role="owner">
        <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-xl border border-dashed border-nk-border bg-nk-surface/60 px-6 py-16 text-center">
          <div className="mb-5 flex size-16 items-center justify-center rounded-xl border border-[#F3DFD7] bg-[#FDF8F6] text-nk-accent">
            <Building2 className="size-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
            {isEn ? `Hi, ${displayName}!` : `Hai, ${displayName}!`}
          </h1>
          <p className="mt-2 max-w-sm text-sm text-nk-text-muted">
            {isEn
              ? "You don't have any listed properties yet. Add your first one to get started."
              : "Belum ada kos yang terdaftar. Tambahkan kos pertama untuk mulai."}
          </p>
          <div className="mt-7">
            <Button href="/owner/properties/new" variant="primary">
              <Plus className="size-4" aria-hidden="true" />
              <span>{t("addProperty")}</span>
            </Button>
          </div>
        </div>
      </DashboardShell>
    );
  }

  const ownerName = user?.name ? user.name.split(" ")[0] : (isEn ? "Owner" : "Pemilik Kos");

  return (
    <DashboardShell role="owner">
      <div className="space-y-6">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
              {t("welcome", { name: ownerName })}
            </h1>
            <p className="mt-1 text-sm text-nk-text-muted">{today}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button href="/owner/properties/new" variant="primary" size="sm" className="h-9 px-4">
              <Plus className="size-4" aria-hidden="true" />
              <span>{t("addProperty")}</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={exportCsv} className="h-9 px-3.5">
              <Download className="size-4 text-nk-text-muted" aria-hidden="true" />
              <span>{t("exportCsv")}</span>
            </Button>
          </div>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {isEn ? "Unable to load dashboard summary. Please try again." : "Gagal memuat ringkasan dashboard. Silakan coba lagi."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRetry} disabled={isRefreshing}>
              <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isInitialLoading ? (
          <OverviewSkeleton />
        ) : (
          <>
            {/* Asymmetric 12-Col Overview Strip */}
            <section
              aria-label={isEn ? "Financial and occupancy overview" : "Ringkasan keuangan dan hunian"}
              className="grid grid-cols-1 gap-4 xl:grid-cols-12"
            >
              {/* Primary Revenue & Escrow Ledger */}
              <div className="flex flex-col justify-between rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04)] xl:col-span-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-nk-text-muted">{t("statRevenue")}</p>
                    <p className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-nk-text tabular-nums">
                      {formatIDR(displayRevenue)}
                    </p>
                  </div>
                  <Link
                    href="/owner/wallet"
                    className="shrink-0 rounded-lg border border-nk-border bg-nk-section px-2.5 py-1 text-xs font-medium text-nk-text transition-colors hover:border-nk-accent hover:text-nk-accent"
                  >
                    {isEn ? "Wallet" : "Dompet"}
                  </Link>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EFE9] pt-3.5 text-xs text-nk-text-muted">
                  <span>{isEn ? "0% owner commission" : "0% komisi owner"}</span>
                  <span className="font-medium text-[#8A6A1F] tabular-nums">
                    Escrow {formatIDR(walletSummary.heldBalance)}
                  </span>
                </div>
              </div>

              {/* Operational Telemetry Panel */}
              <div className="grid grid-cols-1 divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:grid-cols-3 sm:divide-x sm:divide-y-0 xl:col-span-7">
                <div className="flex flex-col justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-nk-text-muted">{t("statOccupancy")}</p>
                    <p className="mt-2 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                      {displayOccupancy}%
                    </p>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    <Progress value={displayOccupancy} className="h-1.5 bg-nk-section [&>div]:bg-[#2F6B3C]" />
                    <p className="text-xs text-nk-text-muted tabular-nums">
                      {t("statOccupancyNote", { filled: displayFilled, total: displayTotalRooms })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-nk-text-muted">{t("statNewBookings")}</p>
                    <p className="mt-2 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                      {displayPending}
                    </p>
                  </div>
                  <p className="mt-3 text-xs font-medium text-[#8A6A1F]">
                    {displayPending > 0 ? t("statNeedsResponse") : (isEn ? "All caught up" : "Tidak ada antrean")}
                  </p>
                </div>

                <div className="flex flex-col justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-nk-text-muted">{t("statArrears")}</p>
                    <p className="mt-2 text-2xl font-semibold tracking-tight text-[#9C3B32] tabular-nums">
                      {formatIDR(displayArrearsSum)}
                    </p>
                  </div>
                  <p className="mt-3 text-xs text-nk-text-muted tabular-nums">
                    {t("statArrearsNote", { count: displayArrears })}
                  </p>
                </div>
              </div>
            </section>

            {/* Main 2-Column Grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Left Column (2 cols): Spotlight + Pending Bookings + Revenue Chart + Property Table */}
              <div className="flex flex-col gap-6 lg:col-span-2">
                {/* Spotlight / Top Performer Property */}
                {best && (
                  <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-nk-border">
                          <Image
                            src={getKosImage(best.property.slug || best.property.imageSeed, "main")}
                            alt={best.property.name}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#EAD9A8] bg-[#FBF3DC] px-2 py-0.5 text-[11px] font-semibold text-[#8A6A1F] tabular-nums">
                              <StarIcon className="size-3 text-amber-500 fill-amber-500" />
                              <span>{best.property.rating.toFixed(1)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-nk-accent">
                              <Award className="size-3.5" aria-hidden="true" />
                              {t("topPerformer")}
                            </span>
                          </div>
                          <Link
                            href={`/owner/properties/${best.property.slug}`}
                            className="mt-1 block truncate text-base font-semibold text-nk-text hover:underline"
                          >
                            {best.property.name}
                          </Link>
                          <p className="text-xs text-nk-text-muted tabular-nums">
                            {best.property.city} · {t("statOccupancyNote", { filled: best.occ, total: best.rooms })}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#F1EFE9] pt-3 sm:border-0 sm:pt-0 sm:text-right shrink-0">
                        <div>
                          <p className="text-xs text-nk-text-muted">{isEn ? "Active Rent" : "Sewa Berjalan"}</p>
                          <p className="text-lg font-semibold text-nk-text tabular-nums">
                            {formatIDR(best.monthly)}
                            <span className="text-xs font-normal text-nk-text-muted">{t("perMonth")}</span>
                          </p>
                        </div>
                        <Button
                          href={`/owner/properties/${best.property.slug}`}
                          variant="primary"
                          size="sm"
                          className="ml-4"
                        >
                          {t("manageProperty")}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Pending Bookings */}
                <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
                  <div className="flex items-center justify-between border-b border-nk-border p-5">
                    <div>
                      <h2 className="text-base font-semibold text-nk-text">{t("bookingPending")}</h2>
                      <p className="text-xs text-nk-text-muted">
                        {isEn ? "Tenant applications requiring your action" : "Pengajuan sewa yang menunggu konfirmasi"}
                      </p>
                    </div>
                    <Link
                      href="/owner/bookings"
                      className="text-xs font-medium text-nk-accent underline underline-offset-4 hover:text-nk-accent-dark"
                    >
                      {t("seeAll")}
                    </Link>
                  </div>

                  <div className="divide-y divide-[#F1EFE9]">
                    {pending.slice(0, 4).map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-col gap-3 p-4 transition-colors hover:bg-nk-warm/30 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#F3DFD7] bg-[#FDF8F6] text-xs font-semibold text-nk-accent">
                            {b.applicantName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-nk-text">{b.applicantName}</p>
                            <p className="truncate text-xs text-nk-text-muted">
                              {b.propertyName} · {b.roomType} ({b.roomNumber})
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                          <span className="text-xs tabular-nums text-nk-text-muted">
                            {new Date(b.createdAt).toLocaleString(locale === "id" ? "id-ID" : "en-GB", {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="success"
                              size="sm"
                              onClick={() => router.push("/owner/bookings")}
                            >
                              {t("approve")}
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => router.push("/owner/bookings")}
                            >
                              {t("reject")}
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}

                    {pending.length === 0 && (
                      <p className="p-8 text-center text-sm text-nk-text-muted">{t("noPending")}</p>
                    )}
                  </div>
                </div>

                {/* Revenue Chart with Range Pills */}
                <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
                  <div className="flex flex-col gap-3 border-b border-nk-border pb-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-nk-text">{t("chartTitle")}</h2>
                      <div className="mt-1 flex flex-wrap items-baseline gap-2">
                        <span className="text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                          {formatIDR(revenueTotal * 1_000_000)}
                        </span>
                        <StatusBadge color="green" className="tabular-nums">
                          {t(`chartTrend${range.charAt(0).toUpperCase()}${range.slice(1)}`)}
                        </StatusBadge>
                        <span className="text-xs text-nk-text-muted">
                          {t(`chartCompare${range.charAt(0).toUpperCase()}${range.slice(1)}`)}
                        </span>
                      </div>
                    </div>

                    {/* Segmented Control Range */}
                    <div className="flex w-fit rounded-lg border border-nk-border bg-nk-section p-1 text-xs">
                      {(["weekly", "monthly", "yearly"] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRange(r)}
                          className={cn(
                            "rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer",
                            range === r
                              ? "bg-nk-surface text-nk-text shadow-xs"
                              : "text-nk-text-muted hover:text-nk-text"
                          )}
                        >
                          {t(`range${r.charAt(0).toUpperCase()}${r.slice(1)}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <ChartContainer config={chartConfig} className="mt-6 h-48 w-full">
                    <BarChart accessibilityLayer data={chartData} margin={{ top: 8, left: 0, right: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.3} />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={8}
                        fontSize={11}
                        interval="preserveStartEnd"
                      />
                      <ChartTooltip
                        cursor={{ fill: "rgba(28,25,23,0.04)" }}
                        content={
                          <ChartTooltipContent
                            hideLabel
                            formatter={(value) => (
                              <span className="font-semibold text-xs tabular-nums text-nk-text">
                                {formatIDR(Number(value) * 1_000_000)}
                              </span>
                            )}
                          />
                        }
                      />
                      <Bar dataKey="value" fill="#C2633B" radius={[6, 6, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ChartContainer>
                </div>

                {/* Properties Performance Table */}
                <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div className="flex items-center justify-between border-b border-nk-border p-5">
              <div>
                <h2 className="text-base font-semibold text-nk-text">{t("perfTitle")}</h2>
                <p className="text-xs text-nk-text-muted">
                  {isEn ? "Occupancy and rent status across all properties" : "Okupansi dan status sewa properti aktif Anda"}
                </p>
              </div>
              <Link
                href="/owner/properties"
                className="text-xs font-medium text-nk-accent underline underline-offset-4 hover:text-nk-accent-dark"
              >
                {t("seeAll")}
              </Link>
            </div>

            <div className="overflow-x-auto">
              <Table className="w-full text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border text-left text-xs text-nk-text-muted">
                    <TableHead className="px-5 py-3 font-semibold">{t("perfColProperty")}</TableHead>
                    <TableHead className="px-4 py-3 font-semibold">{t("perfColTenants")}</TableHead>
                    <TableHead className="px-4 py-3 font-semibold">{t("perfColOccupancy")}</TableHead>
                    <TableHead className="px-4 py-3 font-semibold">{t("perfColRevenue")}</TableHead>
                    <TableHead className="px-4 py-3 font-semibold">{t("perfColRating")}</TableHead>
                    <TableHead className="w-10 px-2 py-3 text-right">
                      <span className="sr-only">{t("perfColAction")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {perfRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-xs text-nk-text-muted">
                        {isEn ? "No properties registered yet." : "Belum ada properti terdaftar."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    perfRows.map((r) => {
                      const tenantCount = (dbBookings || []).filter(
                        (b) =>
                          (b.property?.slug === r.property.slug || b.propertyId === r.property.id) &&
                          b.status === "ACTIVE"
                      ).length;
                      return (
                      <TableRow
                        key={r.property.slug}
                        className="border-b border-[#F1EFE9] transition-colors hover:bg-nk-warm/30 last:border-b-0"
                      >
                        <TableCell className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="relative size-9 shrink-0 overflow-hidden rounded-lg border border-nk-border">
                              <Image
                                src={getKosImage(r.property.slug || r.property.imageSeed, "main")}
                                alt={r.property.name}
                                fill
                                sizes="36px"
                                className="object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <Link
                                href={`/owner/properties/${r.property.slug}`}
                                className="block truncate font-semibold text-nk-text hover:underline text-xs"
                              >
                                {r.property.name}
                              </Link>
                              <p className="truncate text-[11px] text-nk-text-muted">
                                {r.property.city}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 tabular-nums text-xs text-nk-text">
                          {tenantCount}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          {r.rooms > 0 ? (
                            <div className="flex min-w-28 items-center gap-2">
                              <Progress value={r.pct} className="h-1.5 w-20 bg-nk-section [&>div]:bg-[#2F6B3C]" />
                              <span className="text-xs font-semibold tabular-nums text-nk-text">
                                {r.pct}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-nk-text-muted">{t("perfNoRooms")}</span>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 whitespace-nowrap text-xs font-semibold tabular-nums text-nk-text">
                          {r.monthly > 0 ? `${formatIDR(r.monthly)}${t("perMonth")}` : "-"}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          {r.property.rating > 0 ? (
                            <span className="flex items-center gap-1 whitespace-nowrap text-xs tabular-nums text-nk-text font-medium">
                              <StarIcon className="size-3.5 text-amber-500 fill-amber-500" />
                              <span>{r.property.rating.toFixed(1)}</span>
                              <span className="text-[11px] text-nk-text-muted">
                                ({r.property.reviewCount})
                              </span>
                            </span>
                          ) : (
                            <StatusBadge color="gray">{t("perfNoRating")}</StatusBadge>
                          )}
                        </TableCell>
                        <TableCell className="px-2 py-3.5 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              aria-label={t("perfColAction")}
                              className="flex size-7 items-center justify-center rounded-lg text-nk-text-muted transition-colors hover:bg-nk-warm hover:text-nk-text focus-visible:outline-2 focus-visible:outline-nk-accent"
                            >
                              <Ellipsis className="size-4" aria-hidden="true" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => router.push(`/owner/properties/${r.property.slug}`)}
                              >
                                {t("perfViewDetail")}
                              </DropdownMenuItem>
                              {r.property.verified && (
                                <DropdownMenuItem
                                  onClick={() => router.push(`/kost/${r.property.slug}`)}
                                >
                                  {t("perfViewPublic")}
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onClick={() => router.push("/owner/bookings")}>
                                {t("perfManageBookings")}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        {/* Right Column (1 col): Reviews + Recent Activity */}
        <div className="flex flex-col gap-6">
          {/* Tenant Reviews */}
          <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div className="flex items-start justify-between gap-2 border-b border-nk-border p-5">
              <div>
                <h2 className="text-base font-semibold text-nk-text">{t("reviewsTitle")}</h2>
                <p className="text-xs text-nk-text-muted">
                  {t("reviewsCount", { count: reviewTotal, properties: rated.length })}
                </p>
              </div>
              <Link
                href="/owner/reviews"
                className="shrink-0 text-xs font-medium text-nk-accent hover:underline"
              >
                {t("seeAll")}
              </Link>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-5 border-b border-[#F1EFE9] pb-5">
                <div className="text-center">
                  <p className="text-3xl font-bold text-nk-text tabular-nums">
                    {reviewAvg.toFixed(1)}
                  </p>
                  <div className="mt-1 flex items-center justify-center gap-0.5 text-amber-500">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <StarIcon
                        key={i}
                        className={cn(
                          "size-3.5 fill-amber-500",
                          i <= Math.round(reviewAvg)
                            ? "text-amber-500"
                            : "text-nk-border fill-nk-border"
                        )}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] tabular-nums text-nk-text-muted">
                    {reviewTotal} {isEn ? "reviews" : "ulasan"}
                  </p>
                </div>
                <div className="flex-1 space-y-1.5">
                  {dist.map((d) => (
                    <div key={d.star} className="flex items-center gap-2 text-xs">
                      <span className="w-3 text-right font-medium tabular-nums text-nk-text-muted">
                        {d.star}
                      </span>
                      <Progress
                        value={d.pct}
                        className="h-1.5 flex-1 bg-nk-section [&>div]:bg-amber-400"
                      />
                      <span className="w-6 text-right text-[11px] text-nk-text-muted tabular-nums">
                        {d.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Review Cards */}
              <div className="mt-4 space-y-3">
                {dbReviews.length === 0 ? (
                  <div className="py-6 text-center text-xs text-nk-text-muted">
                    {isEn ? "No reviews yet." : "Belum ada ulasan."}
                  </div>
                ) : (
                  dbReviews.slice(0, 2).map((rv) => (
                    <div
                      key={rv.id}
                      className="rounded-lg border border-nk-border bg-nk-section/30 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-nk-text">
                          {rv.author?.fullName || (isEn ? "Tenant" : "Penyewa")}
                        </p>
                        <div className="flex items-center text-amber-500">
                          {Array.from({ length: Number(rv.rating || 0) }).map((_, i) => (
                            <StarIcon key={i} className="size-3 fill-amber-500 text-amber-500" />
                          ))}
                        </div>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs text-nk-text-muted leading-relaxed">
                        {rv.body}
                      </p>
                      <p className="mt-1 text-[10px] tabular-nums text-nk-text-muted">{fmtDate(rv.createdAt)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Recent Activity Timeline */}
          <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div className="border-b border-nk-border p-5">
              <h2 className="text-base font-semibold text-nk-text">{t("activity")}</h2>
              <p className="text-xs text-nk-text-muted">
                {isEn ? "Latest platform and tenant actions" : "Pemberitahuan dan transaksi terbaru"}
              </p>
            </div>

            <div className="space-y-4 p-5">
              {(dbBookings || []).length === 0 ? (
                <div className="py-6 text-center text-xs text-nk-text-muted">
                  {isEn ? "No recent activity." : "Belum ada aktivitas terbaru."}
                </div>
              ) : (
                (dbBookings || []).slice(0, 5).map((b) => {
                  const isApproved = b.status === "ACTIVE" || b.status === "APPROVED_AWAITING_PAYMENT";
                  const isRejected = b.status === "REJECTED";
                  const IconComponent = isApproved ? CheckCircle2 : isRejected ? Clock : CalendarClock;
                  const colorClass = isApproved
                    ? ACTIVITY_COLORS.approved
                    : isRejected
                    ? ACTIVITY_COLORS.expired
                    : ACTIVITY_COLORS.booking;
                  const text = isEn
                    ? `Booking #${b.code || b.id} ${isApproved ? "approved" : isRejected ? "rejected" : "submitted"}`
                    : `Booking #${b.code || b.id} ${isApproved ? "disetujui" : isRejected ? "ditolak" : "diajukan"}`;
                  const at = fmtDate(b.createdAt);
                  return (
                    <div key={b.id} className="flex items-start gap-3">
                      <div
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-xs",
                          colorClass
                        )}
                      >
                        <IconComponent className="size-3.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-nk-text leading-snug">{text}</p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-nk-text-muted">{at}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

            {/* Operations & Room Insights Component */}
            <OwnerDashboardInsights
              pendingBookingsCount={dynMetrics?.pendingCount || pending.length}
              properties={dbProps}
              invoices={dbInvoices}
            />
          </>
        )}
      </div>
    </DashboardShell>
  );
}
