"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Percent,
  RefreshCw,
  Wallet,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, formatIDR } from "@/lib/utils";

type TxStatus = "settlement" | "pending" | "expired" | "cancel" | "refund";
type FilterTab = "all" | "settlement" | "pending" | "expired" | "refund";

interface PaymentRow {
  id: string;
  bookingId: string;
  payer: string;
  propertyName: string;
  method: string;
  amount: number;
  fee: number;
  status: TxStatus;
  at: string;
}

const TX_COLOR: Record<TxStatus, StatusColor> = {
  settlement: "green",
  pending: "yellow",
  expired: "gray",
  cancel: "gray",
  refund: "red",
};

const METHOD_LABEL: Record<string, string> = {
  "va-bca": "BCA VA",
  "va-bni": "BNI VA",
  qris: "QRIS",
  gopay: "GoPay",
  bank_transfer: "Bank Transfer",
  midtrans: "Midtrans",
  cash: "Cash",
};

async function fetchPaymentsSnapshot(): Promise<
  { kind: "ok"; items: PaymentRow[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/payments", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as { data?: PaymentRow[] };
    return {
      kind: "ok",
      items: Array.isArray(json.data) ? json.data : [],
    };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminPaymentsPage() {
  const t = useTranslations("admin.payments");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();

  const [transactions, setTransactions] = useState<PaymentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<FilterTab>("all");

  const applyOutcome = useCallback(
    (
      outcome: { kind: "ok"; items: PaymentRow[] } | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setTransactions(outcome.items);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setTransactions([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadPayments = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchPaymentsSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchPaymentsSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const metrics = useMemo(() => {
    const settled = transactions.filter((x) => x.status === "settlement");
    const pending = transactions.filter((x) => x.status === "pending");
    const expired = transactions.filter(
      (x) => x.status === "expired" || x.status === "cancel",
    );
    const refunded = transactions.filter((x) => x.status === "refund");
    const gross = settled.reduce((sum, x) => sum + Number(x.amount || 0), 0);
    const fee = settled.reduce((sum, x) => sum + Number(x.fee || 0), 0);

    return {
      total: transactions.length,
      settledCount: settled.length,
      pendingCount: pending.length,
      expiredCount: expired.length,
      refundCount: refunded.length,
      gross,
      fee,
    };
  }, [transactions]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((x) => {
        if (tab === "all") return true;
        if (tab === "expired") {
          return x.status === "expired" || x.status === "cancel";
        }
        return x.status === tab;
      })
      .filter((x) => {
        if (!q) return true;
        return [x.id, x.bookingId, x.payer, x.propertyName]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [transactions, tab, search]);

  if (isLoading) {
    return (
      <AdminDirectorySkeleton
        title={t("title")}
        kpis={4}
        rows={6}
        actionButtons={2}
      />
    );
  }

  const dateLocale = locale === "id" ? "id-ID" : "en-GB";

  const formatTimestamp = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return `${d.toLocaleDateString(dateLocale, {
      day: "numeric",
      month: "short",
    })} · ${d.toLocaleTimeString(dateLocale, {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  };

  const renderStatusLabel = (st: TxStatus) =>
    t(`st${st.charAt(0).toUpperCase()}${st.slice(1)}`);

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge color="gray" className="tabular-nums">
          {t("badgeCount", { count: metrics.total })}
        </StatusBadge>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" href="/admin/finance">
            {t("financeLink")}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={reloadPayments}
            disabled={isLoading}
          >
            <RefreshCw
              className={cn("size-3.5", isLoading && "animate-spin")}
              aria-hidden="true"
            />
            {ts("refreshBtn")}
          </Button>
        </div>
      }
    >
      <AdminGuardBanners authError={authError} onRetry={reloadPayments} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statSettled"),
            value: metrics.settledCount,
            note: t("statSettledNote"),
            icon: CheckCircle2,
            tone: "green",
          },
          {
            label: t("statGross"),
            value: formatIDR(metrics.gross),
            note: t("statGrossNote"),
            icon: Wallet,
            tone: "terracotta",
          },
          {
            label: t("statFee"),
            value: formatIDR(metrics.fee),
            note: t("statFeeNote"),
            icon: Percent,
            tone: "neutral",
          },
          {
            label: t("statPending"),
            value: metrics.pendingCount + metrics.expiredCount + metrics.refundCount,
            note: t("statPendingNote", { pending: metrics.pendingCount }),
            icon: Clock,
            tone: metrics.pendingCount > 0 ? "amber" : "neutral",
          },
        ]}
      />

      <AdminSurface
        title={t("listTitle")}
        subtitle={t("listSubtitle")}
        icon={CreditCard}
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
                { id: "all", label: t("filterAll"), count: metrics.total },
                {
                  id: "settlement",
                  label: t("filterSettlement"),
                  count: metrics.settledCount,
                },
                {
                  id: "pending",
                  label: t("filterPending"),
                  count: metrics.pendingCount,
                },
                {
                  id: "expired",
                  label: t("filterExpired"),
                  count: metrics.expiredCount,
                },
                {
                  id: "refund",
                  label: t("filterRefund"),
                  count: metrics.refundCount,
                },
              ]}
            />
          </div>
        }
      >
        {rows.length === 0 ? (
          <AdminEmptyState
            icon={CreditCard}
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
              {rows.map((x) => (
                <article key={x.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-medium text-nk-text-muted">
                        {x.id}
                      </p>
                      <p className="truncate text-sm font-semibold text-nk-text">
                        {x.payer}
                      </p>
                      <p className="truncate text-xs text-nk-text-muted">
                        {x.propertyName} · {x.bookingId}
                      </p>
                    </div>
                    <StatusBadge color={TX_COLOR[x.status]}>
                      {renderStatusLabel(x.status)}
                    </StatusBadge>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-nk-text-muted">
                      {METHOD_LABEL[x.method?.toLowerCase()] || x.method || "VA"} ·{" "}
                      {formatTimestamp(x.at)}
                    </span>
                    <span className="font-semibold text-nk-text tabular-nums">
                      {formatIDR(x.amount)}
                    </span>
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
                      {t("colTxId")}
                    </TableHead>
                    <TableHead className="w-[15%] px-3 py-3 font-medium">
                      {t("colPayer")}
                    </TableHead>
                    <TableHead className="w-[21%] px-3 py-3 font-medium">
                      {t("colProperty")}
                    </TableHead>
                    <TableHead className="w-[9%] px-3 py-3 font-medium">
                      {t("colMethod")}
                    </TableHead>
                    <TableHead className="w-[11%] px-3 py-3 text-right font-medium">
                      {t("colAmount")}
                    </TableHead>
                    <TableHead className="w-[8%] px-3 py-3 text-right font-medium">
                      {t("colFee")}
                    </TableHead>
                    <TableHead className="w-[9%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[11%] px-4 py-3 text-right font-medium">
                      {t("colTime")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((x) => (
                    <TableRow
                      key={x.id}
                      className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                    >
                      <TableCell className="truncate px-5 py-3.5 font-mono text-xs text-nk-text-muted">
                        {x.id}
                      </TableCell>
                      <TableCell className="truncate px-3 py-3.5 font-medium text-nk-text">
                        {x.payer}
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <p className="truncate font-medium text-nk-text">
                          {x.propertyName}
                        </p>
                        <p className="truncate text-xs text-nk-text-muted tabular-nums">
                          {x.bookingId}
                        </p>
                      </TableCell>
                      <TableCell className="truncate px-3 py-3.5 text-xs text-nk-text-muted">
                        {METHOD_LABEL[x.method?.toLowerCase()] || x.method || "VA"}
                      </TableCell>
                      <TableCell className="px-3 py-3.5 text-right font-medium whitespace-nowrap text-nk-text tabular-nums">
                        {formatIDR(x.amount)}
                      </TableCell>
                      <TableCell className="px-3 py-3.5 text-right text-xs whitespace-nowrap text-nk-text-muted tabular-nums">
                        {formatIDR(x.fee)}
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <StatusBadge color={TX_COLOR[x.status]}>
                          {renderStatusLabel(x.status)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right text-xs whitespace-nowrap text-nk-text-muted tabular-nums">
                        {formatTimestamp(x.at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </AdminSurface>
    </AdminPageShell>
  );
}
