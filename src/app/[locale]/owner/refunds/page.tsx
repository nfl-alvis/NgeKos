"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale } from "next-intl";
import { AlertCircle, Eye, RefreshCw, Undo2 } from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge, type StatusColor } from "@/components/StatusBadge";
import {
  TerminationRejectDialog,
  TerminationReviewDialog,
  confirmTerminationApi,
} from "@/components/TerminationReviewDialogs";
import { DashboardFilterDropdown, DashboardSearchInput } from "@/components/dashboard/ListToolbar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import type { Booking } from "@/lib/data/types";
import { fetchOwnerBookings, needsOwnerTerminationReview } from "@/lib/owner-bookings";
import {
  computeOwnerRefundSummary,
  fetchOwnerRefunds,
  filterOwnerRefunds,
  filterOwnerTerminationBookings,
  type OwnerRefundItem,
  type OwnerRefundStatus,
} from "@/lib/owner-refunds";
import { cn, formatIDR } from "@/lib/utils";

type RefundsTab = "terminations" | "paymentRefunds";

const REFUND_STATUS_COLOR: Record<OwnerRefundStatus, StatusColor> = {
  PENDING: "yellow",
  APPROVED: "blue",
  PROCESSED: "green",
  REJECTED: "red",
  CANCELLED: "gray",
};

function refundStatusLabel(status: OwnerRefundStatus, isEn: boolean): string {
  switch (status) {
    case "PENDING":
      return isEn ? "Awaiting Admin" : "Menunggu Admin";
    case "APPROVED":
      return isEn ? "Approved (Disbursing)" : "Disetujui (Proses Cair)";
    case "PROCESSED":
      return isEn ? "Processed" : "Sudah Dicairkan";
    case "REJECTED":
      return isEn ? "Rejected" : "Ditolak";
    case "CANCELLED":
      return isEn ? "Cancelled" : "Dibatalkan";
  }
}

function terminationBadge(b: Booking, isEn: boolean) {
  if (b.terminationStatus === "REQUESTED") {
    return (
      <StatusBadge color="yellow">
        {b.terminationRequestedBy === "TENANT"
          ? isEn
            ? "Awaiting Your Review"
            : "Perlu Persetujuan Anda"
          : isEn
            ? "Awaiting Tenant"
            : "Menunggu Penyewa"}
      </StatusBadge>
    );
  }
  if (b.terminationStatus === "APPROVED") {
    return <StatusBadge color="green">{isEn ? "Approved" : "Disetujui"}</StatusBadge>;
  }
  if (b.terminationStatus === "REJECTED") {
    return <StatusBadge color="red">{isEn ? "Rejected" : "Ditolak"}</StatusBadge>;
  }
  return <StatusBadge color="gray">-</StatusBadge>;
}

function RefundsSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="grid grid-cols-2 divide-x divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface sm:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="space-y-2 p-5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-7 w-16" />
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    </div>
  );
}

export default function OwnerRefundsPage() {
  const locale = useLocale();
  const isEn = locale === "en";

  const [tab, setTab] = useState<RefundsTab>("terminations");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [refunds, setRefunds] = useState<OwnerRefundItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [termSearch, setTermSearch] = useState("");
  const [refundSearch, setRefundSearch] = useState("");
  const [refundStatusFilter, setRefundStatusFilter] = useState("all");

  const [termReviewTarget, setTermReviewTarget] = useState<Booking | null>(null);
  const [termRejectTarget, setTermRejectTarget] = useState<Booking | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [detailRefund, setDetailRefund] = useState<OwnerRefundItem | null>(null);

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      const [bookingList, refundList] = await Promise.all([
        fetchOwnerBookings(isEn, signal),
        fetchOwnerRefunds(signal),
      ]);
      return { bookingList, refundList };
    },
    [isEn]
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadAll()
      .then(({ bookingList, refundList }) => {
        setLoadError(false);
        setBookings(bookingList);
        setRefunds(refundList);
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal)
      .then(({ bookingList, refundList }) => {
        setLoadError(false);
        setBookings(bookingList);
        setRefunds(refundList);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [loadAll]);

  const summary = useMemo(
    () => computeOwnerRefundSummary(bookings, refunds),
    [bookings, refunds]
  );

  const allTerminationBookings = useMemo(
    () => filterOwnerTerminationBookings(bookings, ""),
    [bookings]
  );

  const terminationBookings = useMemo(
    () => filterOwnerTerminationBookings(bookings, termSearch),
    [bookings, termSearch]
  );

  const filteredRefunds = useMemo(
    () => filterOwnerRefunds(refunds, refundStatusFilter, refundSearch),
    [refunds, refundStatusFilter, refundSearch]
  );

  const refundFilterOptions = [
    { id: "all", label: isEn ? "All" : "Semua", count: refunds.length },
    {
      id: "PENDING",
      label: isEn ? "Awaiting Admin" : "Menunggu Admin",
      count: refunds.filter((r) => r.status === "PENDING").length,
    },
    {
      id: "APPROVED",
      label: isEn ? "Approved" : "Disetujui",
      count: refunds.filter((r) => r.status === "APPROVED").length,
    },
    {
      id: "PROCESSED",
      label: isEn ? "Processed" : "Sudah Dicairkan",
      count: refunds.filter((r) => r.status === "PROCESSED").length,
    },
    {
      id: "REJECTED",
      label: isEn ? "Rejected" : "Ditolak",
      count: refunds.filter((r) => r.status === "REJECTED").length,
    },
  ];

  const handleConfirmTermination = async (
    bookingId: string,
    action: "APPROVE" | "REJECT",
    rejectionReason?: string
  ) => {
    setActionLoadingId(bookingId);
    try {
      await confirmTerminationApi(bookingId, action, rejectionReason);
      toast.success(
        action === "APPROVE"
          ? isEn
            ? "Early termination approved and refund credited to tenant wallet."
            : "Penghentian sewa disetujui! Kamar kembali tersedia dan refund dikirim ke dompet penyewa."
          : isEn
            ? "Early termination request rejected."
            : "Permohonan berhenti sewa ditolak."
      );
      setTermReviewTarget(null);
      setTermRejectTarget(null);
      handleRefresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to process termination."
            : "Gagal memproses permohonan."
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <DashboardShell role="owner">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-nk-text">
              {isEn ? "Refunds & Early Lease Stop" : "Refund & Berhenti Sewa"}
            </h1>
            <p className="mt-1 text-sm text-nk-text-muted">
              {isEn
                ? "Review early termination settlements and monitor booking payment refund progress."
                : "Tinjau permohonan berhenti sewa dini serta pantau status pengembalian dana booking."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw className={cn("size-3.5", isRefreshing && "animate-spin")} aria-hidden="true" />
            {isEn ? "Refresh" : "Segarkan"}
          </Button>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {isEn ? "Unable to load refund & termination data." : "Gagal memuat data refund & berhenti sewa."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRefresh}>
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <RefundsSkeleton />
        ) : (
          <>
            <section
              aria-label={isEn ? "Refund and termination metrics" : "Ringkasan refund dan berhenti sewa"}
              className="grid grid-cols-2 divide-x divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:grid-cols-4 sm:divide-y-0"
            >
              <div className="p-5">
                <p className="text-xs font-medium text-[#8A6A1F]">
                  {isEn ? "Needs Your Decision" : "Perlu Persetujuan"}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-[#8A6A1F] tabular-nums">
                  {summary.pendingTerminationReviews}
                </p>
                <p className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Early stop requests" : "Berhenti sewa menunggu"}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-[#2F6B3C]">
                  {isEn ? "Approved Stops" : "Berhenti Disetujui"}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-[#2F6B3C] tabular-nums">
                  {summary.approvedTerminations}
                </p>
                <p className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Room vacated & settled" : "Kamar kosong & cair"}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-[#33517C]">
                  {isEn ? "Active Payment Refunds" : "Refund Pembayaran Aktif"}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-[#33517C] tabular-nums">
                  {summary.pendingPaymentRefunds}
                </p>
                <p className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Handled by Admin" : "Ditinjau oleh Admin"}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-nk-text-muted">
                  {isEn ? "Total Refunded" : "Total Dana Refund"}
                </p>
                <p className="mt-2 text-xl font-semibold tracking-tight text-nk-text tabular-nums sm:text-2xl">
                  {formatIDR(summary.totalSettledAmount)}
                </p>
                <p className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Wallet + processed refunds" : "Prorata & pencairan"}
                </p>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
              <div className="flex flex-col gap-3 border-b border-[#F1EFE9] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <Tabs value={tab} onValueChange={(v) => setTab(v as RefundsTab)}>
                  <TabsList className="h-9 bg-[#F4F3EF]">
                    <TabsTrigger value="terminations" className="text-xs">
                      {isEn ? "Early Lease Stop" : "Berhenti Sewa Dini"} ({allTerminationBookings.length})
                    </TabsTrigger>
                    <TabsTrigger value="paymentRefunds" className="text-xs">
                      {isEn ? "Payment Refunds" : "Refund Pembayaran"} ({refunds.length})
                    </TabsTrigger>
                  </TabsList>
                </Tabs>

                {tab === "terminations" ? (
                  <DashboardSearchInput
                    value={termSearch}
                    onChange={setTermSearch}
                    placeholder={isEn ? "Search tenant, code, room..." : "Cari penyewa, kode booking, kamar..."}
                    className="w-full sm:w-72"
                  />
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <DashboardSearchInput
                      value={refundSearch}
                      onChange={setRefundSearch}
                      placeholder={isEn ? "Search booking code, tenant..." : "Cari kode booking, penyewa..."}
                      className="w-full sm:w-64"
                    />
                    <DashboardFilterDropdown
                      options={refundFilterOptions}
                      value={refundStatusFilter}
                      onChange={setRefundStatusFilter}
                      ariaLabel={isEn ? "Filter refund status" : "Filter status refund"}
                    />
                  </div>
                )}
              </div>

              {tab === "terminations" ? (
                terminationBookings.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                    <div className="flex size-11 items-center justify-center rounded-full border border-[#E5E4DE] bg-[#FAF9F7] text-nk-text-muted">
                      <Undo2 className="size-5" aria-hidden="true" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-nk-text">
                      {termSearch
                        ? isEn
                          ? "No early termination requests match your search"
                          : "Tidak ada pengajuan berhenti sewa sesuai pencarian ini"
                        : isEn
                          ? "No early termination history yet"
                          : "Belum ada pengajuan berhenti sewa"}
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-nk-text-muted">
                      {termSearch
                        ? isEn
                          ? "Try clearing the search query to see all early stop records."
                          : "Coba hapus kata kunci pencarian untuk melihat semua data."
                        : isEn
                          ? "When you or a resident initiates an early lease stop, prorated calculations and approvals appear here."
                          : "Permohonan berhenti kos dini beserta perhitungan prorata dan riwayat keputusannya akan muncul di sini."}
                    </p>
                    {termSearch && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setTermSearch("")}
                        className="mt-4"
                      >
                        {isEn ? "Reset Search" : "Reset Pencarian"}
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="hidden overflow-x-auto lg:block">
                      <Table className="w-full text-sm">
                        <TableHeader>
                          <TableRow className="border-b border-[#F1EFE9] bg-[#FAF9F7]/60 text-left text-xs text-nk-text-muted">
                            <TableHead className="px-5 py-3 font-medium">
                              {isEn ? "Resident & Code" : "Penyewa & Kode"}
                            </TableHead>
                            <TableHead className="px-4 py-3 font-medium">
                              {isEn ? "Property & Room" : "Properti & Kamar"}
                            </TableHead>
                            <TableHead className="px-4 py-3 font-medium">
                              {isEn ? "Reason" : "Alasan"}
                            </TableHead>
                            <TableHead className="px-4 py-3 font-medium">
                              {isEn ? "Refund Estimate" : "Nominal Refund"}
                            </TableHead>
                            <TableHead className="px-4 py-3 font-medium">
                              {isEn ? "Status" : "Status"}
                            </TableHead>
                            <TableHead className="px-5 py-3 text-right font-medium">
                              {isEn ? "Action" : "Aksi"}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {terminationBookings.map((b) => (
                            <TableRow key={b.id} className="border-b border-[#F1EFE9] last:border-0">
                              <TableCell className="px-5 py-3.5 align-top">
                                <p className="font-medium text-nk-text">{b.applicantName}</p>
                                <p className="mt-0.5 font-mono text-xs text-nk-text-muted">
                                  #{b.code || b.id} ·{" "}
                                  {b.terminationRequestedBy === "TENANT"
                                    ? isEn
                                      ? "By Tenant"
                                      : "Oleh Penyewa"
                                    : isEn
                                      ? "By Owner"
                                      : "Oleh Pemilik"}
                                </p>
                              </TableCell>
                              <TableCell className="px-4 py-3.5 align-top text-xs">
                                <p className="font-medium text-nk-text">{b.propertyName}</p>
                                <p className="mt-0.5 text-nk-text-muted">{b.roomNumber}</p>
                              </TableCell>
                              <TableCell className="max-w-xs px-4 py-3.5 align-top text-xs text-nk-text-muted">
                                <p className="line-clamp-2">{b.terminationReason || "-"}</p>
                              </TableCell>
                              <TableCell className="px-4 py-3.5 align-top text-sm font-semibold tabular-nums text-[#2F6B3C]">
                                {formatIDR(b.terminationRefundAmount || 0)}
                              </TableCell>
                              <TableCell className="px-4 py-3.5 align-top">
                                {terminationBadge(b, isEn)}
                              </TableCell>
                              <TableCell className="px-5 py-3.5 text-right align-top">
                                {needsOwnerTerminationReview(b) ? (
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    onClick={() => setTermReviewTarget(b)}
                                    className="whitespace-nowrap"
                                  >
                                    {isEn ? "Review Stop Req." : "Tinjau Berhenti Sewa"}
                                  </Button>
                                ) : (
                                  <span className="text-xs text-nk-text-muted">-</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    <div className="divide-y divide-[#F1EFE9] lg:hidden">
                      {terminationBookings.map((b) => (
                        <article key={b.id} className="space-y-2.5 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-nk-text">{b.applicantName}</p>
                              <p className="font-mono text-xs text-nk-text-muted">
                                #{b.code || b.id} · {b.propertyName} ({b.roomNumber})
                              </p>
                            </div>
                            {terminationBadge(b, isEn)}
                          </div>
                          <p className="text-xs text-nk-text-muted">{b.terminationReason || "-"}</p>
                          <p className="text-sm font-semibold tabular-nums text-[#2F6B3C]">
                            {formatIDR(b.terminationRefundAmount || 0)}
                          </p>
                          {needsOwnerTerminationReview(b) && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setTermReviewTarget(b)}
                              className="w-full"
                            >
                              {isEn ? "Review Stop Req." : "Tinjau Berhenti Sewa"}
                            </Button>
                          )}
                        </article>
                      ))}
                    </div>
                  </>
                )
              ) : filteredRefunds.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <div className="flex size-11 items-center justify-center rounded-full border border-[#E5E4DE] bg-[#FAF9F7] text-nk-text-muted">
                    <Undo2 className="size-5" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-nk-text">
                    {refundSearch || refundStatusFilter !== "all"
                      ? isEn
                        ? "No payment refunds match your filter"
                        : "Tidak ada pengajuan refund sesuai filter ini"
                      : isEn
                        ? "No payment refund requests"
                        : "Belum ada pengajuan refund pembayaran"}
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-nk-text-muted">
                    {refundSearch || refundStatusFilter !== "all"
                      ? isEn
                        ? "Try clearing the search query or selecting all statuses."
                        : "Coba hapus kata kunci atau pilih semua status."
                      : isEn
                        ? "Booking payment refund requests submitted for your properties will appear here for monitoring."
                        : "Pengajuan pengembalian dana booking yang diajukan penyewa pada kos Anda akan muncul di sini."}
                  </p>
                  {(refundSearch || refundStatusFilter !== "all") && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRefundSearch("");
                        setRefundStatusFilter("all");
                      }}
                      className="mt-4"
                    >
                      {isEn ? "Reset Filters" : "Reset Filter"}
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto lg:block">
                    <Table className="w-full text-sm">
                      <TableHeader>
                        <TableRow className="border-b border-[#F1EFE9] bg-[#FAF9F7]/60 text-left text-xs text-nk-text-muted">
                          <TableHead className="px-5 py-3 font-medium">
                            {isEn ? "Booking & Resident" : "Booking & Penyewa"}
                          </TableHead>
                          <TableHead className="px-4 py-3 font-medium">
                            {isEn ? "Property" : "Properti"}
                          </TableHead>
                          <TableHead className="px-4 py-3 font-medium">
                            {isEn ? "Amount" : "Nominal"}
                          </TableHead>
                          <TableHead className="px-4 py-3 font-medium">
                            {isEn ? "Reason" : "Alasan"}
                          </TableHead>
                          <TableHead className="px-4 py-3 font-medium">
                            {isEn ? "Status" : "Status"}
                          </TableHead>
                          <TableHead className="px-5 py-3 text-right font-medium">
                            {isEn ? "Action" : "Aksi"}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredRefunds.map((item) => (
                          <TableRow key={item.id} className="border-b border-[#F1EFE9] last:border-0">
                            <TableCell className="px-5 py-3.5 align-top">
                              <p className="font-medium text-nk-text">{item.user}</p>
                              <p className="mt-0.5 font-mono text-xs text-nk-text-muted">
                                #{item.bookingId}
                              </p>
                            </TableCell>
                            <TableCell className="px-4 py-3.5 align-top text-xs text-nk-text">
                              {item.propertyName}
                            </TableCell>
                            <TableCell className="px-4 py-3.5 align-top font-semibold tabular-nums text-nk-text">
                              {formatIDR(item.amount)}
                            </TableCell>
                            <TableCell className="max-w-xs px-4 py-3.5 align-top text-xs text-nk-text-muted">
                              <p className="line-clamp-2">{item.reason}</p>
                            </TableCell>
                            <TableCell className="px-4 py-3.5 align-top">
                              <StatusBadge color={REFUND_STATUS_COLOR[item.status]}>
                                {refundStatusLabel(item.status, isEn)}
                              </StatusBadge>
                            </TableCell>
                            <TableCell className="px-5 py-3.5 text-right align-top">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setDetailRefund(item)}
                              >
                                <Eye className="size-3.5" aria-hidden="true" />
                                {isEn ? "Detail" : "Detail"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="divide-y divide-[#F1EFE9] lg:hidden">
                    {filteredRefunds.map((item) => (
                      <article key={item.id} className="space-y-2.5 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-nk-text">{item.user}</p>
                            <p className="font-mono text-xs text-nk-text-muted">
                              #{item.bookingId} · {item.propertyName}
                            </p>
                          </div>
                          <StatusBadge color={REFUND_STATUS_COLOR[item.status]}>
                            {refundStatusLabel(item.status, isEn)}
                          </StatusBadge>
                        </div>
                        <p className="text-sm font-semibold tabular-nums text-nk-text">
                          {formatIDR(item.amount)}
                        </p>
                        <p className="line-clamp-2 text-xs text-nk-text-muted">{item.reason}</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setDetailRefund(item)}
                          className="w-full"
                        >
                          {isEn ? "View Detail" : "Lihat Detail"}
                        </Button>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>

      {/* Shared Early Termination Dialogs */}
      {termReviewTarget && (
        <TerminationReviewDialog
          open
          onOpenChange={(o) => !o && setTermReviewTarget(null)}
          isEn={isEn}
          rolePerspective="owner"
          subtitle={`${termReviewTarget.applicantName} · ${termReviewTarget.propertyName} (${termReviewTarget.roomNumber}) · #${termReviewTarget.code || termReviewTarget.id}`}
          reason={termReviewTarget.terminationReason}
          refundAmount={termReviewTarget.terminationRefundAmount}
          isLoading={actionLoadingId === termReviewTarget.id}
          onApprove={() => handleConfirmTermination(termReviewTarget.id, "APPROVE")}
          onOpenReject={() => {
            const target = termReviewTarget;
            setTermReviewTarget(null);
            setTermRejectTarget(target);
          }}
        />
      )}

      {termRejectTarget && (
        <TerminationRejectDialog
          open
          onOpenChange={(o) => !o && setTermRejectTarget(null)}
          isEn={isEn}
          subtitle={`${termRejectTarget.applicantName} · #${termRejectTarget.code || termRejectTarget.id}`}
          placeholder={
            isEn
              ? "e.g. Minimum 14 days prior notice is required per contract."
              : "Contoh: Sesuai kesepakatan kontrak, pemberitahuan minimal 14 hari sebelumnya."
          }
          isLoading={actionLoadingId === termRejectTarget.id}
          onConfirm={(reason) => handleConfirmTermination(termRejectTarget.id, "REJECT", reason)}
        />
      )}

      {/* Payment Refund Read-Only Detail */}
      <Dialog open={detailRefund !== null} onOpenChange={(o) => !o && setDetailRefund(null)}>
        <DialogContent className="max-w-md">
          {detailRefund && (
            <>
              <DialogHeader>
                <DialogTitle>{isEn ? "Payment Refund Detail" : "Detail Pengajuan Refund"}</DialogTitle>
                <DialogDescription className="font-mono text-xs">
                  #{detailRefund.bookingId} · {detailRefund.propertyName}
                </DialogDescription>
              </DialogHeader>
              <dl className="mt-2 grid grid-cols-2 gap-y-2 text-xs">
                <dt className="text-nk-text-muted">{isEn ? "Applicant" : "Pemohon"}</dt>
                <dd className="text-right font-medium text-nk-text">{detailRefund.user}</dd>
                <dt className="text-nk-text-muted">{isEn ? "Email" : "Email"}</dt>
                <dd className="truncate text-right text-nk-text">{detailRefund.userEmail || "-"}</dd>
                <dt className="text-nk-text-muted">{isEn ? "Amount" : "Nominal"}</dt>
                <dd className="text-right font-semibold tabular-nums text-nk-text">
                  {formatIDR(detailRefund.amount)}
                </dd>
                <dt className="text-nk-text-muted">{isEn ? "Status" : "Status"}</dt>
                <dd className="text-right">
                  <StatusBadge color={REFUND_STATUS_COLOR[detailRefund.status]}>
                    {refundStatusLabel(detailRefund.status, isEn)}
                  </StatusBadge>
                </dd>
              </dl>
              <div className="mt-3 space-y-2 rounded-lg border border-[#E5E4DE] bg-[#FAF9F7] p-3 text-xs">
                <p className="font-medium text-nk-text">{isEn ? "Reason" : "Alasan Pengajuan"}</p>
                <p className="text-nk-text-muted">{detailRefund.reason}</p>
                {detailRefund.adminNote && (
                  <p className="border-t border-[#E5E4DE] pt-2 text-nk-text-muted">
                    <span className="font-medium text-nk-text">{isEn ? "Admin Note:" : "Catatan Admin:"}</span>{" "}
                    {detailRefund.adminNote}
                  </p>
                )}
                {detailRefund.rejectionReason && (
                  <p className="border-t border-[#E5E4DE] pt-2 text-[#9C3B32]">
                    <span className="font-medium">{isEn ? "Rejection Reason:" : "Alasan Penolakan:"}</span>{" "}
                    {detailRefund.rejectionReason}
                  </p>
                )}
              </div>
              <p className="mt-2 text-xs text-nk-text-muted">
                {isEn
                  ? "Payment refund verification and manual disbursement are processed by the platform Admin team."
                  : "Verifikasi dan pencairan pengembalian dana transaksi ditangani oleh tim Admin platform."}
              </p>
              <DialogFooter className="mt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => setDetailRefund(null)}>
                  {isEn ? "Close" : "Tutup"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
