"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Coins,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import { formatIDR } from "@/lib/utils";

const MIN_WITHDRAWAL_AMOUNT = 50_000;

const BANK_OPTIONS = [
  { value: "BCA", label: "Bank Central Asia (BCA)" },
  { value: "Mandiri", label: "Bank Mandiri" },
  { value: "BRI", label: "Bank Rakyat Indonesia (BRI)" },
  { value: "BNI", label: "Bank Negara Indonesia (BNI)" },
  { value: "BSI", label: "Bank Syariah Indonesia (BSI)" },
  { value: "Jago", label: "Bank Jago" },
  { value: "SeaBank", label: "SeaBank" },
  { value: "CIMB", label: "CIMB Niaga" },
  { value: "Permata", label: "Bank Permata" },
] as const;

type WalletTab = "transactions" | "payouts";

interface WalletTransactionItem {
  id: string;
  amount: number;
  type: string;
  status: string;
  referenceId?: string | null;
  description: string;
  payoutEligibleAt?: string | null;
  releasedAt?: string | null;
  createdAt: string;
}

interface PayoutItem {
  id: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  status: "PENDING" | "COMPLETED" | "REJECTED";
  referenceNumber?: string | null;
  proofUrl?: string | null;
  adminNote?: string | null;
  createdAt: string;
  processedAt?: string | null;
}

interface WalletData {
  id: string;
  balance: number;
  heldBalance: number;
  transactions: WalletTransactionItem[];
  payouts: PayoutItem[];
}

function WalletSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="rounded-xl border-[#E5E4DE] p-6 xl:col-span-7">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div className="space-y-3">
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="h-9 w-56" />
              <Skeleton className="h-3.5 w-72 max-w-full" />
            </div>
            <Skeleton className="h-10 w-36 rounded-lg" />
          </div>
        </Card>
        <Card className="divide-y divide-[#F1EFE9] rounded-xl border-[#E5E4DE] xl:col-span-5">
          <div className="space-y-2 p-5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <div className="space-y-2 p-5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-3 w-48 max-w-full" />
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden rounded-xl border-[#E5E4DE]">
        <CardHeader className="flex-row items-center justify-between gap-4 border-b border-nk-border bg-[#FAF8F4] px-5 py-3.5">
          <Skeleton className="h-9 w-80 max-w-full rounded-lg" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </CardHeader>
        <CardContent className="divide-y divide-nk-border p-0">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-4 w-56 max-w-full" />
              </div>
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function OwnerWalletPage() {
  const t = useTranslations("owner.walletPage");
  const locale = useLocale();
  const dateLocale = locale === "id" ? "id-ID" : "en-GB";

  const [data, setData] = useState<WalletData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<WalletTab>("transactions");

  const [amount, setAmount] = useState("");
  const [bankName, setBankName] = useState("BCA");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");

  const applyWalletResponse = useCallback((wallet: WalletData) => {
    setData(wallet);
    if (wallet.payouts?.length > 0) {
      const last = wallet.payouts[0];
      setBankName((prev) => prev || last.bankName || "BCA");
      setAccountNumber((prev) => prev || last.accountNumber || "");
      setAccountHolder((prev) => prev || last.accountHolder || "");
    }
  }, []);

  const fetchWalletData = useCallback(async (signal?: AbortSignal) => {
    const res = await fetch("/api/wallet", { cache: "no-store", signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = await res.json();
    if (!json?.data) {
      throw new Error("Invalid wallet payload");
    }
    return json.data as WalletData;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchWalletData(controller.signal)
      .then((wallet) => {
        applyWalletResponse(wallet);
        setLoadError(false);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          console.error("Failed to load wallet:", err);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [fetchWalletData, applyWalletResponse]);

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const wallet = await fetchWalletData();
      applyWalletResponse(wallet);
      setLoadError(false);
    } catch (err) {
      console.error("Failed to refresh wallet:", err);
      setLoadError(true);
    } finally {
      setIsRefreshing(false);
      setIsLoading(false);
    }
  };

  const settledPayouts = useMemo(
    () => (data?.payouts ?? []).filter((p) => p.status === "COMPLETED"),
    [data?.payouts],
  );

  const pendingPayouts = useMemo(
    () => (data?.payouts ?? []).filter((p) => p.status === "PENDING"),
    [data?.payouts],
  );

  const totalWithdrawn = useMemo(
    () => settledPayouts.reduce((sum, p) => sum + p.amount, 0),
    [settledPayouts],
  );

  const pendingPayoutAmount = useMemo(
    () => pendingPayouts.reduce((sum, p) => sum + p.amount, 0),
    [pendingPayouts],
  );

  const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleDateString(dateLocale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const handlePayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const numAmount = Number(amount);
    if (Number.isNaN(numAmount) || numAmount < MIN_WITHDRAWAL_AMOUNT) {
      toast.error(t("errMinAmount"));
      return;
    }
    if (numAmount > (data?.balance || 0)) {
      toast.error(t("errExceeds"));
      return;
    }
    if (!bankName.trim() || !accountNumber.trim() || !accountHolder.trim()) {
      toast.error(t("errBankRequired"));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/wallet/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: numAmount,
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          accountHolder: accountHolder.trim(),
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error?.message || t("errGeneric"));
      }

      toast.success(t("successPayout"));
      setPayoutModalOpen(false);
      setAmount("");
      await handleRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t("errGeneric"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusBadge = (status: string, type?: string) => {
    if (type === "EARNING_HOLD" && status === "PENDING") {
      return (
        <StatusBadge color="yellow" className="gap-1">
          <Clock className="size-3" aria-hidden="true" />
          {t("statusHold")}
        </StatusBadge>
      );
    }
    switch (status) {
      case "COMPLETED":
        return <StatusBadge color="green">{t("statusCompleted")}</StatusBadge>;
      case "PENDING":
        return (
          <StatusBadge color="yellow" className="gap-1">
            <Clock className="size-3" aria-hidden="true" />
            {t("statusPending")}
          </StatusBadge>
        );
      case "REJECTED":
      case "CANCELLED":
        return <StatusBadge color="red">{t("statusRejected")}</StatusBadge>;
      default:
        return <StatusBadge color="gray">{status}</StatusBadge>;
    }
  };

  const getTypeLabel = (type: string) => {
    switch (type) {
      case "EARNING_HOLD":
        return t("typeEarningHold");
      case "ESCROW_RELEASE":
        return t("typeEscrowRelease");
      case "WITHDRAWAL":
        return t("typeWithdrawal");
      case "RENT_REFUND":
        return t("typeRentRefund");
      case "DEPOSIT_REFUND":
        return t("typeDepositRefund");
      case "DAMAGE_COMPENSATION":
        return t("typeDamageComp");
      default:
        return type;
    }
  };

  const activeBalance = data?.balance ?? 0;
  const heldBalance = data?.heldBalance ?? 0;
  const canWithdraw = Boolean(data) && activeBalance >= MIN_WITHDRAWAL_AMOUNT;

  return (
    <DashboardShell role="owner">
      <div className="space-y-6">
        {/* Page Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
              {t("title")}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-nk-text-muted">
              {t("subtitle")}
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            onClick={() => setPayoutModalOpen(true)}
            disabled={!canWithdraw}
            className="w-full sm:w-auto"
          >
            <Coins className="size-4" aria-hidden="true" />
            {t("withdrawBtn")}
          </Button>
        </header>

        {/* Error Alert */}
        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {t("loadError")}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
            >
              <RefreshCw
                className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"}
                aria-hidden="true"
              />
              {t("retryBtn")}
            </Button>
          </div>
        )}

        {isLoading ? (
          <WalletSkeleton />
        ) : (
          <>
            {/* Asymmetric Balance Overview */}
            <section
              aria-label={t("title")}
              className="grid grid-cols-1 gap-4 xl:grid-cols-12"
            >
              {/* Primary Balance Ledger */}
              <div className="flex flex-col justify-between rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04)] xl:col-span-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-nk-text-muted">
                      {t("availableLabel")}
                    </p>
                    <p className="mt-2.5 text-3xl font-semibold tracking-[-0.03em] text-nk-text tabular-nums sm:text-4xl">
                      {formatIDR(activeBalance)}
                    </p>
                  </div>

                  {pendingPayouts.length > 0 && (
                    <StatusBadge color="yellow" className="shrink-0 tabular-nums">
                      {t("pendingPayoutChip", {
                        count: pendingPayouts.length,
                        amount: formatIDR(pendingPayoutAmount),
                      })}
                    </StatusBadge>
                  )}
                </div>

                <div className="mt-6 space-y-3 border-t border-[#F1EFE9] pt-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-nk-text-muted">{t("savedBankLabel")}</span>
                    <span className="font-medium text-nk-text tabular-nums">
                      {data?.payouts?.[0]
                        ? `${data.payouts[0].bankName} · ${data.payouts[0].accountNumber} (${data.payouts[0].accountHolder})`
                        : t("noSavedBank")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-nk-text-muted">
                    <span>{t("availableRule")}</span>
                    {!canWithdraw && (
                      <span className="font-medium text-[#8A6A1F]">
                        {t("availableMinHint")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Secondary Escrow & Disbursed Telemetry */}
              <div className="divide-y divide-[#F1EFE9] rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] xl:col-span-5">
                <div className="p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-xs font-medium text-nk-text-muted">
                      {t("escrowLabel")}
                    </p>
                    <span className="text-xs font-medium text-[#8A6A1F]">
                      H+1 Escrow
                    </span>
                  </div>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-[#8A6A1F] tabular-nums">
                    {formatIDR(heldBalance)}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-nk-text-muted">
                    {t("escrowNote")}
                  </p>
                </div>

                <div className="p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-xs font-medium text-nk-text-muted">
                      {t("withdrawnLabel")}
                    </p>
                    <ShieldCheck
                      className="size-4 shrink-0 text-[#2F6B3C]"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                    {formatIDR(totalWithdrawn)}
                  </p>
                  <p className="mt-1.5 text-xs text-nk-text-muted tabular-nums">
                    {t("withdrawnNote", { count: settledPayouts.length })}
                  </p>
                </div>
              </div>
            </section>

            {/* Unified Ledger Card */}
            <section className="overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
              <Tabs
                value={activeTab}
                onValueChange={(val) => {
                  if (val === "transactions" || val === "payouts") {
                    setActiveTab(val);
                  }
                }}
                className="w-full"
              >
                <div className="flex flex-col gap-3 border-b border-nk-border bg-[#FAF8F4] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <TabsList className="h-auto w-fit rounded-lg border border-nk-border bg-nk-surface p-1">
                    <TabsTrigger
                      value="transactions"
                      className="rounded-md px-3.5 py-1.5 text-xs font-medium text-nk-text-muted data-[state=active]:bg-nk-accent data-[state=active]:text-nk-text-inverse"
                    >
                      {t("tabTransactions")}
                    </TabsTrigger>
                    <TabsTrigger
                      value="payouts"
                      className="rounded-md px-3.5 py-1.5 text-xs font-medium text-nk-text-muted tabular-nums data-[state=active]:bg-nk-accent data-[state=active]:text-nk-text-inverse"
                    >
                      {t("tabPayouts", { count: data?.payouts?.length || 0 })}
                    </TabsTrigger>
                  </TabsList>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRefresh}
                    disabled={isRefreshing}
                    className="w-fit"
                  >
                    <RefreshCw
                      className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"}
                      aria-hidden="true"
                    />
                    {t("refreshBtn")}
                  </Button>
                </div>

                {/* TAB 1: BALANCE MUTATION LEDGER */}
                {activeTab === "transactions" && (
                  <>
                    {!data?.transactions || data.transactions.length === 0 ? (
                      <div className="px-6 py-14 text-center">
                        <Wallet
                          className="mx-auto size-8 text-nk-text-muted/60"
                          aria-hidden="true"
                        />
                        <p className="mt-3 text-sm font-medium text-nk-text">
                          {t("emptyTxTitle")}
                        </p>
                        <p className="mx-auto mt-1 max-w-sm text-xs text-nk-text-muted">
                          {t("emptyTxDesc")}
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="hidden overflow-x-auto md:block">
                          <Table>
                            <TableHeader>
                              <TableRow className="border-b border-nk-border bg-[#FAF8F4]/60 text-xs text-nk-text-muted hover:bg-transparent">
                                <TableHead className="px-5 py-3 font-medium">
                                  {t("colDate")}
                                </TableHead>
                                <TableHead className="px-4 py-3 font-medium">
                                  {t("colCategory")}
                                </TableHead>
                                <TableHead className="px-4 py-3 font-medium">
                                  {t("colDescription")}
                                </TableHead>
                                <TableHead className="px-4 py-3 font-medium">
                                  {t("colStatus")}
                                </TableHead>
                                <TableHead className="px-5 py-3 text-right font-medium">
                                  {t("colAmount")}
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {data.transactions.map((tx) => {
                                const isCredit =
                                  tx.type === "ESCROW_RELEASE" ||
                                  tx.type === "RENT_REFUND" ||
                                  tx.type === "DAMAGE_COMPENSATION";
                                const isHold = tx.type === "EARNING_HOLD";

                                return (
                                  <TableRow
                                    key={tx.id}
                                    className="border-b border-[#F1EFE9] transition-colors last:border-b-0 hover:bg-[#FAF8F4]/70"
                                  >
                                    <TableCell className="whitespace-nowrap px-5 py-3.5 text-xs text-nk-text-muted tabular-nums">
                                      {formatDateTime(tx.createdAt)}
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap px-4 py-3.5 text-xs font-medium text-nk-text">
                                      {getTypeLabel(tx.type)}
                                    </TableCell>
                                    <TableCell className="max-w-lg px-4 py-3.5 text-xs text-nk-text-muted">
                                      <p className="leading-relaxed text-nk-text">
                                        {tx.description}
                                      </p>
                                      {tx.payoutEligibleAt && tx.status === "PENDING" && (
                                        <p className="mt-0.5 text-[11px] font-medium text-[#8A6A1F] tabular-nums">
                                          {t("etaRelease", {
                                            date: formatDateTime(tx.payoutEligibleAt),
                                          })}
                                        </p>
                                      )}
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap px-4 py-3.5">
                                      {renderStatusBadge(tx.status, tx.type)}
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap px-5 py-3.5 text-right text-sm font-semibold tabular-nums">
                                      {isHold ? (
                                        <span className="inline-flex items-center justify-end gap-1 text-[#8A6A1F]">
                                          <Clock className="size-3.5" aria-hidden="true" />
                                          {formatIDR(tx.amount)}
                                        </span>
                                      ) : isCredit ? (
                                        <span className="inline-flex items-center justify-end gap-1 text-[#2F6B3C]">
                                          <ArrowDownLeft className="size-3.5" aria-hidden="true" />
                                          +{formatIDR(tx.amount)}
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center justify-end gap-1 text-nk-text">
                                          <ArrowUpRight className="size-3.5" aria-hidden="true" />
                                          -{formatIDR(tx.amount)}
                                        </span>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="divide-y divide-[#F1EFE9] md:hidden">
                          {data.transactions.map((tx) => {
                            const isCredit =
                              tx.type === "ESCROW_RELEASE" ||
                              tx.type === "RENT_REFUND" ||
                              tx.type === "DAMAGE_COMPENSATION";
                            const isHold = tx.type === "EARNING_HOLD";

                            return (
                              <article key={tx.id} className="space-y-2 px-4 py-4">
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <p className="text-xs font-semibold text-nk-text">
                                      {getTypeLabel(tx.type)}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-nk-text-muted tabular-nums">
                                      {formatDateTime(tx.createdAt)}
                                    </p>
                                  </div>
                                  <span
                                    className={`text-sm font-semibold tabular-nums ${
                                      isHold
                                        ? "text-[#8A6A1F]"
                                        : isCredit
                                          ? "text-[#2F6B3C]"
                                          : "text-nk-text"
                                    }`}
                                  >
                                    {isHold
                                      ? formatIDR(tx.amount)
                                      : `${isCredit ? "+" : "-"}${formatIDR(tx.amount)}`}
                                  </span>
                                </div>
                                <p className="text-xs leading-relaxed text-nk-text-muted">
                                  {tx.description}
                                </p>
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                  {renderStatusBadge(tx.status, tx.type)}
                                  {tx.payoutEligibleAt && tx.status === "PENDING" && (
                                    <span className="text-[11px] font-medium text-[#8A6A1F] tabular-nums">
                                      {t("etaRelease", {
                                        date: formatDateTime(tx.payoutEligibleAt),
                                      })}
                                    </span>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </>
                )}

                {/* TAB 2: PAYOUT HISTORY */}
                {activeTab === "payouts" && (
                  <>
                    {!data?.payouts || data.payouts.length === 0 ? (
                      <div className="px-6 py-14 text-center">
                        <Coins
                          className="mx-auto size-8 text-nk-text-muted/60"
                          aria-hidden="true"
                        />
                        <p className="mt-3 text-sm font-medium text-nk-text">
                          {t("emptyPayoutTitle")}
                        </p>
                        <p className="mx-auto mt-1 max-w-sm text-xs text-nk-text-muted">
                          {t("emptyPayoutDesc")}
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="hidden overflow-x-auto md:block">
                          <Table>
                            <TableHeader>
                              <TableRow className="border-b border-nk-border bg-[#FAF8F4]/60 text-xs text-nk-text-muted hover:bg-transparent">
                                <TableHead className="px-5 py-3 font-medium">
                                  {t("colRequestDate")}
                                </TableHead>
                                <TableHead className="px-4 py-3 font-medium">
                                  {t("colBankAccount")}
                                </TableHead>
                                <TableHead className="px-4 py-3 text-right font-medium">
                                  {t("colAmount")}
                                </TableHead>
                                <TableHead className="px-4 py-3 font-medium">
                                  {t("colStatus")}
                                </TableHead>
                                <TableHead className="px-5 py-3 font-medium">
                                  {t("colReference")}
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {data.payouts.map((p) => (
                                <TableRow
                                  key={p.id}
                                  className="border-b border-[#F1EFE9] transition-colors last:border-b-0 hover:bg-[#FAF8F4]/70"
                                >
                                  <TableCell className="whitespace-nowrap px-5 py-3.5 text-xs text-nk-text-muted tabular-nums">
                                    {formatDateTime(p.createdAt)}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap px-4 py-3.5 text-xs text-nk-text">
                                    <p className="font-semibold tabular-nums">
                                      {p.bankName} · {p.accountNumber}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-nk-text-muted">
                                      {t("accountHolderPrefix", { name: p.accountHolder })}
                                    </p>
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap px-4 py-3.5 text-right text-sm font-semibold text-nk-text tabular-nums">
                                    {formatIDR(p.amount)}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap px-4 py-3.5">
                                    {renderStatusBadge(p.status)}
                                  </TableCell>
                                  <TableCell className="px-5 py-3.5 text-xs text-nk-text-muted">
                                    {p.referenceNumber && (
                                      <p className="font-mono text-[11px] text-nk-text">
                                        {t("refPrefix", { ref: p.referenceNumber })}
                                      </p>
                                    )}
                                    {p.adminNote && (
                                      <p className="mt-0.5 text-[11px] text-nk-text-muted">
                                        {p.adminNote}
                                      </p>
                                    )}
                                    {!p.referenceNumber && !p.adminNote && (
                                      <span className="text-[11px] text-nk-text-muted">
                                        {t("awaitingAdmin")}
                                      </span>
                                    )}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="divide-y divide-[#F1EFE9] md:hidden">
                          {data.payouts.map((p) => (
                            <article key={p.id} className="space-y-2 px-4 py-4">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <p className="text-xs font-semibold text-nk-text tabular-nums">
                                    {p.bankName} · {p.accountNumber}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-nk-text-muted">
                                    {t("accountHolderPrefix", { name: p.accountHolder })}
                                  </p>
                                </div>
                                <span className="text-sm font-semibold text-nk-text tabular-nums">
                                  {formatIDR(p.amount)}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-nk-text-muted">
                                <span className="tabular-nums">{formatDateTime(p.createdAt)}</span>
                                {renderStatusBadge(p.status)}
                              </div>
                              {(p.referenceNumber || p.adminNote) ? (
                                <div className="rounded-lg border border-[#F1EFE9] bg-[#FAF8F4] px-3 py-2 text-[11px] text-nk-text-muted">
                                  {p.referenceNumber && (
                                    <p className="font-mono text-nk-text">
                                      {t("refPrefix", { ref: p.referenceNumber })}
                                    </p>
                                  )}
                                  {p.adminNote && <p className="mt-0.5">{p.adminNote}</p>}
                                </div>
                              ) : (
                                <p className="text-[11px] text-nk-text-muted">
                                  {t("awaitingAdmin")}
                                </p>
                              )}
                            </article>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
              </Tabs>
            </section>
          </>
        )}

        {/* PAYOUT MODAL */}
        <Dialog open={payoutModalOpen} onOpenChange={setPayoutModalOpen}>
          <DialogContent className="border border-nk-border bg-nk-surface p-6 sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg font-semibold tracking-tight text-nk-text">
                <Coins className="size-4 text-nk-accent" aria-hidden="true" />
                {t("modalTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs text-nk-text-muted">
                {t("modalMinNote")}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handlePayoutSubmit} className="mt-3 space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-[#E5E4DE] bg-[#FAF8F4] px-3.5 py-2.5 text-xs">
                <span className="text-nk-text-muted">{t("modalAvailable")}</span>
                <span className="font-semibold text-nk-text tabular-nums">
                  {formatIDR(activeBalance)}
                </span>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payout-amount" className="text-xs font-medium text-nk-text">
                  {t("fieldAmount")}
                </Label>
                <Input
                  id="payout-amount"
                  type="number"
                  min={MIN_WITHDRAWAL_AMOUNT}
                  max={activeBalance}
                  step={10000}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={t("placeholderAmount")}
                  className="h-9 border-nk-border bg-nk-surface text-sm tabular-nums focus-visible:ring-nk-accent"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.min(500_000, activeBalance)))}
                    className="rounded-full border border-nk-border bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-medium text-nk-text transition-colors hover:border-nk-accent/50 hover:bg-nk-warm"
                  >
                    {t("preset500k")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.min(1_000_000, activeBalance)))}
                    className="rounded-full border border-nk-border bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-medium text-nk-text transition-colors hover:border-nk-accent/50 hover:bg-nk-warm"
                  >
                    {t("preset1m")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmount(String(activeBalance))}
                    className="rounded-full border border-[#F3DFD7] bg-[#FDF8F6] px-2.5 py-1 text-[11px] font-medium text-[#9A4928] tabular-nums transition-colors hover:border-nk-accent"
                  >
                    {t("presetAll", { amount: formatIDR(activeBalance) })}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payout-bank" className="text-xs font-medium text-nk-text">
                  {t("fieldBank")}
                </Label>
                <Select
                  value={bankName}
                  onValueChange={(v) => setBankName(v ?? "BCA")}
                  items={BANK_OPTIONS.map((b) => ({ label: b.label, value: b.value }))}
                >
                  <SelectTrigger
                    id="payout-bank"
                    className="h-9 w-full border-nk-border bg-nk-surface"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BANK_OPTIONS.map((b) => (
                      <SelectItem key={b.value} value={b.value}>
                        {b.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payout-account-number" className="text-xs font-medium text-nk-text">
                  {t("fieldAccountNumber")}
                </Label>
                <Input
                  id="payout-account-number"
                  type="text"
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder={t("placeholderAccountNumber")}
                  className="h-9 border-nk-border bg-nk-surface text-sm tabular-nums focus-visible:ring-nk-accent"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payout-account-holder" className="text-xs font-medium text-nk-text">
                  {t("fieldAccountHolder")}
                </Label>
                <Input
                  id="payout-account-holder"
                  type="text"
                  required
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                  placeholder={t("placeholderAccountHolder")}
                  className="h-9 border-nk-border bg-nk-surface text-sm focus-visible:ring-nk-accent"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPayoutModalOpen(false)}
                >
                  {t("cancel")}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                >
                  {isSubmitting && (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  )}
                  {t("submit")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardShell>
  );
}
