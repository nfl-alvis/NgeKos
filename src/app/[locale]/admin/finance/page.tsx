"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  BarChart3,
  Coins,
  Download,
  Loader2,
  Search,
  WalletCards,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import AdminPageShell from "@/components/admin/AdminPageShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { formatIDR } from "@/lib/utils";

interface FinanceTransaction {
  id: string;
  bookingId: string;
  payer: string;
  propertyName: string;
  method: string;
  amount: number;
  fee: number;
  status: "settlement" | "pending" | "expired" | "refund";
  at: string;
}

interface PayoutRecord {
  id: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  status: "PENDING" | "COMPLETED" | "REJECTED";
  referenceNumber: string | null;
  adminNote: string | null;
  createdAt: string;
  processedAt: string | null;
  user?: {
    fullName?: string | null;
    email?: string | null;
    role?: string | null;
  } | null;
}

const chartConfig = {
  gross: { label: "Gross", color: "var(--chart-1)" },
  fee: { label: "Fee", color: "var(--chart-3)" },
} satisfies ChartConfig;

type PayoutFilter = "ALL" | "PENDING" | "COMPLETED" | "REJECTED";

function buildMonthlySeries(
  settled: FinanceTransaction[],
  monthCount: 6 | 12,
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

  for (let i = monthCount - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.set(key, { label: fmt.format(d), gross: 0, fee: 0 });
  }

  for (const tx of settled) {
    const parsed = new Date(tx.at);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, "0")}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.gross += Number(tx.amount || 0);
      bucket.fee += Number(tx.fee || 0);
    }
  }

  return Array.from(buckets.values());
}

function downloadPayoutCsv(rows: PayoutRecord[]) {
  const esc = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return `"${s.replaceAll('"', '""')}"`;
  };
  const header = [
    "ID",
    "Applicant",
    "Email",
    "Bank",
    "Account Number",
    "Account Holder",
    "Amount (IDR)",
    "Status",
    "Reference",
    "Requested At",
  ].join(",");
  const lines = rows.map((p) =>
    [
      esc(p.id),
      esc(p.user?.fullName || ""),
      esc(p.user?.email || ""),
      esc(p.bankName),
      esc(p.accountNumber),
      esc(p.accountHolder),
      p.amount,
      esc(p.status),
      esc(p.referenceNumber || ""),
      esc(p.createdAt),
    ].join(","),
  );
  const blob = new Blob([[header, ...lines].join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ngekos-payouts-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Konsol keuangan & penyelesaian pencairan dana (payout) admin. */
export default function AdminFinancePage() {
  const t = useTranslations("admin.finance");
  const locale = useLocale();
  const dateLocale = locale === "id" ? "id-ID" : "en-GB";

  const [months, setMonths] = useState<6 | 12>(6);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [txLoading, setTxLoading] = useState(true);

  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [payoutsLoading, setPayoutsLoading] = useState(true);
  const [payoutStatusFilter, setPayoutStatusFilter] =
    useState<PayoutFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedPayout, setSelectedPayout] = useState<PayoutRecord | null>(
    null,
  );
  const [actionType, setActionType] = useState<"APPROVE" | "REJECT">("APPROVE");
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [refNumber, setRefNumber] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const fetchPayouts = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/payouts");
      if (res.ok) {
        const json = await res.json();
        setPayouts(Array.isArray(json.data) ? json.data : []);
      }
    } catch {
      // keep existing state
    } finally {
      setPayoutsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/payouts")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && Array.isArray(json?.data)) {
          setPayouts(json.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setPayoutsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    fetch("/api/admin/payments")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data && Array.isArray(json.data)) {
          setTransactions(json.data);
        }
      })
      .catch(() => {})
      .finally(() => setTxLoading(false));
  }, []);

  const openActionModal = (
    payout: PayoutRecord,
    action: "APPROVE" | "REJECT",
  ) => {
    setSelectedPayout(payout);
    setActionType(action);
    setRefNumber("");
    setAdminNote("");
    setActionModalOpen(true);
  };

  const handleProcessSubmit = async (e?: React.FormEvent, simulated = false) => {
    if (e) e.preventDefault();
    if (!selectedPayout || actionSubmitting) return;

    setActionSubmitting(true);
    try {
      const generatedRef = simulated ? `SIM-${Date.now()}` : refNumber.trim();
      const note = simulated
        ? t("btnDemoTransfer")
        : adminNote.trim();

      const res = await fetch(`/api/admin/payouts/${selectedPayout.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: actionType,
          referenceNumber: generatedRef || undefined,
          adminNote: note || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || t("toastError"));
      }

      const amountLabel = formatIDR(selectedPayout.amount);
      toast.success(
        actionType === "APPROVE"
          ? t("toastApproved", { amount: amountLabel })
          : t("toastRejected", { amount: amountLabel }),
      );
      setActionModalOpen(false);
      setSelectedPayout(null);
      setRefNumber("");
      setAdminNote("");
      await fetchPayouts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toastError"));
    } finally {
      setActionSubmitting(false);
    }
  };

  const settled = useMemo(
    () => transactions.filter((x) => x.status === "settlement"),
    [transactions],
  );
  const refunded = useMemo(
    () => transactions.filter((x) => x.status === "refund"),
    [transactions],
  );

  const grossYtd = useMemo(
    () => settled.reduce((acc, m) => acc + Number(m.amount || 0), 0),
    [settled],
  );
  const feeYtd = useMemo(
    () => settled.reduce((acc, m) => acc + Number(m.fee || 0), 0),
    [settled],
  );
  const refundTotal = useMemo(
    () => refunded.reduce((acc, m) => acc + Number(m.amount || 0), 0),
    [refunded],
  );

  const pendingPayouts = useMemo(
    () => payouts.filter((p) => p.status === "PENDING"),
    [payouts],
  );
  const pendingPayoutTotal = useMemo(
    () => pendingPayouts.reduce((acc, p) => acc + Number(p.amount || 0), 0),
    [pendingPayouts],
  );

  const filteredPayouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payouts
      .filter((p) =>
        payoutStatusFilter === "ALL" ? true : p.status === payoutStatusFilter,
      )
      .filter((p) => {
        if (!q) return true;
        const haystack = [
          p.user?.fullName,
          p.user?.email,
          p.bankName,
          p.accountNumber,
          p.accountHolder,
          p.referenceNumber,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [payouts, payoutStatusFilter, searchQuery]);

  const chartData = useMemo(
    () => buildMonthlySeries(settled, months, locale),
    [settled, months, locale],
  );
  const hasChartData = useMemo(
    () => chartData.some((d) => d.gross > 0 || d.fee > 0),
    [chartData],
  );
  const chartTotals = useMemo(
    () =>
      chartData.reduce(
        (acc, d) => ({
          gross: acc.gross + d.gross,
          fee: acc.fee + d.fee,
        }),
        { gross: 0, fee: 0 },
      ),
    [chartData],
  );

  const byMethod = useMemo(() => {
    const methodMap = new Map<string, { amount: number; count: number }>();
    for (const x of settled) {
      const m = (x.method || "va-bca").toLowerCase();
      const prev = methodMap.get(m) ?? { amount: 0, count: 0 };
      methodMap.set(m, {
        amount: prev.amount + Number(x.amount || 0),
        count: prev.count + 1,
      });
    }
    const total = [...methodMap.values()].reduce((a, v) => a + v.amount, 0);
    const labelKey: Record<string, string> = {
      "va-bca": "methodVaBca",
      "va-bni": "methodVaBni",
      qris: "methodQris",
      gopay: "methodGopay",
      bank_transfer: "methodBankTransfer",
    };
    return [...methodMap.entries()]
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([k, v]) => ({
        key: k,
        label: labelKey[k]
          ? t(labelKey[k] as Parameters<typeof t>[0])
          : k.toUpperCase(),
        pct: total > 0 ? Math.round((v.amount / total) * 100) : 0,
        amount: v.amount,
        count: v.count,
      }));
  }, [settled, t]);

  const averageTicket = useMemo(
    () => (settled.length > 0 ? Math.round(grossYtd / settled.length) : 0),
    [grossYtd, settled.length],
  );

  const cutoffLabel = new Date().toLocaleDateString(dateLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  if (txLoading || payoutsLoading) {
    return (
      <AdminPageShell
        title={t("title")}
        badge={<Skeleton className="h-5 w-28 rounded-full" />}
        actions={<Skeleton className="h-8 w-28 rounded-lg" />}
      >
        <div aria-busy="true" className="space-y-8">
          {/* 4-card KPI strip skeleton */}
          <Card className="grid grid-cols-1 divide-y divide-nk-border overflow-hidden sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2.5 px-5 py-4">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-7 w-36" />
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
          </Card>

          {/* Payout Requests full-card skeleton */}
          <Card>
            <CardHeader className="flex flex-col gap-4 border-b border-nk-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3.5 w-72 max-w-full" />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Skeleton className="h-9 w-full sm:w-64" />
                <Skeleton className="h-9 w-56" />
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-nk-border p-0">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                  <div className="hidden space-y-1.5 md:block">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="hidden h-4 w-24 sm:block" />
                  <Skeleton className="h-6 w-20 rounded-full" />
                  <Skeleton className="h-8 w-28" />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Analytics full-card skeletons */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <Card className="xl:col-span-8">
              <CardHeader className="flex-row items-center justify-between gap-3 p-5 sm:p-6">
                <Skeleton className="h-5 w-52" />
                <Skeleton className="h-8 w-28" />
              </CardHeader>
              <CardContent className="px-5 pb-5 sm:px-6 sm:pb-6">
                <div className="flex h-60 items-end gap-5 pt-4">
                  {[24, 30, 88, 86, 20, 42].map((h, i) => (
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
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between xl:col-span-4">
              <CardHeader className="p-5 sm:p-6">
                <Skeleton className="mb-4 h-5 w-44" />
                <div className="space-y-5">
                  {[0, 1].map((i) => (
                    <div key={i} className="space-y-2">
                      <div className="flex justify-between">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-4 w-24" />
                      </div>
                      <Skeleton className="h-1.5 w-full rounded-full" />
                      <div className="flex justify-between">
                        <Skeleton className="h-3 w-14" />
                        <Skeleton className="h-3 w-8" />
                      </div>
                    </div>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="border-t border-nk-border p-5 pt-4 sm:p-6 sm:pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                  <div className="space-y-1.5">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-4 w-24" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        pendingPayouts.length > 0 ? (
          <StatusBadge color="yellow" className="tabular-nums">
            {t("statPendingPayoutWaiting", { count: pendingPayouts.length })}
          </StatusBadge>
        ) : null
      }
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => downloadPayoutCsv(filteredPayouts)}
          disabled={filteredPayouts.length === 0}
        >
          <Download className="size-3.5" aria-hidden="true" />
          {t("exportCsv")}
        </Button>
      }
    >
      {/* Unified ledger summary strip — replaces repeated pastel card templates */}
      <section
        aria-label={t("title")}
        className="mb-8 grid grid-cols-1 divide-y divide-nk-border overflow-hidden rounded-lg border border-nk-border bg-nk-surface sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statGrossYtd")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {formatIDR(grossYtd)}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {t("statGrossYtdNote", { count: settled.length })}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statFeeYtd")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {formatIDR(feeYtd)}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted">
            {t("statFeeYtdNote")}
          </p>
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-nk-text-muted">
              {t("statPendingPayout")}
            </p>
            {pendingPayouts.length > 0 && (
              <span
                className="size-2 rounded-full bg-[#8A6A1F]"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {formatIDR(pendingPayoutTotal)}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {pendingPayouts.length > 0
              ? t("statPendingPayoutWaiting", { count: pendingPayouts.length })
              : t("statPendingPayoutClear")}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statRefund")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {formatIDR(refundTotal)}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {t("statRefundNote", { count: refunded.length })}
          </p>
        </div>
      </section>

      {/* Primary work queue: full-width payout disbursement table */}
      <section className="mb-8 overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
        <div className="flex flex-col gap-4 border-b border-nk-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-nk-text">
              {t("payoutTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-nk-text-muted">
              {t("payoutSubtitle")}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-nk-text-muted"
                aria-hidden="true"
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("payoutSearch")}
                aria-label={t("payoutSearch")}
                className="h-9 w-full pl-9 sm:w-64"
              />
            </div>

            <div
              role="tablist"
              aria-label={t("colStatus")}
              className="inline-flex overflow-x-auto rounded-lg border border-nk-border bg-nk-warm p-1"
            >
              {(
                [
                  { id: "ALL", label: t("filterAll") },
                  {
                    id: "PENDING",
                    label:
                      pendingPayouts.length > 0
                        ? `${t("filterPending")} (${pendingPayouts.length})`
                        : t("filterPending"),
                  },
                  { id: "COMPLETED", label: t("filterCompleted") },
                  { id: "REJECTED", label: t("filterRejected") },
                ] as const
              ).map((tab) => {
                const active = payoutStatusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPayoutStatusFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-nk-surface text-nk-text shadow-xs ring-1 ring-nk-border"
                        : "text-nk-text-muted hover:text-nk-text"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mobile list (<md): full-card stacked view prevents horizontal clipping */}
        <div className="divide-y divide-nk-border md:hidden">
          {filteredPayouts.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <WalletCards
                className="mx-auto mb-2 size-6 text-nk-text-muted"
                aria-hidden="true"
              />
              <p className="text-sm text-nk-text-muted">{t("payoutEmpty")}</p>
            </div>
          ) : (
            filteredPayouts.map((p) => (
              <div key={p.id} className="space-y-3 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-nk-text">
                      {p.user?.fullName || t("colApplicant")}
                    </p>
                    <p className="truncate text-xs text-nk-text-muted">
                      {p.user?.email || "—"}
                    </p>
                  </div>
                  {p.status === "COMPLETED" ? (
                    <StatusBadge color="green">{t("statusCompleted")}</StatusBadge>
                  ) : p.status === "PENDING" ? (
                    <StatusBadge color="yellow">{t("statusPending")}</StatusBadge>
                  ) : (
                    <StatusBadge color="red">{t("statusRejected")}</StatusBadge>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-nk-text tabular-nums">
                      {p.bankName} · {p.accountNumber}
                    </p>
                    <p className="text-nk-text-muted">{p.accountHolder}</p>
                  </div>
                  <p className="shrink-0 text-base font-semibold text-nk-text tabular-nums">
                    {formatIDR(p.amount)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-nk-text-muted">
                  <span className="tabular-nums">
                    {new Date(p.createdAt).toLocaleDateString(dateLocale, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                  {p.referenceNumber && (
                    <span className="font-mono text-nk-text-muted">
                      {p.referenceNumber}
                    </span>
                  )}
                </div>

                {p.status === "PENDING" ? (
                  <div className="flex gap-2 pt-1">
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      onClick={() => openActionModal(p, "APPROVE")}
                    >
                      {t("btnSettle")}
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="flex-1"
                      onClick={() => openActionModal(p, "REJECT")}
                    >
                      {t("btnReject")}
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs text-nk-text-muted tabular-nums">
                    {p.processedAt
                      ? t("processedAt", {
                          date: new Date(p.processedAt).toLocaleDateString(
                            dateLocale,
                            { day: "numeric", month: "short" },
                          ),
                        })
                      : "—"}
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <Table className="w-full text-sm">
            <TableHeader>
              <TableRow className="border-b border-nk-border bg-nk-section/60 text-left text-xs text-nk-text-muted">
                <TableHead className="px-5 py-3 font-medium">
                  {t("colApplicant")}
                </TableHead>
                <TableHead className="px-4 py-3 font-medium">
                  {t("colDestination")}
                </TableHead>
                <TableHead className="px-4 py-3 text-right font-medium">
                  {t("colAmount")}
                </TableHead>
                <TableHead className="px-4 py-3 font-medium">
                  {t("colRequestedAt")}
                </TableHead>
                <TableHead className="px-4 py-3 font-medium">
                  {t("colStatus")}
                </TableHead>
                <TableHead className="px-5 py-3 text-right font-medium">
                  {t("colAction")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPayouts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center">
                    <WalletCards
                      className="mx-auto mb-2 size-6 text-nk-text-muted"
                      aria-hidden="true"
                    />
                    <p className="text-sm text-nk-text-muted">
                      {t("payoutEmpty")}
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                filteredPayouts.map((p) => (
                  <TableRow
                    key={p.id}
                    className="border-b border-nk-border/60 transition-colors hover:bg-nk-accent-subtle/60"
                  >
                    <TableCell className="px-5 py-3.5 align-middle">
                      <div className="font-medium text-nk-text">
                        {p.user?.fullName || t("colApplicant")}
                      </div>
                      <div className="text-xs text-nk-text-muted">
                        {p.user?.email || "—"}
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3.5 align-middle">
                      <div className="font-medium text-nk-text tabular-nums">
                        {p.bankName} · {p.accountNumber}
                      </div>
                      <div className="text-xs text-nk-text-muted">
                        {p.accountHolder}
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3.5 text-right align-middle font-semibold text-nk-text tabular-nums whitespace-nowrap">
                      {formatIDR(p.amount)}
                    </TableCell>

                    <TableCell className="px-4 py-3.5 align-middle text-xs text-nk-text-muted whitespace-nowrap tabular-nums">
                      {new Date(p.createdAt).toLocaleDateString(dateLocale, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>

                    <TableCell className="px-4 py-3.5 align-middle whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        {p.status === "COMPLETED" ? (
                          <StatusBadge color="green">
                            {t("statusCompleted")}
                          </StatusBadge>
                        ) : p.status === "PENDING" ? (
                          <StatusBadge color="yellow">
                            {t("statusPending")}
                          </StatusBadge>
                        ) : (
                          <StatusBadge color="red">
                            {t("statusRejected")}
                          </StatusBadge>
                        )}
                        {p.referenceNumber && (
                          <span className="font-mono text-xs text-nk-text-muted">
                            {p.referenceNumber}
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="px-5 py-3.5 text-right align-middle whitespace-nowrap">
                      {p.status === "PENDING" ? (
                        <div className="inline-flex items-center gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => openActionModal(p, "APPROVE")}
                          >
                            {t("btnSettle")}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => openActionModal(p, "REJECT")}
                          >
                            {t("btnReject")}
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-nk-text-muted tabular-nums">
                          {p.processedAt
                            ? t("processedAt", {
                                date: new Date(
                                  p.processedAt,
                                ).toLocaleDateString(dateLocale, {
                                  day: "numeric",
                                  month: "short",
                                }),
                              })
                            : "—"}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Supporting analytics: real monthly settlements + payment channel mix */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-lg border border-nk-border bg-nk-surface p-5 sm:p-6 xl:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight text-nk-text">
              {t("chartTitle")}
            </h2>
            <div className="inline-flex rounded-lg border border-nk-border bg-nk-warm p-1">
              {([6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonths(m)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    months === m
                      ? "bg-nk-surface text-nk-text shadow-xs ring-1 ring-nk-border"
                      : "text-nk-text-muted hover:text-nk-text"
                  }`}
                >
                  {t("rangeMonths", { count: m })}
                </button>
              ))}
            </div>
          </div>

          {!hasChartData ? (
            <div className="flex h-64 flex-col items-center justify-center px-6 text-center">
              <BarChart3
                className="mb-2 size-6 text-nk-text-muted"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-nk-text">
                {t("chartEmptyTitle")}
              </p>
              <p className="mt-1 max-w-md text-xs text-nk-text-muted">
                {t("chartEmptyDesc")}
              </p>
            </div>
          ) : (
            <>
              <ChartContainer config={chartConfig} className="h-64 w-full">
                <BarChart
                  accessibilityLayer
                  data={chartData}
                  margin={{ top: 8, left: 4, right: 4 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    fontSize={12}
                    interval="preserveStartEnd"
                    minTickGap={16}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={52}
                    fontSize={12}
                    tickFormatter={(v) => {
                      const n = Number(v || 0);
                      if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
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
                                  {t("legendGross")}
                                </span>
                                <span className="font-medium text-nk-text">
                                  {formatIDR(Number(value) || 0)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-nk-text-muted">
                                  {t("legendFee")}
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
                    fill="var(--color-gross)"
                    maxBarSize={44}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ChartContainer>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-nk-border/60 pt-3 text-xs text-nk-text-muted">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: "var(--chart-1)" }}
                    />
                    {t("legendGross")}:{" "}
                    <strong className="font-medium text-nk-text tabular-nums">
                      {formatIDR(chartTotals.gross)}
                    </strong>
                  </span>
                  <span className="tabular-nums">
                    {t("legendFee")}:{" "}
                    <strong className="font-medium text-nk-text">
                      {formatIDR(chartTotals.fee)}
                    </strong>
                  </span>
                </div>
                <span>{t("rangeMonths", { count: months })}</span>
              </div>
            </>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-lg border border-nk-border bg-nk-surface p-5 sm:p-6 xl:col-span-4">
          <div>
            <h2 className="mb-5 text-lg font-semibold tracking-tight text-nk-text">
              {t("methodTitle")}
            </h2>
            {byMethod.length === 0 ? (
              <p className="py-12 text-center text-xs text-nk-text-muted">
                {t("methodEmpty")}
              </p>
            ) : (
              <ul className="flex flex-col gap-5">
                {byMethod.map((m) => (
                  <li key={m.key}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium text-nk-text">
                        {m.label}
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-nk-text tabular-nums">
                        {formatIDR(m.amount)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-nk-warm">
                      <div
                        className="h-full rounded-full bg-nk-accent transition-[width] duration-300"
                        style={{ width: `${m.pct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-nk-text-muted tabular-nums">
                      <span>{t("methodTxCount", { count: m.count })}</span>
                      <span>{m.pct}%</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-6 space-y-3 border-t border-nk-border pt-4">
            {settled.length > 0 && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-nk-text-muted">{t("methodTotalLabel")}</p>
                  <p className="mt-0.5 font-semibold text-nk-text tabular-nums">
                    {formatIDR(grossYtd)}
                  </p>
                </div>
                <div>
                  <p className="text-nk-text-muted">{t("methodAvgLabel")}</p>
                  <p className="mt-0.5 font-semibold text-nk-text tabular-nums">
                    {formatIDR(averageTicket)}
                  </p>
                </div>
              </div>
            )}
            <p className="text-xs text-nk-text-muted">
              {t("methodNote", { cutoff: cutoffLabel })}
            </p>
          </div>
        </section>
      </div>

      {/* Payout review & settlement dialog */}
      <Dialog open={actionModalOpen} onOpenChange={setActionModalOpen}>
        <DialogContent className="border-nk-border bg-nk-surface p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-nk-text">
              <Coins className="size-5 text-nk-accent" aria-hidden="true" />
              {actionType === "APPROVE"
                ? t("modalApproveTitle")
                : t("modalRejectTitle")}
            </DialogTitle>
          </DialogHeader>

          {selectedPayout && (
            <div className="mt-2 space-y-4">
              <dl className="space-y-2 rounded-lg border border-nk-border bg-nk-warm p-3.5 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-nk-text-muted">{t("labelApplicant")}</dt>
                  <dd className="text-right font-medium text-nk-text">
                    {selectedPayout.user?.fullName || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-nk-text-muted">
                    {t("labelDestination")}
                  </dt>
                  <dd className="text-right font-medium text-nk-text tabular-nums">
                    {selectedPayout.bankName} · {selectedPayout.accountNumber} (
                    {selectedPayout.accountHolder})
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-nk-border pt-2">
                  <dt className="font-medium text-nk-text">
                    {t("labelAmount")}
                  </dt>
                  <dd className="text-base font-semibold text-nk-text tabular-nums">
                    {formatIDR(selectedPayout.amount)}
                  </dd>
                </div>
              </dl>

              {actionType === "APPROVE" ? (
                <form
                  onSubmit={(e) => handleProcessSubmit(e, false)}
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="payout-ref"
                      className="mb-1.5 block text-xs font-medium text-nk-text"
                    >
                      {t("labelRefNumber")}
                    </label>
                    <Input
                      id="payout-ref"
                      type="text"
                      value={refNumber}
                      onChange={(e) => setRefNumber(e.target.value)}
                      placeholder={t("placeholderRefNumber")}
                    />
                    <p className="mt-1 text-xs text-nk-text-muted">
                      {t("helperRefNumber")}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="payout-note"
                      className="mb-1.5 block text-xs font-medium text-nk-text"
                    >
                      {t("labelAdminNote")}
                    </label>
                    <Input
                      id="payout-note"
                      type="text"
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder={t("placeholderAdminNote")}
                    />
                  </div>

                  <div className="flex flex-col gap-2 pt-2">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActionModalOpen(false)}
                      >
                        {t("btnCancel")}
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={actionSubmitting}
                      >
                        {actionSubmitting && (
                          <Loader2 className="size-3.5 animate-spin" />
                        )}
                        {t("btnConfirmTransfer")}
                      </Button>
                    </div>

                    <div className="border-t border-nk-border pt-2 text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={actionSubmitting}
                        onClick={() => handleProcessSubmit(undefined, true)}
                        className="text-xs text-nk-text-muted hover:text-nk-text"
                      >
                        {t("btnDemoTransfer")}
                      </Button>
                    </div>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={(e) => handleProcessSubmit(e, false)}
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="payout-reject-reason"
                      className="mb-1.5 block text-xs font-medium text-nk-text"
                    >
                      {t("labelRejectReason")}
                    </label>
                    <textarea
                      id="payout-reject-reason"
                      required
                      rows={3}
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder={t("placeholderRejectReason")}
                      className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm text-nk-text shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                    <p className="mt-1.5 text-xs text-nk-text-muted">
                      {t("rejectBalanceHint", {
                        amount: formatIDR(selectedPayout.amount),
                      })}
                    </p>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setActionModalOpen(false)}
                    >
                      {t("btnCancel")}
                    </Button>
                    <Button
                      type="submit"
                      variant="destructive"
                      size="sm"
                      disabled={actionSubmitting}
                    >
                      {actionSubmitting && (
                        <Loader2 className="size-3.5 animate-spin" />
                      )}
                      {t("btnConfirmReject")}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminPageShell>
  );
}
