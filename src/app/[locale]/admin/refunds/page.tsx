"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
  Undo2,
  XCircle,
} from "lucide-react";
import AdminPageShell, { useAdminToast } from "@/components/admin/AdminPageShell";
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
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatReviewDate } from "@/lib/adminReviewStore";
import { cn, formatIDR } from "@/lib/utils";

type RefundUiStatus = "diajukan" | "disetujui" | "ditolak" | "diproses" | "dibatalkan";
type RefundTab = "diajukan" | "disetujui" | "ditolak" | "diproses";

export interface RefundItem {
  id: string;
  bookingId: string;
  rawBookingId: string;
  bookingStatus: string;
  propertyName: string;
  propertySlug: string;
  user: string;
  userEmail: string;
  userId: string;
  userPhone: string | null;
  amount: number;
  reason: string;
  reasonId: string;
  reasonEn: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "PROCESSED" | "CANCELLED";
  uiStatus: RefundUiStatus;
  rejectionReason: string | null;
  adminNote: string | null;
  decidedAt: string | null;
  decidedBy: { id: string; name: string; email: string } | null;
  processedAt: string | null;
  requestedAt: string;
  createdAt: string;
  updatedAt: string;
  payment: {
    id: string;
    amount: number;
    method: string;
    reference: string | null;
    midtransOrderId: string | null;
    status: string;
  } | null;
}

interface RefundStats {
  pendingCount: number;
  openAmount: number;
  approvedCount: number;
  rejectedCount: number;
  processedCount: number;
}

const EMPTY_STATS: RefundStats = {
  pendingCount: 0,
  openAmount: 0,
  approvedCount: 0,
  rejectedCount: 0,
  processedCount: 0,
};

const STATUS_COLOR: Record<string, StatusColor> = {
  diajukan: "yellow",
  disetujui: "green",
  ditolak: "red",
  diproses: "blue",
  dibatalkan: "gray",
};

async function fetchRefundsSnapshot(): Promise<
  | { kind: "ok"; items: RefundItem[]; stats: RefundStats }
  | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/refunds?limit=100", {
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };
    const json = (await res.json()) as {
      data?: RefundItem[];
      meta?: { stats?: RefundStats };
    };
    return {
      kind: "ok",
      items: Array.isArray(json.data) ? json.data : [],
      stats: json.meta?.stats ?? EMPTY_STATS,
    };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminRefundsPage() {
  const t = useTranslations("admin.refunds");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();
  const { show } = useAdminToast();

  const [tab, setTab] = useState<RefundTab>("diajukan");
  const [search, setSearch] = useState("");
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
  const [stats, setStats] = useState<RefundStats>(EMPTY_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const [rejectingItem, setRejectingItem] = useState<RefundItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectError, setRejectError] = useState("");

  const [processingItem, setProcessingItem] = useState<RefundItem | null>(null);
  const [processNote, setProcessNote] = useState("");
  const [processError, setProcessError] = useState("");

  const [selectedItem, setSelectedItem] = useState<RefundItem | null>(null);

  const applyOutcome = useCallback(
    (
      outcome:
        | { kind: "ok"; items: RefundItem[]; stats: RefundStats }
        | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setRefunds(outcome.items);
        setStats(outcome.stats);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setRefunds([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadRefunds = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchRefundsSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  const refreshQuietly = useCallback(async () => {
    const outcome = await fetchRefundsSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchRefundsSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return refunds
      .filter((r) => r.uiStatus === tab)
      .filter((r) => {
        if (!q) return true;
        return [r.id, r.bookingId, r.user, r.userEmail, r.propertyName, r.reason]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [refunds, tab, search]);

  const statusLabel = (uiStatus: string) =>
    t(`st${uiStatus.charAt(0).toUpperCase()}${uiStatus.slice(1)}`);

  const handleApprove = async (r: RefundItem) => {
    setActionLoadingId(r.id);
    try {
      const res = await fetch(`/api/admin/refunds/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "APPROVED" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || ts("updateError"));
      }
      show(t("toastApproved", { id: r.bookingId || r.id }));
      await refreshQuietly();
    } catch (err) {
      show(err instanceof Error ? err.message : ts("updateError"), "error");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectingItem) return;
    const reasonTrimmed = rejectionReason.trim();
    if (reasonTrimmed.length < 3) {
      setRejectError(t("rejectReasonMin"));
      return;
    }

    setActionLoadingId(rejectingItem.id);
    setRejectError("");
    try {
      const res = await fetch(`/api/admin/refunds/${rejectingItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "REJECTED",
          reason: reasonTrimmed,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || ts("updateError"));
      }
      show(t("toastRejected", { id: rejectingItem.bookingId || rejectingItem.id }));
      setRejectingItem(null);
      setRejectionReason("");
      await refreshQuietly();
    } catch (err) {
      setRejectError(err instanceof Error ? err.message : ts("updateError"));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmProcess = async () => {
    if (!processingItem) return;
    setActionLoadingId(processingItem.id);
    setProcessError("");
    try {
      const res = await fetch(`/api/admin/refunds/${processingItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "PROCESSED",
          adminNote: processNote.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || ts("updateError"));
      }
      show(
        t("toastProcessed", { id: processingItem.bookingId || processingItem.id }),
      );
      setProcessingItem(null);
      setProcessNote("");
      await refreshQuietly();
    } catch (err) {
      setProcessError(err instanceof Error ? err.message : ts("updateError"));
    } finally {
      setActionLoadingId(null);
    }
  };

  if (isLoading) {
    return (
      <AdminDirectorySkeleton
        title={t("title")}
        kpis={4}
        rows={5}
        actionButtons={2}
      />
    );
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge
          color={stats.pendingCount > 0 ? "yellow" : "green"}
          className="tabular-nums"
        >
          {stats.pendingCount > 0
            ? t("badgePending", { count: stats.pendingCount })
            : t("badgeClear")}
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
            onClick={reloadRefunds}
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
      <AdminGuardBanners authError={authError} onRetry={reloadRefunds} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statOpen"),
            value: stats.pendingCount,
            note: t("statOpenNote", { amount: formatIDR(stats.openAmount) }),
            icon: Clock,
            tone: stats.pendingCount > 0 ? "amber" : "neutral",
          },
          {
            label: t("statApproved"),
            value: stats.approvedCount,
            note: t("statApprovedNote"),
            icon: CheckCircle2,
            tone: stats.approvedCount > 0 ? "blue" : "neutral",
          },
          {
            label: t("statRejected"),
            value: stats.rejectedCount,
            note: t("statRejectedNote"),
            icon: XCircle,
            tone: stats.rejectedCount > 0 ? "red" : "neutral",
          },
          {
            label: t("statDisbursed"),
            value: stats.processedCount,
            note: t("statDisbursedNote"),
            icon: Banknote,
            tone: "green",
          },
        ]}
      />

      <AdminSurface
        title={t("listTitle")}
        subtitle={t("listSubtitle")}
        icon={Undo2}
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
                {
                  id: "diajukan",
                  label: t("stDiajukan"),
                  count: stats.pendingCount,
                },
                {
                  id: "disetujui",
                  label: t("stDisetujui"),
                  count: stats.approvedCount,
                },
                {
                  id: "ditolak",
                  label: t("stDitolak"),
                  count: stats.rejectedCount,
                },
                {
                  id: "diproses",
                  label: t("stDiproses"),
                  count: stats.processedCount,
                },
              ]}
            />
          </div>
        }
      >
        {shown.length === 0 ? (
          <AdminEmptyState
            icon={Undo2}
            title={t("empty")}
            subtitle={search ? ts("emptySubtitle") : undefined}
            onReset={search ? () => setSearch("") : undefined}
          />
        ) : (
          <>
            {/* Mobile cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {shown.map((r) => {
                const isItemLoading = actionLoadingId === r.id;
                return (
                  <article key={r.id} className="space-y-3 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-nk-text-muted">
                          {r.bookingId}
                        </p>
                        <p className="truncate text-sm font-semibold text-nk-text">
                          {r.user}
                        </p>
                        <p className="truncate text-xs text-nk-text-muted">
                          {r.propertyName} ·{" "}
                          {formatReviewDate(r.requestedAt, locale)}
                        </p>
                      </div>
                      <StatusBadge color={STATUS_COLOR[r.uiStatus] ?? "gray"}>
                        {statusLabel(r.uiStatus)}
                      </StatusBadge>
                    </div>

                    <p className="text-xs text-nk-text-muted">{r.reason}</p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-sm font-semibold text-nk-text tabular-nums">
                        {formatIDR(r.amount)}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {r.uiStatus === "diajukan" && (
                          <>
                            <Button
                              size="sm"
                              variant="success"
                              disabled={isItemLoading}
                              onClick={() => handleApprove(r)}
                            >
                              {t("approve")}
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={isItemLoading}
                              onClick={() => {
                                setRejectingItem(r);
                                setRejectionReason("");
                                setRejectError("");
                              }}
                            >
                              {t("reject")}
                            </Button>
                          </>
                        )}
                        {r.uiStatus === "disetujui" && (
                          <Button
                            size="sm"
                            disabled={isItemLoading}
                            onClick={() => {
                              setProcessingItem(r);
                              setProcessNote("");
                              setProcessError("");
                            }}
                          >
                            {t("markProcessed")}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedItem(r)}
                        >
                          {t("viewDetail")}
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop table (lg+) */}
            <div className="hidden min-w-0 lg:block">
              <Table className="w-full table-fixed text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border bg-[#F5F3EE]/80 text-xs font-medium text-[#57534E] hover:bg-[#F5F3EE]/80">
                    <TableHead className="w-[15%] px-5 py-3 font-medium">
                      {t("colId")}
                    </TableHead>
                    <TableHead className="w-[16%] px-3 py-3 font-medium">
                      {t("colUser")}
                    </TableHead>
                    <TableHead className="w-[16%] px-3 py-3 font-medium">
                      {t("colProperty")}
                    </TableHead>
                    <TableHead className="w-[18%] px-3 py-3 font-medium">
                      {t("colReason")}
                    </TableHead>
                    <TableHead className="w-[11%] px-3 py-3 text-right font-medium">
                      {t("colAmount")}
                    </TableHead>
                    <TableHead className="w-[10%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[14%] px-4 py-3 text-right font-medium">
                      {t("colAction")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((r) => {
                    const isItemLoading = actionLoadingId === r.id;
                    return (
                      <TableRow
                        key={r.id}
                        className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                      >
                        <TableCell className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => setSelectedItem(r)}
                            className="block truncate font-mono text-xs font-medium text-nk-text hover:underline focus-visible:outline-2 focus-visible:outline-nk-accent"
                          >
                            {r.bookingId || r.id.slice(0, 8)}
                          </button>
                          <p className="text-xs text-nk-text-muted tabular-nums">
                            {formatReviewDate(r.requestedAt, locale)}
                          </p>
                        </TableCell>
                        <TableCell className="px-3 py-3.5">
                          <p className="truncate font-medium text-nk-text">
                            {r.user}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {r.userEmail}
                          </p>
                        </TableCell>
                        <TableCell className="truncate px-3 py-3.5 text-nk-text">
                          {r.propertyName}
                        </TableCell>
                        <TableCell className="px-3 py-3.5">
                          <p className="line-clamp-2 text-xs text-nk-text-muted">
                            {r.reason}
                          </p>
                          {r.rejectionReason && (
                            <p className="mt-1 truncate text-xs text-[#9C3B32]">
                              {t("rejectedNotePrefix", {
                                reason: r.rejectionReason,
                              })}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="px-3 py-3.5 text-right font-medium whitespace-nowrap text-nk-text tabular-nums">
                          {formatIDR(r.amount)}
                        </TableCell>
                        <TableCell className="px-3 py-3.5">
                          <StatusBadge
                            color={STATUS_COLOR[r.uiStatus] ?? "gray"}
                          >
                            {statusLabel(r.uiStatus)}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {r.uiStatus === "diajukan" && (
                              <>
                                <Button
                                  size="sm"
                                  variant="success"
                                  disabled={isItemLoading}
                                  onClick={() => handleApprove(r)}
                                >
                                  <CheckCircle2
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                  {t("approve")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={isItemLoading}
                                  onClick={() => {
                                    setRejectingItem(r);
                                    setRejectionReason("");
                                    setRejectError("");
                                  }}
                                >
                                  <XCircle
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                  {t("reject")}
                                </Button>
                              </>
                            )}
                            {r.uiStatus === "disetujui" && (
                              <Button
                                size="sm"
                                disabled={isItemLoading}
                                onClick={() => {
                                  setProcessingItem(r);
                                  setProcessNote("");
                                  setProcessError("");
                                }}
                              >
                                <Banknote
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                {t("markProcessed")}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`${t("viewDetail")}: ${r.bookingId}`}
                              onClick={() => setSelectedItem(r)}
                            >
                              <Eye className="size-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </AdminSurface>

      {/* Reject Reason Dialog */}
      <Dialog
        open={Boolean(rejectingItem)}
        onOpenChange={(open) => {
          if (!open && actionLoadingId !== rejectingItem?.id) {
            setRejectingItem(null);
            setRejectionReason("");
            setRejectError("");
          }
        }}
      >
        <DialogContent className="border-nk-border bg-nk-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("dialogRejectTitle")}</DialogTitle>
            <DialogDescription>{t("dialogRejectDesc")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-nk-border bg-nk-bg/60 p-3">
              <div>
                <p className="text-nk-text-muted">{t("labelBookingId")}</p>
                <p className="mt-0.5 font-mono font-medium text-nk-text">
                  {rejectingItem?.bookingId}
                </p>
              </div>
              <div className="tabular-nums">
                <p className="text-nk-text-muted">{t("labelRefundAmount")}</p>
                <p className="mt-0.5 font-semibold text-nk-text">
                  {formatIDR(rejectingItem?.amount ?? 0)}
                </p>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="rejection-reason">{t("dialogRejectReason")}</Label>
              <Textarea
                id="rejection-reason"
                rows={3}
                value={rejectionReason}
                onChange={(e) => {
                  setRejectionReason(e.target.value);
                  if (rejectError) setRejectError("");
                }}
                placeholder={t("dialogRejectPlaceholder")}
                aria-invalid={Boolean(rejectError)}
              />
              {rejectError && (
                <p className="text-xs text-[#9C3B32]">{rejectError}</p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionLoadingId === rejectingItem?.id}
              onClick={() => setRejectingItem(null)}
            >
              {t("dialogCancel")}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={actionLoadingId === rejectingItem?.id}
              onClick={handleConfirmReject}
              className="bg-[#9C3B32] text-white hover:bg-[#7f2f28]"
            >
              {actionLoadingId === rejectingItem?.id && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              {actionLoadingId === rejectingItem?.id
                ? t("btnProcessing")
                : t("dialogConfirmReject")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Disbursement Process Dialog */}
      <Dialog
        open={Boolean(processingItem)}
        onOpenChange={(open) => {
          if (!open && actionLoadingId !== processingItem?.id) {
            setProcessingItem(null);
            setProcessNote("");
            setProcessError("");
          }
        }}
      >
        <DialogContent className="border-nk-border bg-nk-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("dialogProcessTitle")}</DialogTitle>
            <DialogDescription>{t("dialogProcessDesc")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-nk-border bg-nk-bg/60 p-3">
              <div>
                <p className="text-nk-text-muted">{t("labelBookingId")}</p>
                <p className="mt-0.5 font-mono font-medium text-nk-text">
                  {processingItem?.bookingId}
                </p>
              </div>
              <div className="tabular-nums">
                <p className="text-nk-text-muted">{t("labelRefundAmount")}</p>
                <p className="mt-0.5 font-semibold text-nk-text">
                  {formatIDR(processingItem?.amount ?? 0)}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-nk-text-muted">{t("labelTenant")}</p>
                <p className="mt-0.5 font-medium text-nk-text">
                  {processingItem?.user} ({processingItem?.userEmail})
                </p>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="process-note">{t("labelProcessNote")}</Label>
              <Textarea
                id="process-note"
                rows={2}
                value={processNote}
                onChange={(e) => setProcessNote(e.target.value)}
                placeholder={t("placeholderProcessNote")}
              />
              {processError && (
                <p className="text-xs text-[#9C3B32]">{processError}</p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionLoadingId === processingItem?.id}
              onClick={() => setProcessingItem(null)}
            >
              {t("dialogCancel")}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={actionLoadingId === processingItem?.id}
              onClick={handleConfirmProcess}
            >
              {actionLoadingId === processingItem?.id && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              {actionLoadingId === processingItem?.id
                ? t("btnProcessing")
                : t("btnConfirmProcess")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Refund Details Dialog */}
      <Dialog
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null);
        }}
      >
        <DialogContent className="border-nk-border bg-nk-surface sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("detailTitle")}</DialogTitle>
            <DialogDescription>{t("detailDesc")}</DialogDescription>
          </DialogHeader>

          {selectedItem && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-nk-border bg-nk-bg/60 p-3.5">
                <div className="min-w-0">
                  <p className="text-nk-text-muted">{t("detailRefundId")}</p>
                  <p className="mt-0.5 truncate font-mono text-nk-text">
                    {selectedItem.id}
                  </p>
                </div>
                <div>
                  <p className="text-nk-text-muted">{t("detailBookingCode")}</p>
                  <p className="mt-0.5 font-mono font-semibold text-nk-text">
                    {selectedItem.bookingId}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-nk-text-muted">{t("colUser")}</p>
                  <p className="mt-0.5 truncate font-medium text-nk-text">
                    {selectedItem.user}
                  </p>
                  <p className="truncate text-nk-text-muted">
                    {selectedItem.userEmail}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-nk-text-muted">{t("colProperty")}</p>
                  <p className="mt-0.5 truncate font-medium text-nk-text">
                    {selectedItem.propertyName}
                  </p>
                </div>
                <div className="tabular-nums">
                  <p className="text-nk-text-muted">{t("colAmount")}</p>
                  <p className="mt-0.5 text-sm font-semibold text-nk-text">
                    {formatIDR(selectedItem.amount)}
                  </p>
                </div>
                <div>
                  <p className="text-nk-text-muted">{t("colStatus")}</p>
                  <div className="mt-1">
                    <StatusBadge
                      color={STATUS_COLOR[selectedItem.uiStatus] ?? "gray"}
                    >
                      {statusLabel(selectedItem.uiStatus)}
                    </StatusBadge>
                  </div>
                </div>
              </div>

              <div>
                <p className="font-medium text-nk-text">
                  {t("detailUserReason")}
                </p>
                <p className="mt-1 rounded-lg border border-nk-border bg-nk-surface p-3 text-nk-text">
                  {selectedItem.reason}
                </p>
              </div>

              {selectedItem.payment && (
                <div>
                  <p className="font-medium text-nk-text">
                    {t("detailPaymentInfo")}
                  </p>
                  <div className="mt-1 grid grid-cols-2 gap-2 rounded-lg border border-nk-border p-3 text-nk-text-muted">
                    <div>
                      {t("detailMethod")}:{" "}
                      <span className="font-medium text-nk-text">
                        {selectedItem.payment.method}
                      </span>
                    </div>
                    <div>
                      {t("colStatus")}:{" "}
                      <span className="font-medium text-nk-text">
                        {selectedItem.payment.status}
                      </span>
                    </div>
                    {selectedItem.payment.midtransOrderId && (
                      <div className="col-span-2 font-mono">
                        Midtrans Order: {selectedItem.payment.midtransOrderId}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {selectedItem.decidedAt && (
                <div className="space-y-1 rounded-lg border border-nk-border bg-nk-bg/50 p-3 text-nk-text-muted">
                  <p className="font-medium text-nk-text">
                    {t("detailDecisionHistory")}
                  </p>
                  <p className="tabular-nums">
                    {t("detailDecidedAt")}:{" "}
                    {formatReviewDate(selectedItem.decidedAt, locale)}
                  </p>
                  {selectedItem.decidedBy && (
                    <p>
                      {t("detailDecidedBy")}: {selectedItem.decidedBy.name} (
                      {selectedItem.decidedBy.email})
                    </p>
                  )}
                  {selectedItem.rejectionReason && (
                    <p className="text-[#9C3B32]">
                      {t("rejectedNotePrefix", {
                        reason: selectedItem.rejectionReason,
                      })}
                    </p>
                  )}
                  {selectedItem.processedAt && (
                    <p className="text-[#2F6B3C] tabular-nums">
                      {t("detailProcessedAt")}:{" "}
                      {formatReviewDate(selectedItem.processedAt, locale)}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              size="sm"
              onClick={() => setSelectedItem(null)}
            >
              {ts("close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPageShell>
  );
}
