"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale } from "next-intl";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  RefreshCw,
  Wrench,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge, type StatusColor } from "@/components/StatusBadge";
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
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import {
  computeComplaintSummary,
  fetchOwnerComplaints,
  filterOwnerComplaints,
  getAllowedComplaintTransitions,
  updateOwnerComplaintStatus,
  type OwnerComplaintCategory,
  type OwnerComplaintFilter,
  type OwnerComplaintItem,
  type OwnerComplaintStatus,
} from "@/lib/owner-complaints";
import { cn } from "@/lib/utils";

const STATUS_BADGE_COLOR: Record<OwnerComplaintStatus, StatusColor> = {
  OPEN: "yellow",
  ACKNOWLEDGED: "blue",
  IN_PROGRESS: "yellow",
  RESOLVED: "green",
  CLOSED: "gray",
};

function statusLabel(status: OwnerComplaintStatus, isEn: boolean): string {
  switch (status) {
    case "OPEN":
      return isEn ? "New" : "Baru Masuk";
    case "ACKNOWLEDGED":
      return isEn ? "Acknowledged" : "Diterima";
    case "IN_PROGRESS":
      return isEn ? "In Progress" : "Diproses";
    case "RESOLVED":
      return isEn ? "Resolved" : "Selesai";
    case "CLOSED":
      return isEn ? "Closed" : "Ditutup";
  }
}

function transitionActionLabel(
  current: OwnerComplaintStatus,
  next: OwnerComplaintStatus,
  isEn: boolean
): string {
  switch (next) {
    case "ACKNOWLEDGED":
      return isEn ? "Acknowledge" : "Tandai Diterima";
    case "IN_PROGRESS":
      if (current === "RESOLVED") return isEn ? "Reopen Work" : "Kerjakan Ulang";
      return isEn ? "Start Working" : "Mulai Kerjakan";
    case "RESOLVED":
      return isEn ? "Mark Resolved" : "Tandai Selesai";
    case "CLOSED":
      return isEn ? "Close Ticket" : "Tutup Laporan";
    default:
      return next;
  }
}

function categoryLabel(category: OwnerComplaintCategory, isEn: boolean): string {
  switch (category) {
    case "FACILITY":
      return isEn ? "Facility" : "Fasilitas";
    case "CLEANLINESS":
      return isEn ? "Cleanliness" : "Kebersihan";
    case "SECURITY":
      return isEn ? "Security" : "Keamanan";
    case "PAYMENT":
      return isEn ? "Payment" : "Pembayaran";
    default:
      return isEn ? "Other" : "Lainnya";
  }
}

function formatShortDate(iso: string, isEn: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString(isEn ? "en-GB" : "id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ComplaintsSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="grid grid-cols-2 divide-x divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface sm:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="space-y-2 p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-12" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}

export default function OwnerComplaintsPage() {
  const locale = useLocale();
  const isEn = locale === "en";

  const [items, setItems] = useState<OwnerComplaintItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [filter, setFilter] = useState<OwnerComplaintFilter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<OwnerComplaintItem | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [submittingStatus, setSubmittingStatus] = useState<OwnerComplaintStatus | null>(null);

  const loadData = useCallback((silent = false) => {
    if (!silent) setIsRefreshing(true);
    fetchOwnerComplaints()
      .then((list) => {
        setLoadError(false);
        setItems(list);
      })
      .catch(() => setLoadError(true))
      .finally(() => {
        setIsLoading(false);
        setIsRefreshing(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnerComplaints(controller.signal)
      .then((list) => {
        setLoadError(false);
        setItems(list);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const summary = useMemo(() => computeComplaintSummary(items), [items]);
  const filtered = useMemo(
    () => filterOwnerComplaints(items, filter, search),
    [items, filter, search]
  );

  const filterOptions: { id: OwnerComplaintFilter; label: string; count: number }[] = [
    { id: "all", label: isEn ? "All" : "Semua", count: summary.total },
    { id: "open", label: isEn ? "New" : "Baru Masuk", count: summary.open },
    { id: "processing", label: isEn ? "In Progress" : "Dalam Proses", count: summary.processing },
    { id: "resolved", label: isEn ? "Resolved / Closed" : "Selesai", count: summary.resolved },
  ];

  const openDetail = (complaint: OwnerComplaintItem) => {
    setSelected(complaint);
    setNoteInput(complaint.ownerNote || "");
  };

  const handleTransition = async (nextStatus: OwnerComplaintStatus) => {
    if (!selected || submittingStatus) return;
    setSubmittingStatus(nextStatus);
    try {
      const updated = await updateOwnerComplaintStatus(selected.id, nextStatus, noteInput);
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      setSelected(updated);
      toast.success(
        isEn
          ? `Ticket ${updated.code} updated to ${statusLabel(updated.status, true)}.`
          : `Status keluhan ${updated.code} diperbarui menjadi ${statusLabel(updated.status, false)}.`
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to update complaint."
            : "Gagal memperbarui keluhan."
      );
    } finally {
      setSubmittingStatus(null);
    }
  };

  const allowedNextStatuses = selected ? getAllowedComplaintTransitions(selected.status) : [];

  return (
    <DashboardShell role="owner">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-nk-text">
              {isEn ? "Complaints & Maintenance" : "Keluhan & Maintenance"}
            </h1>
            <p className="mt-1 text-sm text-nk-text-muted">
              {isEn
                ? "Respond to tenant facility reports, schedule maintenance, and track resolution progress."
                : "Pantau laporan kerusakan kamar, tindak lanjuti perbaikan, dan informasikan progres ke penghuni."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadData(false)}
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
              {isEn ? "Unable to load complaint reports." : "Gagal memuat daftar keluhan penghuni."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => loadData(false)}>
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <ComplaintsSkeleton />
        ) : (
          <>
            <section
              aria-label={isEn ? "Complaint status summary" : "Ringkasan status keluhan"}
              className="grid grid-cols-2 divide-x divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:grid-cols-4 sm:divide-y-0"
            >
              <button
                type="button"
                onClick={() => setFilter("all")}
                aria-pressed={filter === "all"}
                className={cn(
                  "flex flex-col items-start p-5 text-left transition-colors cursor-pointer",
                  filter === "all" ? "bg-[#FDF8F6]" : "hover:bg-nk-warm/30"
                )}
              >
                <span className="text-xs font-medium text-nk-text-muted">
                  {isEn ? "Total Reports" : "Semua Laporan"}
                </span>
                <span className="mt-2 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                  {summary.total}
                </span>
                <span className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Across all properties" : "Semua properti kos"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFilter("open")}
                aria-pressed={filter === "open"}
                className={cn(
                  "flex flex-col items-start p-5 text-left transition-colors cursor-pointer",
                  filter === "open" ? "bg-[#FBF3DC]/70" : "hover:bg-nk-warm/30"
                )}
              >
                <span className="text-xs font-medium text-[#8A6A1F]">
                  {isEn ? "Awaiting Response" : "Baru Masuk"}
                </span>
                <span className="mt-2 text-2xl font-semibold tracking-tight text-[#8A6A1F] tabular-nums">
                  {summary.open}
                </span>
                <span className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Needs acknowledgement" : "Perlu ditanggapi"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFilter("processing")}
                aria-pressed={filter === "processing"}
                className={cn(
                  "flex flex-col items-start p-5 text-left transition-colors cursor-pointer",
                  filter === "processing" ? "bg-[#EFF4FA]" : "hover:bg-nk-warm/30"
                )}
              >
                <span className="text-xs font-medium text-[#33517C]">
                  {isEn ? "In Progress" : "Dalam Proses"}
                </span>
                <span className="mt-2 text-2xl font-semibold tracking-tight text-[#33517C] tabular-nums">
                  {summary.processing}
                </span>
                <span className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Scheduled / repairing" : "Diterima / diperbaiki"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFilter("resolved")}
                aria-pressed={filter === "resolved"}
                className={cn(
                  "flex flex-col items-start p-5 text-left transition-colors cursor-pointer",
                  filter === "resolved" ? "bg-[#EEF5EF]" : "hover:bg-nk-warm/30"
                )}
              >
                <span className="text-xs font-medium text-[#2F6B3C]">
                  {isEn ? "Resolved" : "Selesai"}
                </span>
                <span className="mt-2 text-2xl font-semibold tracking-tight text-[#2F6B3C] tabular-nums">
                  {summary.resolved}
                </span>
                <span className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Fixed or closed" : "Rampung / ditutup"}
                </span>
              </button>
            </section>

            <section className="overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
              <div className="flex flex-col gap-3 border-b border-[#F1EFE9] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-nk-text">
                    {isEn ? "Tenant Issue Queue" : "Daftar Laporan Penghuni"}
                  </h2>
                  <p className="mt-0.5 text-xs text-nk-text-muted tabular-nums">
                    {isEn
                      ? `Showing ${filtered.length} of ${items.length} tickets`
                      : `Menampilkan ${filtered.length} dari ${items.length} laporan`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <DashboardSearchInput
                    value={search}
                    onChange={setSearch}
                    placeholder={
                      isEn
                        ? "Search ticket code, room, tenant..."
                        : "Cari kode, judul, kamar, penyewa..."
                    }
                    className="w-full sm:w-72"
                  />
                  <DashboardFilterDropdown
                    options={filterOptions}
                    value={filter}
                    onChange={setFilter}
                    ariaLabel={isEn ? "Filter complaint status" : "Filter status keluhan"}
                  />
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <div className="flex size-11 items-center justify-center rounded-full border border-[#E5E4DE] bg-[#FAF9F7] text-nk-text-muted">
                    <ClipboardList className="size-5" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-nk-text">
                    {search || filter !== "all"
                      ? isEn
                        ? "No complaints match this filter"
                        : "Tidak ada keluhan sesuai pencarian ini"
                      : isEn
                        ? "No maintenance complaints yet"
                        : "Belum ada keluhan atau laporan maintenance"}
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-nk-text-muted">
                    {search || filter !== "all"
                      ? isEn
                        ? "Try clearing the search query or switching status filter."
                        : "Coba hapus kata kunci atau pilih kategori status lain."
                      : isEn
                        ? "When active residents submit room issues from their portal, tickets will appear here."
                        : "Jika penghuni kos melaporkan kendala kamar atau fasilitas, tiket perbaikannya akan muncul di sini."}
                  </p>
                  {(search || filter !== "all") && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearch("");
                        setFilter("all");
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
                            {isEn ? "Ticket & Issue" : "Kode & Keluhan"}
                          </TableHead>
                          <TableHead className="px-4 py-3 font-medium">
                            {isEn ? "Property & Room" : "Properti & Kamar"}
                          </TableHead>
                          <TableHead className="px-4 py-3 font-medium">
                            {isEn ? "Resident" : "Penghuni"}
                          </TableHead>
                          <TableHead className="px-4 py-3 font-medium">
                            {isEn ? "Status" : "Status"}
                          </TableHead>
                          <TableHead className="px-4 py-3 font-medium">
                            {isEn ? "Reported" : "Dilaporkan"}
                          </TableHead>
                          <TableHead className="px-5 py-3 text-right font-medium">
                            {isEn ? "Action" : "Aksi"}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filtered.map((item) => (
                          <TableRow key={item.id} className="border-b border-[#F1EFE9] last:border-0">
                            <TableCell className="max-w-xs px-5 py-3.5 align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-medium text-nk-text-muted">
                                  {item.code}
                                </span>
                                <span className="rounded bg-[#F4F3EF] px-1.5 py-0.5 text-xs font-medium text-nk-text">
                                  {categoryLabel(item.category, isEn)}
                                </span>
                              </div>
                              <p className="mt-1 font-medium text-nk-text">{item.title}</p>
                            </TableCell>
                            <TableCell className="px-4 py-3.5 align-top text-xs">
                              <p className="font-medium text-nk-text">{item.property?.name || "-"}</p>
                              <p className="mt-0.5 text-nk-text-muted">
                                {item.agreement?.roomUnit?.number
                                  ? isEn
                                    ? `Room ${item.agreement.roomUnit.number}`
                                    : `Kamar ${item.agreement.roomUnit.number}`
                                  : "-"}
                              </p>
                            </TableCell>
                            <TableCell className="px-4 py-3.5 align-top text-xs">
                              <p className="font-medium text-nk-text">{item.tenant?.fullName || "-"}</p>
                              {item.tenant?.phone && (
                                <p className="mt-0.5 tabular-nums text-nk-text-muted">{item.tenant.phone}</p>
                              )}
                            </TableCell>
                            <TableCell className="px-4 py-3.5 align-top">
                              <StatusBadge color={STATUS_BADGE_COLOR[item.status]}>
                                {statusLabel(item.status, isEn)}
                              </StatusBadge>
                            </TableCell>
                            <TableCell className="px-4 py-3.5 align-top text-xs tabular-nums text-nk-text-muted">
                              {formatShortDate(item.createdAt, isEn)}
                            </TableCell>
                            <TableCell className="px-5 py-3.5 text-right align-top">
                              <Button
                                type="button"
                                variant={item.status === "OPEN" ? "primary" : "outline"}
                                size="sm"
                                onClick={() => openDetail(item)}
                              >
                                {item.status === "CLOSED"
                                  ? isEn
                                    ? "View History"
                                    : "Lihat Riwayat"
                                  : isEn
                                    ? "Manage Ticket"
                                    : "Tindak Lanjuti"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="divide-y divide-[#F1EFE9] lg:hidden">
                    {filtered.map((item) => (
                      <article key={item.id} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs text-nk-text-muted">{item.code}</span>
                              <span className="rounded bg-[#F4F3EF] px-1.5 py-0.5 text-xs font-medium text-nk-text">
                                {categoryLabel(item.category, isEn)}
                              </span>
                            </div>
                            <h3 className="mt-1 text-sm font-semibold text-nk-text">{item.title}</h3>
                            <p className="mt-0.5 text-xs text-nk-text-muted">
                              {item.property?.name || "-"} ·{" "}
                              {item.agreement?.roomUnit?.number
                                ? isEn
                                  ? `Room ${item.agreement.roomUnit.number}`
                                  : `Kamar ${item.agreement.roomUnit.number}`
                                : "-"}
                            </p>
                          </div>
                          <StatusBadge color={STATUS_BADGE_COLOR[item.status]} className="shrink-0">
                            {statusLabel(item.status, isEn)}
                          </StatusBadge>
                        </div>

                        <p className="line-clamp-2 text-xs text-nk-text-muted">{item.description}</p>

                        <div className="flex items-center justify-between text-xs text-nk-text-muted">
                          <span>{item.tenant?.fullName || "-"}</span>
                          <span className="tabular-nums">{formatShortDate(item.createdAt, isEn)}</span>
                        </div>

                        <Button
                          type="button"
                          variant={item.status === "OPEN" ? "primary" : "outline"}
                          size="sm"
                          onClick={() => openDetail(item)}
                          className="w-full"
                        >
                          {item.status === "CLOSED"
                            ? isEn
                              ? "View History"
                              : "Lihat Riwayat"
                            : isEn
                              ? "Manage Ticket"
                              : "Tindak Lanjuti"}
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

      <Dialog open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  <span className="font-mono">{selected.code}</span> · {selected.property?.name || "-"}
                  {selected.agreement?.roomUnit?.number
                    ? ` (${isEn ? "Room" : "Kamar"} ${selected.agreement.roomUnit.number})`
                    : ""}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E4DE] bg-[#FAF9F7] px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="text-nk-text-muted">{isEn ? "Resident:" : "Pelapor:"} </span>
                    <span className="font-medium text-nk-text">{selected.tenant?.fullName || "-"}</span>
                    {selected.tenant?.phone && (
                      <span className="ml-1.5 tabular-nums text-nk-text-muted">({selected.tenant.phone})</span>
                    )}
                  </div>
                  <StatusBadge color={STATUS_BADGE_COLOR[selected.status]}>
                    {statusLabel(selected.status, isEn)}
                  </StatusBadge>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-medium text-nk-text">
                    {isEn ? "Issue Description" : "Detail Masalah"}
                  </p>
                  <p className="rounded-lg border border-[#E5E4DE] bg-nk-surface p-3 text-sm leading-relaxed text-nk-text">
                    {selected.description}
                  </p>
                </div>

                {selected.history && selected.history.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-nk-text">
                      {isEn ? "Status Timeline" : "Riwayat Penanganan"}
                    </p>
                    <ol className="space-y-2 rounded-lg border border-[#E5E4DE] bg-[#FAF9F7]/70 p-3 text-xs">
                      {selected.history.map((entry, idx) => (
                        <li key={entry.id ?? `${entry.status}-${idx}`} className="flex items-start gap-2.5">
                          <span className="mt-0.5 text-nk-text-muted">
                            {entry.status === "RESOLVED" || entry.status === "CLOSED" ? (
                              <CheckCircle2 className="size-3.5 text-[#2F6B3C]" aria-hidden="true" />
                            ) : entry.status === "IN_PROGRESS" ? (
                              <Wrench className="size-3.5 text-[#8A6A1F]" aria-hidden="true" />
                            ) : (
                              <Clock className="size-3.5 text-nk-text-muted" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-nk-text">
                                {statusLabel(entry.status, isEn)}
                              </span>
                              <span className="tabular-nums text-xs text-nk-text-muted">
                                {formatShortDate(entry.createdAt, isEn)}
                              </span>
                            </div>
                            {entry.note && <p className="mt-0.5 text-nk-text-muted">{entry.note}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {allowedNextStatuses.length > 0 && (
                  <div className="space-y-2 border-t border-[#F1EFE9] pt-3">
                    <Label htmlFor="owner-complaint-note" className="text-xs font-medium text-nk-text">
                      {isEn ? "Response / Technician Note (Optional)" : "Catatan Penanganan untuk Penghuni (Opsional)"}
                    </Label>
                    <Textarea
                      id="owner-complaint-note"
                      rows={3}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder={
                        isEn
                          ? "e.g. Technician will inspect the AC tomorrow at 10:00."
                          : "Contoh: Teknisi AC dijadwalkan datang besok pukul 10.00 WIB."
                      }
                      className="resize-none bg-nk-surface text-xs"
                    />
                  </div>
                )}
              </div>

              <DialogFooter className="mt-4 flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setSelected(null)}>
                  {isEn ? "Close" : "Tutup"}
                </Button>
                {allowedNextStatuses.map((nextStatus) => {
                  const isPrimary = nextStatus !== "CLOSED" || allowedNextStatuses.length === 1;
                  return (
                    <Button
                      key={nextStatus}
                      type="button"
                      variant={isPrimary ? "primary" : "outline"}
                      size="sm"
                      disabled={submittingStatus !== null}
                      onClick={() => handleTransition(nextStatus)}
                    >
                      {submittingStatus === nextStatus && (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      )}
                      {transitionActionLabel(selected.status, nextStatus, isEn)}
                    </Button>
                  );
                })}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
