"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  RefreshCw,
} from "lucide-react";
import AdminPageShell from "@/components/admin/AdminPageShell";
import {
  AdminDirectorySkeleton,
  AdminEmptyState,
  AdminFilterTabs,
  AdminGuardBanners,
  AdminKpiStrip,
  AdminSearchInput,
  AdminSurface,
} from "@/components/admin/AdminPrimitives";
import { StatusBadge, type StatusColor } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatReviewDate } from "@/lib/adminReviewStore";
import { cn, formatIDR } from "@/lib/utils";

type ApiBookingStatus =
  | "pending"
  | "approved-awaiting-payment"
  | "active"
  | "rejected"
  | "expired"
  | "cancelled"
  | "completed";

type FilterTab = "all" | "pending" | "awaiting" | "active" | "closed";

interface BookingRow {
  id: string;
  code: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  propertyName: string;
  roomType: string;
  roomNumber: string;
  city: string;
  startDate: string;
  durationMonths: number;
  monthlyPrice: number;
  depositAmount: number | null;
  note: string | null;
  status: ApiBookingStatus;
  createdAt: string;
}

const STATUS_COLOR: Record<ApiBookingStatus, StatusColor> = {
  pending: "yellow",
  "approved-awaiting-payment": "blue",
  active: "green",
  completed: "green",
  rejected: "red",
  expired: "gray",
  cancelled: "gray",
};

function toCamelStatus(s: string): string {
  return s.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
}

interface ApiBookingDto {
  id: string;
  code?: string | null;
  status?: string | null;
  startDate?: string | null;
  durationMonths?: number | null;
  monthlyPriceSnapshot?: number | string | null;
  monthlyPrice?: number | string | null;
  amountSnapshot?: number | string | null;
  depositSnapshot?: number | string | null;
  note?: string | null;
  createdAt?: string | null;
  applicantName?: string | null;
  propertyName?: string | null;
  roomType?: { name?: string | null } | string | null;
  roomNumber?: string | null;
  city?: string | null;
  applicant?: {
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
  } | null;
  property?: { name?: string | null; city?: string | null } | null;
  roomUnit?: { number?: string | null } | null;
}

async function fetchBookingsSnapshot(): Promise<
  { kind: "ok"; items: BookingRow[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/bookings?limit=100", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as { data?: ApiBookingDto[] };
    const raw = Array.isArray(json.data) ? json.data : [];
    const mapped: BookingRow[] = raw.map((b) => {
      const normalized = (
        typeof b.status === "string"
          ? b.status.toLowerCase().replace(/_/g, "-")
          : "pending"
      ) as ApiBookingStatus;
      const resolvedRoomType =
        typeof b.roomType === "string"
          ? b.roomType
          : b.roomType?.name || "—";
      return {
        id: b.id,
        code: b.code || String(b.id).slice(0, 8).toUpperCase(),
        applicantName: b.applicant?.fullName || b.applicantName || "Tenant",
        applicantEmail: b.applicant?.email || "",
        applicantPhone: b.applicant?.phone || "—",
        propertyName: b.property?.name || b.propertyName || "—",
        roomType: resolvedRoomType,
        roomNumber: b.roomUnit?.number || b.roomNumber || "—",
        city: b.property?.city || b.city || "—",
        startDate:
          typeof b.startDate === "string" ? b.startDate.slice(0, 10) : "",
        durationMonths: Number(b.durationMonths || 1),
        monthlyPrice: Number(
          b.monthlyPriceSnapshot ?? b.monthlyPrice ?? b.amountSnapshot ?? 0,
        ),
        depositAmount:
          b.depositSnapshot != null ? Number(b.depositSnapshot) : null,
        note: typeof b.note === "string" && b.note.trim() ? b.note : null,
        status: STATUS_COLOR[normalized] ? normalized : "pending",
        createdAt: typeof b.createdAt === "string" ? b.createdAt : "",
      };
    });

    mapped.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { kind: "ok", items: mapped };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminBookingsPage() {
  const t = useTranslations("admin.bookings");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();

  const [bookingsList, setBookingsList] = useState<BookingRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<FilterTab>("all");
  const [detail, setDetail] = useState<BookingRow | null>(null);

  const applyOutcome = useCallback(
    (
      outcome: { kind: "ok"; items: BookingRow[] } | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setBookingsList(outcome.items);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setBookingsList([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadBookings = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchBookingsSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchBookingsSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const counts = useMemo(() => {
    const pending = bookingsList.filter((b) => b.status === "pending").length;
    const awaiting = bookingsList.filter(
      (b) => b.status === "approved-awaiting-payment",
    ).length;
    const active = bookingsList.filter((b) => b.status === "active").length;
    const closed = bookingsList.filter(
      (b) =>
        b.status === "completed" ||
        b.status === "rejected" ||
        b.status === "expired" ||
        b.status === "cancelled",
    ).length;
    return { total: bookingsList.length, pending, awaiting, active, closed };
  }, [bookingsList]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookingsList
      .filter((b) => {
        if (tab === "pending") return b.status === "pending";
        if (tab === "awaiting") return b.status === "approved-awaiting-payment";
        if (tab === "active") return b.status === "active";
        if (tab === "closed") {
          return (
            b.status === "completed" ||
            b.status === "rejected" ||
            b.status === "expired" ||
            b.status === "cancelled"
          );
        }
        return true;
      })
      .filter((b) => {
        if (!q) return true;
        return [
          b.code,
          b.id,
          b.propertyName,
          b.applicantName,
          b.applicantPhone,
          b.city,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [bookingsList, tab, search]);

  if (isLoading) {
    return (
      <AdminDirectorySkeleton
        title={t("title")}
        kpis={4}
        rows={6}
        actionButtons={1}
      />
    );
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge color="gray" className="tabular-nums">
          {t("badgeCount", { count: counts.total })}
        </StatusBadge>
      }
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={reloadBookings}
          disabled={isLoading}
        >
          <RefreshCw
            className={cn("size-3.5", isLoading && "animate-spin")}
            aria-hidden="true"
          />
          {ts("refreshBtn")}
        </Button>
      }
    >
      <AdminGuardBanners authError={authError} onRetry={reloadBookings} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statTotal"),
            value: counts.total,
            note: t("statTotalNote"),
            icon: CalendarCheck,
            tone: "terracotta",
          },
          {
            label: t("statPending"),
            value: counts.pending,
            note: t("statPendingNote"),
            icon: Clock,
            tone: counts.pending > 0 ? "amber" : "neutral",
          },
          {
            label: t("statAwaitingPayment"),
            value: counts.awaiting,
            note: t("statAwaitingPaymentNote"),
            icon: CreditCard,
            tone: counts.awaiting > 0 ? "blue" : "neutral",
          },
          {
            label: t("statActive"),
            value: counts.active,
            note: t("statActiveNote"),
            icon: CheckCircle2,
            tone: "green",
          },
        ]}
      />

      <AdminSurface
        title={t("listTitle")}
        subtitle={t("listSubtitle")}
        icon={CalendarCheck}
        toolbar={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <AdminSearchInput
              value={search}
              onChange={setSearch}
              placeholder={t("searchPlaceholder")}
            />
            <AdminFilterTabs
              ariaLabel={t("filterLabel")}
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "all", label: t("filterAll"), count: counts.total },
                { id: "pending", label: t("filterPending"), count: counts.pending },
                {
                  id: "awaiting",
                  label: t("filterAwaiting"),
                  count: counts.awaiting,
                },
                { id: "active", label: t("filterActive"), count: counts.active },
                { id: "closed", label: t("filterClosed"), count: counts.closed },
              ]}
            />
          </div>
        }
      >
        {rows.length === 0 ? (
          <AdminEmptyState
            icon={CalendarCheck}
            title={t("empty")}
            subtitle={ts("emptySubtitle")}
            onReset={
              search || tab !== "all"
                ? () => {
                    setSearch("");
                    setTab("all");
                  }
                : undefined
            }
          />
        ) : (
          <>
            {/* Mobile cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {rows.map((b) => (
                <article key={b.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-nk-text">
                        {b.code}
                      </p>
                      <p className="truncate text-sm font-semibold text-nk-text">
                        {b.applicantName}
                      </p>
                      <p className="truncate text-xs text-nk-text-muted">
                        {b.propertyName} · {b.roomType} ({b.roomNumber})
                      </p>
                    </div>
                    <StatusBadge color={STATUS_COLOR[b.status] ?? "gray"}>
                      {t(`st${toCamelStatus(b.status)}`)}
                    </StatusBadge>
                  </div>

                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-nk-text-muted tabular-nums">
                      {b.startDate
                        ? formatReviewDate(b.startDate, locale)
                        : "—"}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-nk-text tabular-nums">
                        {formatIDR(b.monthlyPrice)}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDetail(b)}
                      >
                        {t("inspect")}
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop table (lg+) */}
            <div className="hidden min-w-0 lg:block">
              <Table className="w-full table-fixed text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border bg-[#F5F3EE]/80 text-xs font-medium text-[#57534E] hover:bg-[#F5F3EE]/80">
                    <TableHead className="w-[16%] px-5 py-3 font-medium">
                      {t("colId")}
                    </TableHead>
                    <TableHead className="w-[18%] px-3 py-3 font-medium">
                      {t("colApplicant")}
                    </TableHead>
                    <TableHead className="w-[23%] px-3 py-3 font-medium">
                      {t("colProperty")}
                    </TableHead>
                    <TableHead className="w-[11%] px-3 py-3 font-medium">
                      {t("colStart")}
                    </TableHead>
                    <TableHead className="w-[12%] px-3 py-3 font-medium">
                      {t("colPrice")}
                    </TableHead>
                    <TableHead className="w-[14%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[6%] px-5 py-3 text-right font-medium">
                      <span className="sr-only">{t("inspect")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((b) => (
                    <TableRow
                      key={b.id}
                      className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                    >
                      <TableCell className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => setDetail(b)}
                          className="font-mono text-xs font-medium whitespace-nowrap text-nk-text hover:underline focus-visible:outline-2 focus-visible:outline-nk-accent"
                        >
                          {b.code}
                        </button>
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <p className="truncate font-medium text-nk-text">
                          {b.applicantName}
                        </p>
                        <p className="truncate text-xs text-nk-text-muted tabular-nums">
                          {b.applicantPhone}
                        </p>
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <p className="truncate font-medium text-nk-text">
                          {b.propertyName}
                        </p>
                        <p className="truncate text-xs text-nk-text-muted">
                          {b.roomType} · {b.roomNumber} · {b.city}
                        </p>
                      </TableCell>
                      <TableCell className="px-3 py-3.5 text-xs whitespace-nowrap text-nk-text-muted tabular-nums">
                        {b.startDate
                          ? formatReviewDate(b.startDate, locale)
                          : "—"}
                      </TableCell>
                      <TableCell className="px-3 py-3.5 font-medium whitespace-nowrap text-nk-text tabular-nums">
                        {formatIDR(b.monthlyPrice)}
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <StatusBadge
                          color={STATUS_COLOR[b.status] ?? "gray"}
                          className="whitespace-nowrap"
                        >
                          {t(`st${toCamelStatus(b.status)}`)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="px-5 py-3.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => setDetail(b)}
                          aria-label={`${t("inspect")} ${b.code}`}
                        >
                          <Eye
                            className="size-4 text-nk-text-muted"
                            aria-hidden="true"
                          />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </AdminSurface>

      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="border-nk-border bg-nk-surface sm:max-w-md">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>{t("detailTitle")}</DialogTitle>
                <DialogDescription className="font-mono text-xs">
                  {detail.code}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-nk-border bg-nk-bg/60 p-3.5">
                  <div className="min-w-0">
                    <p className="text-nk-text-muted">{t("colApplicant")}</p>
                    <p className="mt-0.5 truncate font-medium text-nk-text">
                      {detail.applicantName}
                    </p>
                    <p className="truncate text-nk-text-muted">
                      {detail.applicantEmail || detail.applicantPhone}
                    </p>
                  </div>
                  <div>
                    <p className="text-nk-text-muted">{t("colStatus")}</p>
                    <div className="mt-1">
                      <StatusBadge color={STATUS_COLOR[detail.status] ?? "gray"}>
                        {t(`st${toCamelStatus(detail.status)}`)}
                      </StatusBadge>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="text-nk-text-muted">{t("colProperty")}</p>
                    <p className="mt-0.5 truncate font-medium text-nk-text">
                      {detail.propertyName}
                    </p>
                    <p className="truncate text-nk-text-muted">
                      {detail.roomType} · {detail.roomNumber}
                    </p>
                  </div>
                  <div className="tabular-nums">
                    <p className="text-nk-text-muted">{t("colStart")}</p>
                    <p className="mt-0.5 font-medium text-nk-text">
                      {detail.startDate
                        ? formatReviewDate(detail.startDate, locale)
                        : "—"}
                    </p>
                    <p className="text-nk-text-muted">
                      {t("detailDuration", { months: detail.durationMonths })}
                    </p>
                  </div>
                  <div className="tabular-nums">
                    <p className="text-nk-text-muted">{t("colPrice")}</p>
                    <p className="mt-0.5 font-semibold text-nk-text">
                      {formatIDR(detail.monthlyPrice)}
                    </p>
                  </div>
                  <div className="tabular-nums">
                    <p className="text-nk-text-muted">{t("detailDeposit")}</p>
                    <p className="mt-0.5 font-medium text-nk-text">
                      {detail.depositAmount != null && detail.depositAmount > 0
                        ? formatIDR(detail.depositAmount)
                        : t("detailNoDeposit")}
                    </p>
                  </div>
                </div>

                {detail.note && (
                  <div className="rounded-lg border border-nk-border p-3">
                    <p className="font-medium text-nk-text">{t("detailNote")}</p>
                    <p className="mt-1 text-nk-text-muted">{detail.note}</p>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button size="sm" onClick={() => setDetail(null)}>
                  {ts("close")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AdminPageShell>
  );
}
