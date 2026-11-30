"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DashboardFilterDropdown, DashboardSearchInput } from "@/components/dashboard/ListToolbar";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle, AlertTriangle, CalendarCheck, CheckCircle2, Clock, Loader2, RefreshCw } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  computeOwnerBookingCounts,
  filterOwnerBookings,
  needsOwnerAttention,
  needsOwnerCheckoutReview,
  needsOwnerTerminationReview,
  type OwnerBookingFilter,
} from "@/lib/owner-bookings";
import {
  TerminationRejectDialog,
  TerminationReviewDialog,
  confirmTerminationApi,
} from "@/components/TerminationReviewDialogs";
import type { Booking, BookingStatus } from "@/lib/data/types";
import { cn, formatIDR } from "@/lib/utils";

interface BookingApiDto {
  id: string;
  code?: string | null;
  status: string;
  statusNote?: string | null;
  note?: string | null;
  startDate: string;
  createdAt: string;
  approvedAt?: string | null;
  updatedAt?: string | null;
  propertyId?: string | null;
  property?: { slug?: string | null; name?: string | null; city?: string | null } | null;
  roomTypeId?: string | null;
  roomType?: { name?: string | null } | null;
  roomUnitId?: string | null;
  roomUnit?: { number?: string | null } | null;
  applicant?: { fullName?: string | null; phone?: string | null; email?: string | null } | null;
  depositSnapshot?: number | string | null;
  monthlyPriceSnapshot?: number | null;
  checkedInAt?: string | null;
  checkInNotes?: string | null;
  checkOutRequestedAt?: string | null;
  checkOutDate?: string | null;
  checkOutNotes?: string | null;
  refundBankInfo?: Booking["refundBankInfo"] | null;
  checkedOutAt?: string | null;
  inspectionNotes?: string | null;
  depositRefundAmount?: number | string | null;
  terminationStatus?: string | null;
  terminationRequestedBy?: string | null;
  terminationReason?: string | null;
  terminationRefundAmount?: number | string | null;
}

function mapDbBooking(b: BookingApiDto, isEn: boolean): Booking {
  const statusMap: Record<string, BookingStatus> = {
    PENDING: "pending",
    APPROVED_AWAITING_PAYMENT: "approved-awaiting-payment",
    ACTIVE: "active",
    REJECTED: "rejected",
    EXPIRED: "expired",
    CANCELLED: "cancelled",
    COMPLETED: "active",
  };

  const timeline: { at: string; stage: "diajukan" | "disetujui" | "menunggu-bayar" | "lunas" }[] = [];
  if (b.createdAt) timeline.push({ at: b.createdAt, stage: "diajukan" });
  if (b.approvedAt) {
    timeline.push({ at: b.approvedAt, stage: "disetujui" });
    timeline.push({ at: b.approvedAt, stage: "menunggu-bayar" });
  }
  if (b.status === "ACTIVE" || b.status === "COMPLETED") {
    timeline.push({ at: b.updatedAt || b.createdAt, stage: "lunas" });
  }

  return {
    id: b.id,
    code: b.code || b.id,
    propertySlug: b.property?.slug || b.propertyId || "",
    propertyName: b.property?.name || "Kost",
    city: b.property?.city || "",
    roomType: b.roomType?.name || (isEn ? "Standard Room" : "Kamar Reguler"),
    roomId: b.roomUnitId || b.roomTypeId || "",
    roomNumber: b.roomUnit?.number || "-",
    startDate: typeof b.startDate === "string" ? b.startDate.slice(0, 10) : new Date(b.startDate).toISOString().slice(0, 10),
    note: b.note || undefined,
    status: statusMap[b.status] || "pending",
    statusNote: b.statusNote || undefined,
    applicantName: b.applicant?.fullName || (isEn ? "Applicant" : "Pemohon"),
    applicantPhone: b.applicant?.phone || "-",
    applicantEmail: b.applicant?.email || "-",
    createdAt: b.createdAt,
    payDeadlineMin: 1440,
    usesDp: Boolean(b.depositSnapshot),
    monthlyPrice: b.monthlyPriceSnapshot || 0,
    timeline: timeline.length > 0 ? timeline : [{ at: b.createdAt, stage: "diajukan" }],
    payments: [],
    checkedInAt: b.checkedInAt || null,
    checkInNotes: b.checkInNotes || null,
    checkOutRequestedAt: b.checkOutRequestedAt || null,
    checkOutDate: b.checkOutDate || null,
    checkOutNotes: b.checkOutNotes || null,
    refundBankInfo: b.refundBankInfo || null,
    checkedOutAt: b.checkedOutAt || null,
    inspectionNotes: b.inspectionNotes || null,
    depositRefundAmount: b.depositRefundAmount ? Number(b.depositRefundAmount) : null,
    terminationStatus: (b.terminationStatus as Booking["terminationStatus"]) || "NONE",
    terminationRequestedBy: (b.terminationRequestedBy as Booking["terminationRequestedBy"]) || null,
    terminationReason: b.terminationReason || null,
    terminationRefundAmount: b.terminationRefundAmount ? Number(b.terminationRefundAmount) : null,
  };
}

async function fetchOwnerBookings(isEn: boolean, signal?: AbortSignal): Promise<Booking[]> {
  const res = await fetch("/api/bookings?as=owner", { signal });
  if (!res.ok) {
    throw new Error(isEn ? "Unable to load incoming bookings." : "Gagal memuat data booking.");
  }
  const json = await res.json();
  const raw = Array.isArray(json?.data)
    ? json.data
    : Array.isArray(json?.data?.items)
      ? json.data.items
      : [];
  return (raw as BookingApiDto[]).map((b) => mapDbBooking(b, isEn));
}

function BookingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-4 space-y-2.5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-6 w-12" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface">
        <div className="flex flex-col gap-3 border-b border-nk-border bg-[#FAF8F4] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <Skeleton className="h-5 w-40" />
          <div className="flex gap-2">
            <Skeleton className="h-9 w-64" />
            <Skeleton className="size-9" />
          </div>
        </div>
        <div className="p-4 space-y-3">
          {[1, 2, 3, 4, 5].map((idx) => (
            <Skeleton key={idx} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

function statusBadge(b: Booking, tr: Record<string, string>, isEn: boolean) {
  switch (b.status) {
    case "pending":
      return <StatusBadge color="yellow">{tr.pending}</StatusBadge>;
    case "approved-awaiting-payment":
      return <StatusBadge color="blue">{tr.awaitPay}</StatusBadge>;
    case "active":
      if (b.checkedOutAt) {
        return (
          <StatusBadge color="gray">
            {b.terminationStatus === "APPROVED"
              ? isEn ? "Early Stop Approved" : "Berhenti Sewa Disetujui"
              : isEn ? "Checked Out" : "Selesai Check-out"}
          </StatusBadge>
        );
      }
      if (b.terminationStatus === "REQUESTED") {
        return (
          <StatusBadge color="yellow">
            {b.terminationRequestedBy === "TENANT"
              ? isEn ? "Early Stop Request" : "Minta Berhenti Sewa"
              : isEn ? "Awaiting Tenant" : "Menunggu Setuju Berhenti"}
          </StatusBadge>
        );
      }
      if (b.checkOutRequestedAt) {
        return <StatusBadge color="yellow">{isEn ? "Check-out Requested" : "Pengajuan Check-out"}</StatusBadge>;
      }
      if (b.checkedInAt) {
        return <StatusBadge color="green">{isEn ? "Checked In" : "Sudah Check-in"}</StatusBadge>;
      }
      return <StatusBadge color="blue">{isEn ? "Awaiting Check-in" : "Menunggu Check-in"}</StatusBadge>;
    case "expired":
      return <StatusBadge color="red">{tr.expired}</StatusBadge>;
    case "rejected":
      return <StatusBadge color="red">{tr.rejected}</StatusBadge>;
    default:
      return <StatusBadge color="gray">{tr.cancelled}</StatusBadge>;
  }
}

export default function OwnerBookingsPage() {
  const t = useTranslations("owner.bookingsIn");
  const to = useTranslations("owner");
  const tb = useTranslations("myBookings");
  const locale = useLocale();
  const isEn = locale === "en";
  const dateLocale = isEn ? "en-GB" : "id-ID";

  const [filter, setFilter] = useState<OwnerBookingFilter>("all");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<Booking | null>(null);
  const [termReviewTarget, setTermReviewTarget] = useState<Booking | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Booking | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [bookingsList, setBookingsList] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnerBookings(isEn, controller.signal)
      .then((items) => {
        setLoadError(false);
        setBookingsList(items);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });
    return () => controller.abort();
  }, [isEn]);

  const reloadBookings = () => {
    setIsRefreshing(true);
    fetchOwnerBookings(isEn)
      .then((items) => {
        setLoadError(false);
        setBookingsList(items);
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  const counts = useMemo(() => computeOwnerBookingCounts(bookingsList), [bookingsList]);

  const filtered = useMemo(
    () => filterOwnerBookings(bookingsList, filter, search),
    [bookingsList, filter, search]
  );

  const filterOptions: { id: OwnerBookingFilter; label: string; count: number }[] = [
    { id: "all", label: t("tabAll"), count: counts.total },
    { id: "pending", label: t("tabPending"), count: counts.pending },
    { id: "processing", label: t("tabProcessing"), count: counts.processing },
    {
      id: "attention",
      label: isEn ? "Early Stop / Check-Out" : "Berhenti Sewa / Check-Out",
      count: counts.attention,
    },
    { id: "done", label: t("tabDone"), count: counts.done },
    { id: "rejected", label: t("tabRejected"), count: counts.rejected },
  ];

  const tr: Record<string, string> = {
    pending: tb("statusPending"),
    awaitPay: tb("statusAwaitPay"),
    active: tb("statusActive"),
    expired: tb("statusExpired"),
    rejected: tb("statusRejected"),
    cancelled: tb("statusCancelled"),
  };

  const stages = ["diajukan", "disetujui", "menunggu-bayar", "lunas"] as const;
  const stageLabels: Record<(typeof stages)[number], string> = {
    diajukan: t("stageDiajukan"),
    disetujui: t("stageDisetujui"),
    "menunggu-bayar": t("stageMenungguBayar"),
    lunas: t("stageLunas"),
  };

  const handleApprove = async (booking: Booking) => {
    setActionLoading(booking.id);
    try {
      const res = await fetch(`/api/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "APPROVED_AWAITING_PAYMENT" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error?.message ||
            data?.message ||
            (isEn ? "Failed to approve booking" : "Gagal menyetujui booking")
        );
      }
      setBookingsList((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, status: "approved-awaiting-payment" } : b))
      );
      toast.success(
        isEn
          ? `Booking for ${booking.applicantName} approved!`
          : `Booking untuk ${booking.applicantName} berhasil disetujui!`
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Error while approving booking."
            : "Terjadi kesalahan saat menyetujui booking."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      toast.error(
        isEn ? "Rejection reason must be at least 3 characters." : "Alasan penolakan minimal 3 karakter."
      );
      return;
    }
    setActionLoading(rejectTarget.id);
    try {
      const res = await fetch(`/api/bookings/${rejectTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "REJECTED", note: rejectReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error?.message ||
            data?.message ||
            (isEn ? "Failed to reject booking" : "Gagal menolak booking")
        );
      }
      setBookingsList((prev) =>
        prev.map((b) =>
          b.id === rejectTarget.id ? { ...b, status: "rejected", statusNote: rejectReason.trim() } : b
        )
      );
      toast.success(
        isEn
          ? `Booking for ${rejectTarget.applicantName} has been rejected.`
          : `Booking untuk ${rejectTarget.applicantName} telah ditolak.`
      );
      setRejectTarget(null);
      setRejectReason("");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Error while rejecting booking."
            : "Terjadi kesalahan saat menolak booking."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const [checkoutTarget, setCheckoutTarget] = useState<Booking | null>(null);
  const [inspectionNotes, setInspectionNotes] = useState("");
  const [depositRefundAmount, setDepositRefundAmount] = useState<string>("");
  const [roomStatusAfterCheckout, setRoomStatusAfterCheckout] = useState<"AVAILABLE" | "MAINTENANCE">("AVAILABLE");
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false);

  const [terminationTarget, setTerminationTarget] = useState<Booking | null>(null);
  const [terminationReasonInput, setTerminationReasonInput] = useState("");
  const [terminationDamageInput, setTerminationDamageInput] = useState("");
  const [isSubmittingTermination, setIsSubmittingTermination] = useState(false);

  const [termRejectTarget, setTermRejectTarget] = useState<Booking | null>(null);

  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const pendingAttentionBookings = useMemo(
    () => bookingsList.filter(needsOwnerAttention),
    [bookingsList]
  );

  const handleOwnerCheckIn = async (b: Booking) => {
    setActionLoading(b.id);
    try {
      const res = await fetch(`/api/bookings/${b.id}/owner-check-in`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkInNotes: "Dikonfirmasi langsung oleh pemilik kos." }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error?.message ||
            data?.message ||
            (isEn ? "Failed to confirm check-in" : "Gagal mengonfirmasi check-in")
        );
      }
      const nowIso = new Date().toISOString();
      setBookingsList((prev) =>
        prev.map((item) => (item.id === b.id ? { ...item, checkedInAt: nowIso } : item))
      );
      if (detail && detail.id === b.id) {
        setDetail({ ...detail, checkedInAt: nowIso });
      }
      toast.success(
        isEn
          ? `Check-in for ${b.applicantName} confirmed!`
          : `Check-in untuk ${b.applicantName} berhasil dikonfirmasi!`
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Error confirming check-in."
            : "Terjadi kesalahan saat mengonfirmasi check-in."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleOwnerConfirmCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTarget) return;
    setIsSubmittingCheckout(true);
    try {
      const res = await fetch(`/api/bookings/${checkoutTarget.id}/confirm-checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionNotes: inspectionNotes.trim() || undefined,
          depositRefundAmount: depositRefundAmount ? Number(depositRefundAmount) : undefined,
          roomStatus: roomStatusAfterCheckout,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error?.message ||
            data?.message ||
            (isEn ? "Failed to complete check-out" : "Gagal menyelesaikan check-out")
        );
      }
      const nowIso = new Date().toISOString();
      setBookingsList((prev) =>
        prev.map((item) =>
          item.id === checkoutTarget.id
            ? {
                ...item,
                status: "active",
                checkedOutAt: nowIso,
                inspectionNotes: inspectionNotes.trim() || null,
                depositRefundAmount: depositRefundAmount ? Number(depositRefundAmount) : null,
              }
            : item
        )
      );
      if (detail && detail.id === checkoutTarget.id) {
        setDetail({
          ...detail,
          checkedOutAt: nowIso,
          inspectionNotes: inspectionNotes.trim() || null,
          depositRefundAmount: depositRefundAmount ? Number(depositRefundAmount) : null,
        });
      }
      toast.success(
        isEn
          ? `Check-out for ${checkoutTarget.applicantName} completed and room set to ${roomStatusAfterCheckout}.`
          : `Check-out untuk ${checkoutTarget.applicantName} selesai dan unit kamar disetel ke ${roomStatusAfterCheckout}!`
      );
      setCheckoutTarget(null);
      setInspectionNotes("");
      setDepositRefundAmount("");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Error completing check-out."
            : "Terjadi kesalahan saat menyelesaikan check-out."
      );
    } finally {
      setIsSubmittingCheckout(false);
    }
  };

  const handleConfirmTermination = async (
    bookingId: string,
    action: "APPROVE" | "REJECT",
    rejectionReason?: string
  ) => {
    setActionLoading(bookingId);
    try {
      await confirmTerminationApi(bookingId, action, rejectionReason);
      toast.success(
        action === "APPROVE"
          ? isEn
            ? "Early termination approved! Room is available again and refund was credited to tenant wallet."
            : "Penghentian sewa disetujui! Kamar telah tersedia kembali dan refund dikembalikan ke dompet penyewa."
          : isEn
            ? "Early termination request rejected."
            : "Permohonan penghentian sewa ditolak."
      );
      setDetail(null);
      setTermReviewTarget(null);
      setTermRejectTarget(null);
      reloadBookings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEn ? "An error occurred" : "Terjadi kesalahan");
    } finally {
      setActionLoading(null);
    }
  };

  const handleOwnerRequestTermination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminationTarget) return;
    if (terminationReasonInput.trim().length < 5) {
      toast.error(isEn ? "Reason must be at least 5 characters." : "Alasan berhenti sewa minimal 5 karakter.");
      return;
    }
    setIsSubmittingTermination(true);
    try {
      const parsedDamage = terminationDamageInput ? Number(terminationDamageInput) : 0;
      const res = await fetch(`/api/bookings/${terminationTarget.id}/terminate-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: terminationReasonInput.trim(),
          damageDeduction: Number.isFinite(parsedDamage) && parsedDamage > 0 ? parsedDamage : 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error?.message ||
            data?.message ||
            (isEn ? "Failed to send termination request" : "Gagal mengajukan penghentian sewa")
        );
      }
      toast.success(
        isEn
          ? "Early termination request sent to tenant. Awaiting tenant confirmation."
          : "Permohonan berhenti sewa dikirim ke penyewa. Menunggu konfirmasi penyewa."
      );
      setTerminationTarget(null);
      setTerminationReasonInput("");
      setTerminationDamageInput("");
      reloadBookings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEn ? "An error occurred" : "Terjadi kesalahan");
    } finally {
      setIsSubmittingTermination(false);
    }
  };

  const handleOwnerCancelBooking = async () => {
    if (!cancelTarget) return;
    setActionLoading(cancelTarget.id);
    try {
      const res = await fetch(`/api/bookings/${cancelTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "CANCELLED",
          ...(cancelReason.trim() ? { note: cancelReason.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error?.message ||
            data?.message ||
            (isEn ? "Failed to cancel booking" : "Gagal membatalkan booking")
        );
      }
      setBookingsList((prev) =>
        prev.map((b) =>
          b.id === cancelTarget.id
            ? { ...b, status: "cancelled", statusNote: cancelReason.trim() || b.statusNote }
            : b
        )
      );
      toast.success(
        isEn
          ? `Booking ${cancelTarget.code || cancelTarget.id} cancelled.`
          : `Booking ${cancelTarget.code || cancelTarget.id} telah dibatalkan.`
      );
      setCancelTarget(null);
      setCancelReason("");
      setDetail(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEn ? "An error occurred" : "Terjadi kesalahan");
    } finally {
      setActionLoading(null);
    }
  };

  const payStatusColor = { berhasil: "green", gagal: "red", pending: "yellow" } as const;
  const roomStatusAfterCheckoutOptions = [
    {
      value: "AVAILABLE",
      label: isEn ? "AVAILABLE (Ready to rent immediately)" : "AVAILABLE (Langsung Siap Disewa)",
    },
    {
      value: "MAINTENANCE",
      label: isEn ? "MAINTENANCE (Needs cleaning / repair)" : "MAINTENANCE (Perlu Pembersihan / Perbaikan)",
    },
  ];

  return (
    <DashboardShell role="owner">
      <div className="space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
              {t("title")}
            </h1>
            <p className="mt-1 text-sm text-nk-text-muted">
              {isEn
                ? "Review rental applications, confirm tenant arrivals, and manage check-out requests."
                : "Tinjau pengajuan sewa masuk, konfirmasi kedatangan penyewa, dan kelola proses check-out."}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={reloadBookings} disabled={isRefreshing} className="w-fit">
            <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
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
              {isEn ? "Unable to load incoming bookings." : "Gagal memuat daftar booking masuk."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={reloadBookings} disabled={isRefreshing}>
              <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {pendingAttentionBookings.length > 0 && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAD9A8] bg-[#FBF3DC] px-4 py-3 text-xs text-[#8A6A1F]"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  {isEn
                    ? `${pendingAttentionBookings.length} tenant termination / check-out request(s) awaiting your review`
                    : `${pendingAttentionBookings.length} permohonan pembatalan sewa / check-out dari penyewa menunggu tinjauan Anda`}
                </p>
                <p className="mt-0.5 opacity-90">
                  {pendingAttentionBookings
                    .slice(0, 2)
                    .map((b) => `${b.applicantName} (#${b.code || b.id})`)
                    .join(" · ")}
                  {pendingAttentionBookings.length > 2
                    ? isEn
                      ? ` and ${pendingAttentionBookings.length - 2} more`
                      : ` dan ${pendingAttentionBookings.length - 2} lainnya`
                    : ""}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                const first = pendingAttentionBookings[0];
                if (needsOwnerTerminationReview(first)) {
                  setTermReviewTarget(first);
                } else {
                  setDetail(first);
                }
              }}
            >
              {isEn ? "Review Now" : "Tinjau Sekarang"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <BookingsSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Clickable 4-metric KPI summary strip (also serves as status quick-filters) */}
            <section
              aria-label={isEn ? "Booking Summary" : "Ringkasan Status Booking"}
              className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            >
              {[
                {
                  id: "all" as const,
                  label: t("tabAll"),
                  value: counts.total,
                  icon: CalendarCheck,
                  note: counts.attention > 0
                    ? isEn
                      ? `${counts.attention} need review`
                      : `${counts.attention} perlu ditinjau`
                    : isEn
                      ? "All requests"
                      : "Total pengajuan",
                },
                {
                  id: "pending" as const,
                  label: t("tabPending"),
                  value: counts.pending,
                  icon: Clock,
                  note: isEn ? "Needs approval" : "Butuh respons owner",
                },
                {
                  id: "processing" as const,
                  label: t("tabProcessing"),
                  value: counts.processing,
                  icon: AlertTriangle,
                  note: isEn ? "Awaiting payment" : "Menunggu bayar",
                },
                {
                  id: "done" as const,
                  label: t("tabDone"),
                  value: counts.done,
                  icon: CheckCircle2,
                  note: isEn ? "Active leases" : "Sewa aktif",
                },
              ].map((item) => {
                const Icon = item.icon;
                const activeCard = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter((prev) => (prev === item.id && item.id !== "all" ? "all" : item.id))}
                    className={cn(
                      "rounded-xl border bg-nk-surface p-4 text-left shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-colors",
                      activeCard
                        ? "border-nk-accent bg-[#FDF8F6] ring-1 ring-nk-accent/25"
                        : "border-[#E5E4DE] hover:border-[#D4D1C8]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-[#57534E]">{item.label}</span>
                      <Icon className="size-4 shrink-0 text-nk-text-muted" aria-hidden="true" />
                    </div>
                    <p className="mt-2 text-2xl font-semibold leading-none tracking-tight tabular-nums text-nk-text">
                      {item.value}
                    </p>
                    <p className="mt-2 truncate text-[11px] text-nk-text-muted tabular-nums">{item.note}</p>
                  </button>
                );
              })}
            </section>

            {/* Directory Surface with Search + Compact Filter Dropdown */}
            <section className="min-w-0 overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
              <div className="flex flex-col gap-4 border-b border-nk-border bg-[#FAF8F4] px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold tracking-tight text-nk-text sm:text-lg">
                      {isEn ? "Booking Directory" : "Daftar Pengajuan & Sewa"}
                    </h2>
                    <p className="mt-0.5 text-xs text-nk-text-muted tabular-nums">
                      {isEn
                        ? `Showing ${filtered.length} of ${bookingsList.length} bookings`
                        : `Menampilkan ${filtered.length} dari ${bookingsList.length} booking`}
                    </p>
                  </div>
                  {filter !== "all" && (
                    <button
                      type="button"
                      onClick={() => setFilter("all")}
                      className="inline-flex items-center gap-1 rounded-full border border-[#F3DFD7] bg-[#FDF8F6] px-2.5 py-0.5 text-[11px] font-medium text-[#9A4928] transition-colors hover:bg-[#F3DFD7]/60"
                    >
                      {filterOptions.find((o) => o.id === filter)?.label}
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <DashboardSearchInput
                    value={search}
                    onChange={setSearch}
                    placeholder={
                      isEn
                        ? "Search tenant, code, property, room..."
                        : "Cari nama penyewa, kode booking, kos, kamar..."
                    }
                    clearAriaLabel={isEn ? "Clear search" : "Hapus pencarian"}
                  />
                  <DashboardFilterDropdown
                    ariaLabel={isEn ? "Filter bookings" : "Filter status booking"}
                    options={filterOptions}
                    value={filter}
                    onChange={setFilter}
                  />
                </div>
              </div>

              {/* Desktop Table */}
              <div className="hidden lg:block">
                <Table className="w-full text-sm">
                  <TableHeader>
                    <TableRow className="border-b border-nk-border text-left text-xs text-nk-text-muted">
                      <TableHead className="px-4 py-3 font-medium">{t("colName")}</TableHead>
                      <TableHead className="px-4 py-3 font-medium">{t("colProperty")}</TableHead>
                      <TableHead className="px-4 py-3 font-medium">{t("colDate")}</TableHead>
                      <TableHead className="px-4 py-3 font-medium">{t("colStatus")}</TableHead>
                      <TableHead className="px-4 py-3 font-medium">{t("colAction")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-14 text-center">
                          <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-xs text-nk-text-muted">
                            <CalendarCheck className="size-7 opacity-40" aria-hidden="true" />
                            <p className="font-medium text-nk-text">
                              {search || filter !== "all"
                                ? isEn
                                  ? "No matching bookings found."
                                  : "Tidak ada booking yang cocok dengan filter."
                                : isEn
                                  ? "No booking applications yet."
                                  : "Tidak ada pengajuan sewa."}
                            </p>
                            {(search || filter !== "all") && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="mt-1"
                                onClick={() => {
                                  setSearch("");
                                  setFilter("all");
                                }}
                              >
                                {isEn ? "Reset Filters" : "Atur Ulang Filter"}
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      filtered.map((b) => (
                        <TableRow key={b.id} className="border-b border-[#F1EFE9] last:border-b-0">
                          <TableCell className="px-4 py-3">
                            <p className="font-medium text-nk-text">{b.applicantName}</p>
                            <p className="font-mono text-xs tabular-nums text-nk-text-muted">{b.code || b.id}</p>
                          </TableCell>
                          <TableCell className="px-4 py-3 text-nk-text">
                            {b.propertyName}
                            <span className="block text-xs text-nk-text-muted">
                              {b.roomType} ({b.roomNumber})
                            </span>
                          </TableCell>
                          <TableCell className="px-4 py-3 tabular-nums text-nk-text-muted">
                            {new Date(b.createdAt).toLocaleDateString(dateLocale, {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </TableCell>
                          <TableCell className="px-4 py-3">{statusBadge(b, tr, isEn)}</TableCell>
                          <TableCell className="px-4 py-3">
                            {b.status === "pending" ? (
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  variant="success"
                                  size="sm"
                                  disabled={actionLoading === b.id}
                                  onClick={() => handleApprove(b)}
                                >
                                  {actionLoading === b.id && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                                  {to("approve")}
                                </Button>
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={actionLoading === b.id}
                                  onClick={() => setRejectTarget(b)}
                                >
                                  {to("reject")}
                                </Button>
                              </div>
                            ) : needsOwnerTerminationReview(b) ? (
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  onClick={() => setTermReviewTarget(b)}
                                >
                                  {isEn ? "Review Stop Req." : "Tinjau Berhenti Sewa"}
                                </Button>
                                <Button type="button" variant="outline" size="sm" onClick={() => setDetail(b)}>
                                  {t("viewDetail")}
                                </Button>
                              </div>
                            ) : needsOwnerCheckoutReview(b) ? (
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  onClick={() => setCheckoutTarget(b)}
                                >
                                  {isEn ? "Inspect & Check-Out" : "Inspeksi & Check-Out"}
                                </Button>
                                <Button type="button" variant="outline" size="sm" onClick={() => setDetail(b)}>
                                  {t("viewDetail")}
                                </Button>
                              </div>
                            ) : (
                              <Button type="button" variant="outline" size="sm" onClick={() => setDetail(b)}>
                                {t("viewDetail")}
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Card List */}
              <div className="divide-y divide-[#F1EFE9] lg:hidden">
                {filtered.length === 0 ? (
                  <div className="px-6 py-12 text-center text-xs text-nk-text-muted">
                    <p className="font-medium text-nk-text">
                      {search || filter !== "all"
                        ? isEn
                          ? "No matching bookings found."
                          : "Tidak ada booking yang cocok dengan filter."
                        : isEn
                          ? "No booking applications yet."
                          : "Tidak ada pengajuan sewa."}
                    </p>
                    {(search || filter !== "all") && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setSearch("");
                          setFilter("all");
                        }}
                      >
                        {isEn ? "Reset Filters" : "Atur Ulang Filter"}
                      </Button>
                    )}
                  </div>
                ) : (
                  filtered.map((b) => (
                    <article key={b.id} className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-nk-text">{b.applicantName}</p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {b.propertyName} · {b.roomType} ({b.roomNumber})
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-nk-text-muted">
                            {b.code || b.id}
                          </p>
                          <p className="mt-0.5 text-xs tabular-nums text-nk-text-muted">
                            {new Date(b.createdAt).toLocaleDateString(dateLocale, {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                        {statusBadge(b, tr, isEn)}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {b.status === "pending" ? (
                          <>
                            <Button
                              type="button"
                              variant="success"
                              size="sm"
                              disabled={actionLoading === b.id}
                              onClick={() => handleApprove(b)}
                              className="flex-1"
                            >
                              {actionLoading === b.id && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                              {to("approve")}
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              disabled={actionLoading === b.id}
                              onClick={() => setRejectTarget(b)}
                              className="flex-1"
                            >
                              {to("reject")}
                            </Button>
                          </>
                        ) : needsOwnerTerminationReview(b) ? (
                          <>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setTermReviewTarget(b)}
                              className="flex-1"
                            >
                              {isEn ? "Review Stop Req." : "Tinjau Berhenti Sewa"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setDetail(b)}
                              className="flex-1"
                            >
                              {t("viewDetail")}
                            </Button>
                          </>
                        ) : needsOwnerCheckoutReview(b) ? (
                          <>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setCheckoutTarget(b)}
                              className="flex-1"
                            >
                              {isEn ? "Inspect & Check-Out" : "Inspeksi & Check-Out"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setDetail(b)}
                              className="flex-1"
                            >
                              {t("viewDetail")}
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDetail(b)}
                            className="w-full"
                          >
                            {t("viewDetail")}
                          </Button>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Modal Detail */}
      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>{t("detailTitle")}</DialogTitle>
                <DialogDescription className="font-mono text-xs tabular-nums">
                  {detail.code || detail.id}
                </DialogDescription>
              </DialogHeader>

              <h3 className="mb-2 mt-4 text-sm font-semibold text-nk-text">{t("applicant")}</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-nk-text-muted">{t("colName")}</dt>
                <dd className="text-right font-medium text-nk-text">{detail.applicantName}</dd>
                <dt className="text-nk-text-muted">{isEn ? "Phone" : "Telepon"}</dt>
                <dd className="text-right tabular-nums text-nk-text">{detail.applicantPhone}</dd>
                <dt className="text-nk-text-muted">Email</dt>
                <dd className="truncate text-right text-nk-text">{detail.applicantEmail}</dd>
              </dl>

              <h3 className="mb-2 mt-5 text-sm font-semibold text-nk-text">{t("requested")}</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-nk-text-muted">{t("colProperty")}</dt>
                <dd className="text-right font-medium text-nk-text">
                  {detail.propertyName} · {detail.roomType} ({detail.roomNumber})
                </dd>
                <dt className="text-nk-text-muted">{tb("startDate")}</dt>
                <dd className="text-right tabular-nums text-nk-text">{detail.startDate}</dd>
                <dt className="text-nk-text-muted">{isEn ? "Price" : "Harga"}</dt>
                <dd className="text-right tabular-nums text-nk-text">
                  {formatIDR(detail.monthlyPrice)}
                  {to("perMonth")}
                </dd>
              </dl>

              <h3 className="mb-3 mt-5 text-sm font-semibold text-nk-text">{t("timeline")}</h3>
              <ol className="flex flex-col gap-1.5">
                {stages.map((stage) => {
                  const hit = detail.timeline.find((tl) => tl.stage === stage);
                  return (
                    <li key={stage} className="flex items-center gap-3">
                      <span
                        className={`size-2 shrink-0 rounded-full ${hit ? "bg-nk-accent" : "bg-nk-border"}`}
                        aria-hidden="true"
                      />
                      <span className={hit ? "text-sm text-nk-text" : "text-sm text-nk-text-muted/50"}>
                        {stageLabels[stage]}
                        {hit && (
                          <span className="ml-2 text-xs tabular-nums text-nk-text-muted">
                            {new Date(hit.at).toLocaleString(dateLocale)}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ol>

              <h3 className="mb-2 mt-5 text-sm font-semibold text-nk-text">{t("payments")}</h3>
              {detail.payments?.length ? (
                <ul className="flex flex-col gap-2">
                  {detail.payments.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-nk-border px-3 py-2 text-sm"
                    >
                      <span className="font-mono text-xs tabular-nums text-nk-text-muted">{p.id}</span>
                      <span className="tabular-nums text-nk-text">{formatIDR(p.amount)}</span>
                      <StatusBadge color={payStatusColor[p.status]}>
                        {p.status === "berhasil"
                          ? t("payBerhasil")
                          : p.status === "gagal"
                            ? t("payGagal")
                            : t("payPending")}
                      </StatusBadge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-nk-text-muted">{t("noPayments")}</p>
              )}

              {/* Check-In / Check-Out Management in Detail */}
              {detail.status === "active" && (
                <div className="mt-6 border-t border-nk-border pt-4">
                  <h3 className="mb-2 text-sm font-semibold text-nk-text">
                    {isEn ? "Check-in & Check-out Status" : "Status Check-in & Check-out"}
                  </h3>
                  <div className="space-y-2 rounded-lg border border-nk-border bg-nk-section/50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-nk-text-muted">{isEn ? "Arrival Status:" : "Status Kedatangan:"}</span>
                      {detail.checkedOutAt ? (
                        <span className="font-medium tabular-nums text-nk-text-muted">
                          {isEn ? "Checked Out" : "Sudah Check-out"} (
                          {new Date(detail.checkedOutAt).toLocaleDateString(dateLocale)})
                        </span>
                      ) : detail.checkOutRequestedAt ? (
                        <span className="font-medium tabular-nums text-[#8A6A1F]">
                          {isEn ? "Check-out Requested" : "Pengajuan Check-out"} (
                          {detail.checkOutDate
                            ? new Date(detail.checkOutDate).toLocaleDateString(dateLocale)
                            : "-"}
                          )
                        </span>
                      ) : detail.checkedInAt ? (
                        <span className="font-medium tabular-nums text-[#2F6B3C]">
                          {isEn ? "Checked In" : "Sudah Check-in"} (
                          {new Date(detail.checkedInAt).toLocaleDateString(dateLocale)})
                        </span>
                      ) : (
                        <span className="font-medium text-[#33517C]">
                          {isEn ? "Not Checked In" : "Belum Check-in"}
                        </span>
                      )}
                    </div>

                    {detail.checkInNotes && (
                      <p className="text-nk-text-muted">
                        <span className="font-semibold text-nk-text">
                          {isEn ? "Check-in notes:" : "Catatan Check-in:"}
                        </span>{" "}
                        {detail.checkInNotes}
                      </p>
                    )}

                    {detail.checkOutNotes && (
                      <p className="text-nk-text-muted">
                        <span className="font-semibold text-nk-text">
                          {isEn ? "Check-out notes:" : "Catatan Check-out:"}
                        </span>{" "}
                        {detail.checkOutNotes}
                      </p>
                    )}

                    {detail.refundBankInfo && (
                      <div className="border-t border-nk-border pt-2 tabular-nums text-nk-text-muted">
                        <span className="font-semibold text-nk-text">
                          {isEn ? "Refund Bank:" : "Rekening Refund:"}
                        </span>{" "}
                        {detail.refundBankInfo.bankName || "-"} {detail.refundBankInfo.accountNumber || "-"} (a/n{" "}
                        {detail.refundBankInfo.accountHolder || "-"})
                      </div>
                    )}

                    {detail.inspectionNotes && (
                      <div className="border-t border-nk-border pt-2 text-nk-text-muted">
                        <span className="font-semibold text-nk-text">
                          {isEn ? "Inspection Notes:" : "Hasil Inspeksi:"}
                        </span>{" "}
                        {detail.inspectionNotes}
                      </div>
                    )}

                    {detail.depositRefundAmount != null && (
                      <div className="tabular-nums text-nk-text-muted">
                        <span className="font-semibold text-nk-text">
                          {isEn ? "Deposit Returned:" : "Deposit Dikembalikan:"}
                        </span>{" "}
                        {formatIDR(detail.depositRefundAmount)}
                      </div>
                    )}
                  </div>

                  {/* Action buttons inside detail */}
                  <div className="mt-3 flex flex-col gap-2">
                    {!detail.checkedInAt && (
                      <Button
                        type="button"
                        variant="success"
                        disabled={actionLoading === detail.id}
                        onClick={() => handleOwnerCheckIn(detail)}
                        className="w-full"
                      >
                        {actionLoading === detail.id && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                        {isEn ? "Confirm Tenant Check-In" : "Konfirmasi Check-In Penyewa"}
                      </Button>
                    )}

                    {detail.checkedInAt && !detail.checkedOutAt && (
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => {
                          setDetail(null);
                          setCheckoutTarget(detail);
                        }}
                        className="w-full"
                      >
                        {isEn ? "Inspect Room & Complete Check-Out" : "Inspeksi & Selesai Check-Out"}
                      </Button>
                    )}

                    {detail.status === "active" &&
                      !detail.checkedOutAt &&
                      !detail.checkOutRequestedAt &&
                      (!detail.terminationStatus ||
                        detail.terminationStatus === "NONE" ||
                        detail.terminationStatus === "REJECTED") && (
                        <Button
                          type="button"
                          variant="destructive"
                          onClick={() => {
                            setDetail(null);
                            setTerminationTarget(detail);
                            setTerminationReasonInput("");
                            setTerminationDamageInput("");
                          }}
                          className="w-full"
                        >
                          {isEn ? "Request Early Lease Termination" : "Ajukan Berhenti Sewa Dini"}
                        </Button>
                      )}
                  </div>

                  {/* Mutual Termination Status Card */}
                  {detail.terminationStatus === "REQUESTED" && (
                    <div className="mt-4 rounded-xl border border-[#EAD9A8] bg-[#FBF3DC] p-3.5 text-xs">
                      {detail.terminationRequestedBy === "TENANT" ? (
                        <div>
                          <div className="font-semibold text-[#8A6A1F]">
                            {isEn
                              ? "Tenant Requested Early Lease Termination"
                              : "Penyewa Mengajukan Penghentian Sewa Lebih Awal"}
                          </div>
                          <p className="mt-1 text-nk-text-muted">
                            {isEn ? "Reason:" : "Alasan:"} {detail.terminationReason}
                          </p>
                          <p className="mt-1 font-medium text-nk-text">
                            {isEn ? "Estimated prorated refund + deposit: " : "Estimasi refund prorata sisa sewa + deposit: "}
                            <span className="font-semibold tabular-nums text-[#2F6B3C]">
                              {formatIDR(detail.terminationRefundAmount || 0)}
                            </span>{" "}
                            {isEn ? "credited to Tenant Wallet." : "akan dikembalikan ke Dompet Penyewa."}
                          </p>
                          <div className="mt-3 flex gap-2">
                            <Button
                              type="button"
                              variant="success"
                              size="sm"
                              disabled={actionLoading === detail.id}
                              onClick={() => handleConfirmTermination(detail.id, "APPROVE")}
                            >
                              {actionLoading === detail.id && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                              {isEn ? "Approve Termination" : "Setujui Berhenti Sewa"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={actionLoading === detail.id}
                              onClick={() => {
                                setTermRejectTarget(detail);
                              }}
                            >
                              {to("reject")}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="font-semibold text-[#8A6A1F]">
                            {isEn
                              ? "Termination Request Awaiting Tenant Confirmation"
                              : "Permohonan Berhenti Sewa Menunggu Persetujuan Penyewa"}
                          </div>
                          <p className="mt-1 text-nk-text-muted">
                            {isEn ? "Reason:" : "Alasan:"} {detail.terminationReason}
                          </p>
                          <p className="mt-1 font-medium text-nk-text">
                            {isEn ? "Estimated refund to tenant: " : "Estimasi refund ke Penyewa: "}
                            <span className="font-semibold tabular-nums text-[#2F6B3C]">
                              {formatIDR(detail.terminationRefundAmount || 0)}
                            </span>
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {detail.status === "approved-awaiting-payment" && (
                <div className="mt-5 border-t border-nk-border pt-4">
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={actionLoading === detail.id}
                    onClick={() => {
                      setCancelTarget(detail);
                      setCancelReason("");
                    }}
                    className="w-full"
                  >
                    {isEn ? "Cancel Booking (Unpaid)" : "Batalkan Booking (Belum Dibayar)"}
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Confirm Checkout */}
      <Dialog open={checkoutTarget !== null} onOpenChange={(o) => !o && setCheckoutTarget(null)}>
        <DialogContent className="max-w-md">
          {checkoutTarget && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {isEn ? "Room Inspection & Check-Out Confirmation" : "Inspeksi Kamar & Konfirmasi Check-Out"}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {checkoutTarget.applicantName} · {checkoutTarget.propertyName} ({checkoutTarget.roomNumber})
                </DialogDescription>
              </DialogHeader>

              {checkoutTarget.refundBankInfo && (
                <div className="mt-2 space-y-1 rounded-lg border border-nk-border bg-nk-section/50 p-3 text-xs tabular-nums text-nk-text-muted">
                  <p className="font-semibold text-nk-text">
                    {isEn ? "Deposit Refund Bank Account:" : "Rekening Tujuan Pengembalian Deposit:"}
                  </p>
                  <p>Bank: {checkoutTarget.refundBankInfo.bankName || "-"}</p>
                  <p>{isEn ? "Account No:" : "No. Rek:"} {checkoutTarget.refundBankInfo.accountNumber || "-"}</p>
                  <p>{isEn ? "Account Holder:" : "Atas Nama:"} {checkoutTarget.refundBankInfo.accountHolder || "-"}</p>
                </div>
              )}

              <form onSubmit={handleOwnerConfirmCheckout} className="mt-3 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="checkout-inspection-notes" className="text-xs font-medium text-nk-text">
                    {isEn ? "Room Inspection Notes" : "Catatan Hasil Inspeksi Kamar"}
                  </Label>
                  <Textarea
                    id="checkout-inspection-notes"
                    rows={3}
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder={
                      isEn
                        ? "e.g. Room is clean and in good condition, keys & remote returned."
                        : "Contoh: Kamar dalam kondisi baik, kunci dan remote AC lengkap."
                    }
                    className="bg-nk-surface text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="checkout-deposit-refund" className="text-xs font-medium text-nk-text">
                    {isEn ? "Deposit Refund Amount (IDR)" : "Nominal Deposit yang Dikembalikan (Rp)"}
                  </Label>
                  <Input
                    id="checkout-deposit-refund"
                    type="number"
                    min="0"
                    value={depositRefundAmount}
                    onChange={(e) => setDepositRefundAmount(e.target.value)}
                    placeholder={isEn ? "e.g. 500000" : "Contoh: 500000"}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="checkout-room-status" className="text-xs font-medium text-nk-text">
                    {isEn ? "Room Status After Check-Out" : "Status Unit Kamar Setelah Check-Out"}
                  </Label>
                  <Select
                    value={roomStatusAfterCheckout}
                    onValueChange={(v) => v && setRoomStatusAfterCheckout(v as "AVAILABLE" | "MAINTENANCE")}
                    items={roomStatusAfterCheckoutOptions}
                  >
                    <SelectTrigger id="checkout-room-status" className="w-full bg-nk-surface text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roomStatusAfterCheckoutOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCheckoutTarget(null)}
                    disabled={isSubmittingCheckout}
                  >
                    {isEn ? "Cancel" : "Batal"}
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={isSubmittingCheckout}>
                    {isSubmittingCheckout && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                    {isEn ? "Complete Check-Out" : "Selesaikan Check-Out"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {termReviewTarget && (
        <TerminationReviewDialog
          open
          onOpenChange={(o) => !o && setTermReviewTarget(null)}
          isEn={isEn}
          rolePerspective="owner"
          subtitle={`${termReviewTarget.applicantName} · ${termReviewTarget.propertyName} (${termReviewTarget.roomNumber}) · #${termReviewTarget.code || termReviewTarget.id}`}
          reason={termReviewTarget.terminationReason}
          refundAmount={termReviewTarget.terminationRefundAmount}
          isLoading={actionLoading === termReviewTarget.id}
          onApprove={() => handleConfirmTermination(termReviewTarget.id, "APPROVE")}
          onOpenReject={() => {
            const target = termReviewTarget;
            setTermReviewTarget(null);
            setTermRejectTarget(target);
          }}
        />
      )}

      {/* Modal Reject */}
      <Dialog open={rejectTarget !== null} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent className="max-w-sm">
          {rejectTarget && (
            <>
              <DialogHeader>
                <DialogTitle>{t("rejectTitle")}</DialogTitle>
                <DialogDescription className="text-xs">
                  {rejectTarget.applicantName} · {rejectTarget.propertyName} ({rejectTarget.roomNumber})
                </DialogDescription>
              </DialogHeader>
              <div className="mt-2 space-y-2">
                <Label htmlFor="reject-reason" className="text-xs font-medium text-nk-text">
                  {t("rejectReason")}
                </Label>
                <Textarea
                  id="reject-reason"
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="resize-none bg-nk-surface"
                />
              </div>
              <Button
                type="button"
                variant="primary"
                disabled={actionLoading === rejectTarget.id || rejectReason.trim().length < 3}
                onClick={handleReject}
                className="mt-3 w-full bg-[#9C3B32] hover:bg-[#7F2F28]"
              >
                {actionLoading === rejectTarget.id && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {t("rejectConfirm")}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Owner Ajukan Berhenti Sewa Dini */}
      <Dialog open={terminationTarget !== null} onOpenChange={(o) => !o && setTerminationTarget(null)}>
        <DialogContent className="max-w-md">
          {terminationTarget && (
            <>
              <DialogHeader>
                <DialogTitle>{isEn ? "Request Early Termination" : "Ajukan Berhenti Sewa Dini"}</DialogTitle>
                <DialogDescription className="text-xs">
                  {terminationTarget.applicantName} · {terminationTarget.propertyName} ({terminationTarget.roomNumber})
                </DialogDescription>
              </DialogHeader>
              <p className="mt-2 rounded-lg border border-[#EAD9A8] bg-[#FBF3DC] p-3 text-xs text-[#8A6A1F]">
                {isEn
                  ? "The system automatically computes prorated rent + deposit refund for mutual tenant confirmation."
                  : "Sistem otomatis menghitung refund prorata sisa sewa + uang jaminan untuk disetujui bersama oleh penyewa."}
              </p>
              <form onSubmit={handleOwnerRequestTermination} className="mt-3 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="owner-term-reason" className="text-xs font-medium text-nk-text">
                    {isEn ? "Reason for Early Termination *" : "Alasan Penghentian Sewa *"}
                  </Label>
                  <Textarea
                    id="owner-term-reason"
                    rows={3}
                    required
                    minLength={5}
                    value={terminationReasonInput}
                    onChange={(e) => setTerminationReasonInput(e.target.value)}
                    placeholder={
                      isEn
                        ? "e.g. Urgent room maintenance or mutual lease termination."
                        : "Contoh: Perbaikan struktur darurat kamar atau kesepakatan pengosongan unit."
                    }
                    className="bg-nk-surface text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="owner-term-damage" className="text-xs font-medium text-nk-text">
                    {isEn ? "Damage Deduction from Deposit (Optional, IDR)" : "Potongan Kerusakan dari Deposit (Opsional, Rp)"}
                  </Label>
                  <Input
                    id="owner-term-damage"
                    type="number"
                    min="0"
                    value={terminationDamageInput}
                    onChange={(e) => setTerminationDamageInput(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmittingTermination}
                    onClick={() => setTerminationTarget(null)}
                  >
                    {isEn ? "Cancel" : "Batal"}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSubmittingTermination || terminationReasonInput.trim().length < 5}
                    className="bg-[#9C3B32] hover:bg-[#7F2F28]"
                  >
                    {isSubmittingTermination && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                    {isEn ? "Send Request to Tenant" : "Kirim Permohonan ke Penyewa"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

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
          isLoading={actionLoading === termRejectTarget.id}
          onConfirm={(reason) => handleConfirmTermination(termRejectTarget.id, "REJECT", reason)}
        />
      )}

      {/* Modal Batalkan Booking Sebelum Bayar */}
      <Dialog open={cancelTarget !== null} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-sm">
          {cancelTarget && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {isEn ? "Cancel Unpaid Booking" : "Batalkan Booking Belum Dibayar"}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {cancelTarget.applicantName} · {cancelTarget.propertyName} ({cancelTarget.roomNumber})
                </DialogDescription>
              </DialogHeader>
              <div className="mt-2 space-y-1.5">
                <Label htmlFor="owner-cancel-reason" className="text-xs font-medium text-nk-text">
                  {isEn ? "Cancellation Reason (Optional)" : "Alasan Pembatalan (Opsional)"}
                </Label>
                <Textarea
                  id="owner-cancel-reason"
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder={
                    isEn
                      ? "e.g. Payment deadline expired / room reassigned."
                      : "Contoh: Batas waktu pembayaran telah lewat / kamar dialihkan."
                  }
                  className="resize-none bg-nk-surface text-xs"
                />
              </div>
              <DialogFooter className="mt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCancelTarget(null)}
                >
                  {isEn ? "Cancel" : "Batal"}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={actionLoading === cancelTarget.id}
                  onClick={handleOwnerCancelBooking}
                  className="bg-[#9C3B32] hover:bg-[#7F2F28]"
                >
                  {actionLoading === cancelTarget.id && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                  {isEn ? "Yes, Cancel Booking" : "Ya, Batalkan Booking"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
