"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import type { Booking, BookingStatus } from "@/lib/data/types";
import { formatIDR } from "@/lib/utils";

type Tab = "all" | "pending" | "processing" | "done" | "rejected";

function mapDbBooking(b: any): Booking {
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
    roomType: b.roomType?.name || "Kamar Reguler",
    roomId: b.roomUnitId || b.roomTypeId || "",
    roomNumber: b.roomUnit?.number || "-",
    startDate: typeof b.startDate === "string" ? b.startDate.slice(0, 10) : new Date(b.startDate).toISOString().slice(0, 10),
    note: b.note || undefined,
    status: statusMap[b.status] || "pending",
    statusNote: b.statusNote || undefined,
    applicantName: b.applicant?.fullName || "Pemohon",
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
    terminationStatus: b.terminationStatus || "NONE",
    terminationRequestedBy: b.terminationRequestedBy || null,
    terminationReason: b.terminationReason || null,
    terminationRefundAmount: b.terminationRefundAmount ? Number(b.terminationRefundAmount) : null,
  };
}

function statusBadge(b: Booking, tr: Record<string, string>) {
  switch (b.status) {
    case "pending":
      return <StatusBadge color="yellow">{tr.pending}</StatusBadge>;
    case "approved-awaiting-payment":
      return <StatusBadge color="blue">{tr.awaitPay}</StatusBadge>;
    case "active":
      if (b.checkedOutAt) {
        return <StatusBadge color="gray">Selesai Check-out</StatusBadge>;
      }
      if (b.terminationStatus === "REQUESTED") {
        return (
          <StatusBadge color="yellow">
            {b.terminationRequestedBy === "TENANT"
              ? "Minta Berhenti Sewa"
              : "Menunggu Setuju Berhenti"}
          </StatusBadge>
        );
      }
      if (b.checkOutRequestedAt) {
        return <StatusBadge color="yellow">Pengajuan Check-out</StatusBadge>;
      }
      if (b.checkedInAt) {
        return <StatusBadge color="green">Sudah Check-in</StatusBadge>;
      }
      return <StatusBadge color="blue">Menunggu Check-in</StatusBadge>;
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
  const [tab, setTab] = useState<Tab>("all");
  const [detail, setDetail] = useState<Booking | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Booking | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [bookingsList, setBookingsList] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchBookings = () => {
    setIsLoading(true);
    fetch("/api/bookings?as=owner")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const raw = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.items) ? json.data.items : null;
        if (raw) {
          const dbItems = raw.map(mapDbBooking);
          setBookingsList(dbItems);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const filtered = useMemo(() => {
    switch (tab) {
      case "pending":
        return bookingsList.filter((b) => b.status === "pending");
      case "processing":
        return bookingsList.filter((b) => b.status === "approved-awaiting-payment");
      case "done":
        return bookingsList.filter((b) => b.status === "active");
      case "rejected":
        return bookingsList.filter((b) => ["rejected", "expired", "cancelled"].includes(b.status));
      default:
        return bookingsList;
    }
  }, [tab, bookingsList]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "all", label: t("tabAll") },
    { id: "pending", label: t("tabPending") },
    { id: "processing", label: t("tabProcessing") },
    { id: "done", label: t("tabDone") },
    { id: "rejected", label: t("tabRejected") },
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
        throw new Error(data?.error?.message || data?.message || "Gagal menyetujui booking");
      }
      setBookingsList((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, status: "approved-awaiting-payment" } : b))
      );
      toast.success(`Booking untuk ${booking.applicantName} berhasil disetujui!`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menyetujui booking."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      toast.error("Alasan penolakan minimal 3 karakter.");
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
        throw new Error(data?.error?.message || data?.message || "Gagal menolak booking");
      }
      setBookingsList((prev) =>
        prev.map((b) => (b.id === rejectTarget.id ? { ...b, status: "rejected", statusNote: rejectReason.trim() } : b))
      );
      toast.success(`Booking untuk ${rejectTarget.applicantName} telah ditolak.`);
      setRejectTarget(null);
      setRejectReason("");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menolak booking."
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
  const [termRejectReason, setTermRejectReason] = useState("");

  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const pendingAttentionBookings = useMemo(
    () =>
      bookingsList.filter(
        (b) =>
          b.status === "active" &&
          !b.checkedOutAt &&
          ((b.terminationStatus === "REQUESTED" && b.terminationRequestedBy === "TENANT") ||
            Boolean(b.checkOutRequestedAt))
      ),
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
        throw new Error(data?.error?.message || data?.message || "Gagal mengonfirmasi check-in");
      }
      const nowIso = new Date().toISOString();
      setBookingsList((prev) =>
        prev.map((item) => (item.id === b.id ? { ...item, checkedInAt: nowIso } : item))
      );
      if (detail && detail.id === b.id) {
        setDetail({ ...detail, checkedInAt: nowIso });
      }
      toast.success(`Check-in untuk ${b.applicantName} berhasil dikonfirmasi!`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengonfirmasi check-in."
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
        throw new Error(data?.error?.message || data?.message || "Gagal menyelesaikan check-out");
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
        `Check-out untuk ${checkoutTarget.applicantName} selesai dan unit kamar disetel ke ${roomStatusAfterCheckout}!`
      );
      setCheckoutTarget(null);
      setInspectionNotes("");
      setDepositRefundAmount("");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menyelesaikan check-out."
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
      const res = await fetch(`/api/bookings/${bookingId}/terminate-confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(rejectionReason?.trim() ? { rejectionReason: rejectionReason.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || data?.message || "Gagal memproses permohonan");
      }
      toast.success(
        action === "APPROVE"
          ? "Penghentian sewa disetujui! Kamar telah tersedia kembali dan refund dikembalikan ke dompet penyewa."
          : "Permohonan penghentian sewa ditolak."
      );
      setDetail(null);
      setTermRejectTarget(null);
      setTermRejectReason("");
      fetchBookings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setActionLoading(null);
    }
  };

  const handleOwnerRequestTermination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminationTarget) return;
    if (terminationReasonInput.trim().length < 5) {
      toast.error("Alasan berhenti sewa minimal 5 karakter.");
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
        throw new Error(data?.error?.message || data?.message || "Gagal mengajukan penghentian sewa");
      }
      toast.success("Permohonan berhenti sewa dikirim ke penyewa. Menunggu konfirmasi penyewa.");
      setTerminationTarget(null);
      setTerminationReasonInput("");
      setTerminationDamageInput("");
      fetchBookings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan");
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
        throw new Error(data?.error?.message || data?.message || "Gagal membatalkan booking");
      }
      setBookingsList((prev) =>
        prev.map((b) =>
          b.id === cancelTarget.id
            ? { ...b, status: "cancelled", statusNote: cancelReason.trim() || b.statusNote }
            : b
        )
      );
      toast.success(`Booking ${cancelTarget.code || cancelTarget.id} telah dibatalkan.`);
      setCancelTarget(null);
      setCancelReason("");
      setDetail(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setActionLoading(null);
    }
  };

  const payStatusColor = { berhasil: "green", gagal: "red", pending: "yellow" } as const;

  return (
    <DashboardShell role="owner">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-medium tracking-tight text-nk-text">{t("title")}</h1>
        {isLoading && <Loader2 className="size-4 animate-spin text-nk-text-muted" />}
      </div>

      {pendingAttentionBookings.length > 0 && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {pendingAttentionBookings.length} permohonan pembatalan sewa / check-out dari penyewa menunggu tinjauan Anda
              </p>
              <p className="mt-0.5 text-amber-900/80">
                {pendingAttentionBookings
                  .slice(0, 2)
                  .map((b) => `${b.applicantName} (#${b.code || b.id})`)
                  .join(" · ")}
                {pendingAttentionBookings.length > 2 ? ` dan ${pendingAttentionBookings.length - 2} lainnya` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDetail(pendingAttentionBookings[0])}
            className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-950"
          >
            Tinjau Sekarang
          </button>
        </div>
      )}

      {/* tab filter */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="no-scrollbar mb-5 flex h-auto w-fit gap-1 overflow-x-auto rounded-lg border border-nk-border bg-nk-surface p-1">
          {tabs.map((tab2) => (
            <TabsTrigger
              key={tab2.id}
              value={tab2.id}
              className="whitespace-nowrap rounded-md px-3.5 py-2 text-sm font-normal transition-colors data-[state=active]:bg-nk-accent data-[state=active]:font-medium data-[state=active]:text-nk-text-inverse data-[state=inactive]:text-nk-text-muted hover:data-[state=inactive]:text-nk-text"
            >
              {tab2.label}
            </TabsTrigger>
          ))}
        </TabsList>

      {/* desktop: tabel / mobile: card list */}
      <div className="hidden overflow-hidden rounded-lg border border-nk-border bg-nk-surface lg:block">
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
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-xs text-nk-text-muted">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="size-4 animate-spin text-nk-accent" />
                    <span>Memuat data booking...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-xs text-nk-text-muted">
                  Tidak ada pengajuan sewa.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((b) => (
                <TableRow key={b.id} className="border-b border-nk-border last:border-b-0">
                  <TableCell className="px-4 py-3">
                    <p className="font-medium text-nk-text">{b.applicantName}</p>
                    <p className="font-mono text-xs text-nk-text-muted">{b.code || b.id}</p>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-nk-text">
                    {b.propertyName}
                    <span className="block text-xs text-nk-text-muted">
                      {b.roomType} ({b.roomNumber})
                    </span>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-nk-text-muted">
                    {new Date(b.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                  </TableCell>
                  <TableCell className="px-4 py-3">{statusBadge(b, tr)}</TableCell>
                  <TableCell className="px-4 py-3">
                    {b.status === "pending" ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={actionLoading === b.id}
                          onClick={() => handleApprove(b)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#2F6B3C] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                        >
                          {actionLoading === b.id && <Loader2 className="size-3 animate-spin" />}
                          {to("approve")}
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading === b.id}
                          onClick={() => setRejectTarget(b)}
                          className="rounded-md border border-[#EBC4C0] px-3 py-1.5 text-xs font-medium text-[#9C3B32] transition-colors hover:bg-[#FAEAE8] active:scale-[0.98] disabled:opacity-50"
                        >
                          {to("reject")}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDetail(b)}
                        className="rounded-md border border-nk-border px-3 py-1.5 text-xs text-nk-text transition-colors hover:bg-nk-warm"
                      >
                        {t("viewDetail")}
                      </button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* mobile card list */}
      <div className="flex flex-col gap-3 lg:hidden">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-nk-border bg-nk-surface/50 p-8 text-center text-xs text-nk-text-muted">
            <Loader2 className="size-4 animate-spin text-nk-accent" />
            <span>Memuat data booking...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-nk-border bg-nk-surface/50 p-8 text-center text-xs text-nk-text-muted">
            Tidak ada pengajuan sewa.
          </div>
        ) : (
          filtered.map((b) => (
            <article key={b.id} className="rounded-lg border border-nk-border bg-nk-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-nk-text">{b.applicantName}</p>
                  <p className="truncate text-xs text-nk-text-muted">
                    {b.propertyName} · {b.roomType} ({b.roomNumber})
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-nk-text-muted">
                    {b.code || b.id}
                  </p>
                  <p className="mt-0.5 text-xs text-nk-text-muted">
                    {new Date(b.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                </div>
                {statusBadge(b, tr)}
              </div>
              <div className="mt-3 flex gap-2">
                {b.status === "pending" ? (
                  <>
                    <button
                      type="button"
                      disabled={actionLoading === b.id}
                      onClick={() => handleApprove(b)}
                      className="flex flex-1 items-center justify-center gap-1 rounded-md bg-[#2F6B3C] px-3 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {actionLoading === b.id && <Loader2 className="size-3 animate-spin" />}
                      {to("approve")}
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading === b.id}
                      onClick={() => setRejectTarget(b)}
                      className="flex-1 rounded-md border border-[#EBC4C0] px-3 py-2 text-xs font-medium text-[#9C3B32] transition-colors hover:bg-[#FAEAE8] disabled:opacity-50"
                    >
                      {to("reject")}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDetail(b)}
                    className="w-full rounded-md border border-nk-border px-3 py-2 text-xs text-nk-text transition-colors hover:bg-nk-warm"
                  >
                    {t("viewDetail")}
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      </Tabs>

      {/* modal detail */}
      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-lg">
        {detail && (
          <>
            <h2 className="pr-8 text-lg font-medium text-nk-text">{t("detailTitle")}</h2>
            <p className="mt-0.5 font-mono text-xs text-nk-text-muted">{detail.code || detail.id}</p>

            <h3 className="mb-2 mt-5 text-sm font-medium text-nk-text">{t("applicant")}</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-nk-text-muted">{t("colName")}</dt>
              <dd className="text-right font-medium text-nk-text">{detail.applicantName}</dd>
              <dt className="text-nk-text-muted">Telepon</dt>
              <dd className="text-right text-nk-text">{detail.applicantPhone}</dd>
              <dt className="text-nk-text-muted">Email</dt>
              <dd className="truncate text-right text-nk-text">{detail.applicantEmail}</dd>
            </dl>

            <h3 className="mb-2 mt-5 text-sm font-medium text-nk-text">{t("requested")}</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-nk-text-muted">{t("colProperty")}</dt>
              <dd className="text-right font-medium text-nk-text">
                {detail.propertyName} · {detail.roomType} ({detail.roomNumber})
              </dd>
              <dt className="text-nk-text-muted">{tb("startDate")}</dt>
              <dd className="text-right text-nk-text">{detail.startDate}</dd>
              <dt className="text-nk-text-muted">Harga</dt>
              <dd className="text-right text-nk-text">{formatIDR(detail.monthlyPrice)}/bln</dd>
            </dl>

            <h3 className="mb-3 mt-5 text-sm font-medium text-nk-text">{t("timeline")}</h3>
            <ol className="flex flex-col gap-0">
              {stages.map((stage) => {
                const hit = detail.timeline.find((tl) => tl.stage === stage);
                return (
                  <li key={stage} className="flex items-center gap-3">
                    <span className={`size-2 shrink-0 rounded-full ${hit ? "bg-nk-accent" : "bg-nk-border"}`} aria-hidden="true" />
                    <span className={hit ? "text-sm text-nk-text" : "text-sm text-nk-text-muted/50"}>
                      {stageLabels[stage]}
                      {hit && (
                        <span className="ml-2 text-xs text-nk-text-muted">
                          {new Date(hit.at).toLocaleString("id-ID")}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>

            <h3 className="mb-2 mt-5 text-sm font-medium text-nk-text">{t("payments")}</h3>
            {detail.payments?.length ? (
              <ul className="flex flex-col gap-2">
                {detail.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between rounded-md border border-nk-border px-3 py-2 text-sm">
                    <span className="font-mono text-xs text-nk-text-muted">{p.id}</span>
                    <span className="text-nk-text">{formatIDR(p.amount)}</span>
                    <StatusBadge color={payStatusColor[p.status]}>
                      {p.status === "berhasil" ? t("payBerhasil") : p.status === "gagal" ? t("payGagal") : t("payPending")}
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
                <h3 className="mb-2 text-sm font-medium text-nk-text">Status Check-in & Check-out</h3>
                <div className="rounded-lg border border-nk-border bg-nk-section/40 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-nk-text-muted">Status Kedatangan:</span>
                    {detail.checkedOutAt ? (
                      <span className="font-medium text-nk-text-muted">
                        Sudah Check-out ({new Date(detail.checkedOutAt).toLocaleDateString("id-ID")})
                      </span>
                    ) : detail.checkOutRequestedAt ? (
                      <span className="font-medium text-amber-700">
                        Pengajuan Check-out ({detail.checkOutDate ? new Date(detail.checkOutDate).toLocaleDateString("id-ID") : "-"})
                      </span>
                    ) : detail.checkedInAt ? (
                      <span className="font-medium text-emerald-700">
                        Sudah Check-in ({new Date(detail.checkedInAt).toLocaleDateString("id-ID")})
                      </span>
                    ) : (
                      <span className="font-medium text-blue-700">Belum Check-in</span>
                    )}
                  </div>

                  {detail.checkInNotes && (
                    <p className="text-nk-text-muted">
                      <span className="font-semibold text-nk-text">Catatan Check-in:</span> {detail.checkInNotes}
                    </p>
                  )}

                  {detail.checkOutNotes && (
                    <p className="text-nk-text-muted">
                      <span className="font-semibold text-nk-text">Catatan Check-out:</span> {detail.checkOutNotes}
                    </p>
                  )}

                  {detail.refundBankInfo && (
                    <div className="border-t border-nk-border pt-2 text-nk-text-muted">
                      <span className="font-semibold text-nk-text">Rekening Refund:</span>{" "}
                      {detail.refundBankInfo.bankName || "-"} {detail.refundBankInfo.accountNumber || "-"} (a/n {detail.refundBankInfo.accountHolder || "-"})
                    </div>
                  )}

                  {detail.inspectionNotes && (
                    <div className="border-t border-nk-border pt-2 text-nk-text-muted">
                      <span className="font-semibold text-nk-text">Hasil Inspeksi:</span> {detail.inspectionNotes}
                    </div>
                  )}

                  {detail.depositRefundAmount != null && (
                    <div className="text-nk-text-muted">
                      <span className="font-semibold text-nk-text">Deposit Dikembalikan:</span> {formatIDR(detail.depositRefundAmount)}
                    </div>
                  )}
                </div>

                {/* Action buttons inside detail */}
                <div className="mt-3 flex flex-col gap-2">
                  {!detail.checkedInAt && (
                    <button
                      type="button"
                      disabled={actionLoading === detail.id}
                      onClick={() => handleOwnerCheckIn(detail)}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition disabled:opacity-50"
                    >
                      {actionLoading === detail.id && <Loader2 className="size-3.5 animate-spin" />}
                      Konfirmasi Check-In Penyewa
                    </button>
                  )}

                  {detail.checkedInAt && !detail.checkedOutAt && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetail(null);
                        setCheckoutTarget(detail);
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-nk-accent px-4 py-2.5 text-xs font-semibold text-nk-text-inverse hover:opacity-90 transition"
                    >
                      Inspeksi & Selesai Check-Out
                    </button>
                  )}

                  {detail.status === "active" &&
                    !detail.checkedOutAt &&
                    !detail.checkOutRequestedAt &&
                    (!detail.terminationStatus ||
                      detail.terminationStatus === "NONE" ||
                      detail.terminationStatus === "REJECTED") && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetail(null);
                          setTerminationTarget(detail);
                          setTerminationReasonInput("");
                          setTerminationDamageInput("");
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition"
                      >
                        Ajukan Berhenti Sewa Dini
                      </button>
                    )}
                </div>

                {/* Mutual Termination Status Card */}
                {detail.terminationStatus === "REQUESTED" && (
                  <div className="mt-4 p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs">
                    {detail.terminationRequestedBy === "TENANT" ? (
                      <div>
                        <div className="font-semibold text-amber-900">
                          Penyewa Mengajukan Penghentian Sewa Lebih Awal
                        </div>
                        <p className="text-neutral-600 mt-1">Alasan: {detail.terminationReason}</p>
                        <p className="text-neutral-700 font-medium mt-1">
                          Estimasi refund prorata sisa sewa + deposit:{" "}
                          <span className="font-bold text-emerald-700">
                            {formatIDR(detail.terminationRefundAmount || 0)}
                          </span>{" "}
                          akan dikembalikan ke Dompet Penyewa.
                        </p>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={actionLoading === detail.id}
                            onClick={() => handleConfirmTermination(detail.id, "APPROVE")}
                            className="px-3 py-1.5 bg-emerald-600 text-white font-semibold rounded-md hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Setujui Berhenti Sewa
                          </button>
                          <button
                            type="button"
                            disabled={actionLoading === detail.id}
                            onClick={() => {
                              setTermRejectTarget(detail);
                              setTermRejectReason("");
                            }}
                            className="px-3 py-1.5 border border-neutral-300 bg-white font-semibold rounded-md hover:bg-neutral-50 disabled:opacity-50"
                          >
                            Tolak
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="font-semibold text-amber-900">
                          Permohonan Berhenti Sewa Menunggu Persetujuan Penyewa
                        </div>
                        <p className="text-neutral-600 mt-1">Alasan: {detail.terminationReason}</p>
                        <p className="text-neutral-700 font-medium mt-1">
                          Estimasi refund ke Penyewa:{" "}
                          <span className="font-bold text-emerald-700">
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
                <button
                  type="button"
                  disabled={actionLoading === detail.id}
                  onClick={() => {
                    setCancelTarget(detail);
                    setCancelReason("");
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8]/60 px-4 py-2.5 text-xs font-semibold text-[#9C3B32] hover:bg-[#FAEAE8] transition disabled:opacity-50"
                >
                  Batalkan Booking (Belum Dibayar)
                </button>
              </div>
            )}
          </>
        )}
      </DialogContent>
      </Dialog>

      {/* modal confirm checkout */}
      <Dialog open={checkoutTarget !== null} onOpenChange={(o) => !o && setCheckoutTarget(null)}>
        <DialogContent className="max-w-md">
          {checkoutTarget && (
            <>
              <h2 className="pr-8 text-lg font-medium text-nk-text">Inspeksi Kamar & Konfirmasi Check-Out</h2>
              <p className="mt-1 text-xs text-nk-text-muted">
                {checkoutTarget.applicantName} · {checkoutTarget.propertyName} ({checkoutTarget.roomNumber})
              </p>

              {checkoutTarget.refundBankInfo && (
                <div className="mt-3 rounded-md border border-nk-border bg-nk-section/40 p-2.5 text-xs text-nk-text-muted space-y-1">
                  <p className="font-semibold text-nk-text">Rekening Tujuan Pengembalian Deposit:</p>
                  <p>Bank: {checkoutTarget.refundBankInfo.bankName || "-"}</p>
                  <p>No. Rek: {checkoutTarget.refundBankInfo.accountNumber || "-"}</p>
                  <p>Atas Nama: {checkoutTarget.refundBankInfo.accountHolder || "-"}</p>
                </div>
              )}

              <form onSubmit={handleOwnerConfirmCheckout} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-nk-text mb-1">
                    Catatan Hasil Inspeksi Kamar
                  </label>
                  <textarea
                    rows={3}
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder="Contoh: Kamar dalam kondisi baik, kunci dan remote AC lengkap."
                    className="w-full rounded-md border border-nk-border bg-nk-surface px-3 py-2 text-xs text-nk-text focus:outline-none focus:ring-1 focus:ring-nk-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-nk-text mb-1">
                    Nominal Deposit yang Dikembalikan (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={depositRefundAmount}
                    onChange={(e) => setDepositRefundAmount(e.target.value)}
                    placeholder="Contoh: 500000"
                    className="w-full rounded-md border border-nk-border bg-nk-surface px-3 py-1.5 text-xs text-nk-text focus:outline-none focus:ring-1 focus:ring-nk-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-nk-text mb-1">
                    Status Unit Kamar Setelah Check-Out
                  </label>
                  <select
                    value={roomStatusAfterCheckout}
                    onChange={(e) => setRoomStatusAfterCheckout(e.target.value as "AVAILABLE" | "MAINTENANCE")}
                    className="w-full rounded-md border border-nk-border bg-nk-surface px-3 py-1.5 text-xs text-nk-text focus:outline-none focus:ring-1 focus:ring-nk-accent"
                  >
                    <option value="AVAILABLE">AVAILABLE (Langsung Siap Disewa)</option>
                    <option value="MAINTENANCE">MAINTENANCE (Perlu Pembersihan / Perbaikan)</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCheckoutTarget(null)}
                    disabled={isSubmittingCheckout}
                    className="rounded-md border border-nk-border px-3 py-1.5 text-xs font-medium text-nk-text hover:bg-nk-warm transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingCheckout}
                    className="flex items-center gap-1.5 rounded-md bg-nk-accent px-4 py-1.5 text-xs font-semibold text-nk-text-inverse hover:opacity-90 transition disabled:opacity-50"
                  >
                    {isSubmittingCheckout && <Loader2 className="size-3 animate-spin" />}
                    Selesaikan Check-Out
                  </button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* modal reject */}
      <Dialog open={rejectTarget !== null} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent className="max-w-sm">
        {rejectTarget && (
          <>
            <h2 className="pr-8 text-lg font-medium text-nk-text">{t("rejectTitle")}</h2>
            <p className="mt-1 text-sm text-nk-text-muted">
              {rejectTarget.applicantName} · {rejectTarget.propertyName} ({rejectTarget.roomNumber})
            </p>
            <label htmlFor="reject-reason" className="mt-5 block text-sm font-medium text-nk-text">
              {t("rejectReason")}
            </label>
            <textarea
              id="reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="mt-2 w-full resize-none rounded-lg border border-nk-border bg-nk-surface px-4 py-3 text-sm text-nk-text outline-none focus:border-nk-accent"
            />
            <button
              type="button"
              disabled={actionLoading === rejectTarget.id || rejectReason.trim().length < 3}
              onClick={handleReject}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#9C3B32] px-5 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {actionLoading === rejectTarget.id && <Loader2 className="size-4 animate-spin" />}
              {t("rejectConfirm")}
            </button>
          </>
        )}
      </DialogContent>
      </Dialog>

      {/* modal owner ajukan berhenti sewa dini */}
      <Dialog open={terminationTarget !== null} onOpenChange={(o) => !o && setTerminationTarget(null)}>
        <DialogContent className="max-w-md">
          {terminationTarget && (
            <>
              <h2 className="pr-8 text-lg font-medium text-nk-text">Ajukan Berhenti Sewa Dini</h2>
              <p className="mt-1 text-xs text-nk-text-muted">
                {terminationTarget.applicantName} · {terminationTarget.propertyName} ({terminationTarget.roomNumber})
              </p>
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Sistem otomatis menghitung refund prorata sisa sewa + uang jaminan untuk disetujui bersama oleh penyewa.
              </p>
              <form onSubmit={handleOwnerRequestTermination} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="owner-term-reason" className="mb-1 block text-xs font-medium text-nk-text">
                    Alasan Penghentian Sewa *
                  </label>
                  <textarea
                    id="owner-term-reason"
                    rows={3}
                    required
                    minLength={5}
                    value={terminationReasonInput}
                    onChange={(e) => setTerminationReasonInput(e.target.value)}
                    placeholder="Contoh: Perbaikan struktur darurat kamar atau kesepakatan pengosongan unit."
                    className="w-full rounded-md border border-nk-border bg-nk-surface px-3 py-2 text-xs text-nk-text focus:outline-none focus:ring-1 focus:ring-nk-accent"
                  />
                </div>
                <div>
                  <label htmlFor="owner-term-damage" className="mb-1 block text-xs font-medium text-nk-text">
                    Potongan Kerusakan dari Deposit (Opsional, Rp)
                  </label>
                  <input
                    id="owner-term-damage"
                    type="number"
                    min="0"
                    value={terminationDamageInput}
                    onChange={(e) => setTerminationDamageInput(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-md border border-nk-border bg-nk-surface px-3 py-1.5 text-xs text-nk-text focus:outline-none focus:ring-1 focus:ring-nk-accent"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingTermination}
                    onClick={() => setTerminationTarget(null)}
                    className="rounded-md border border-nk-border px-3 py-1.5 text-xs font-medium text-nk-text hover:bg-nk-warm"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingTermination || terminationReasonInput.trim().length < 5}
                    className="flex items-center gap-1.5 rounded-md bg-[#9C3B32] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {isSubmittingTermination && <Loader2 className="size-3 animate-spin" />}
                    Kirim Permohonan ke Penyewa
                  </button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* modal tolak permohonan berhenti sewa */}
      <Dialog open={termRejectTarget !== null} onOpenChange={(o) => !o && setTermRejectTarget(null)}>
        <DialogContent className="max-w-sm">
          {termRejectTarget && (
            <>
              <h2 className="pr-8 text-lg font-medium text-nk-text">Tolak Berhenti Sewa Dini</h2>
              <p className="mt-1 text-xs text-nk-text-muted">
                {termRejectTarget.applicantName} · #{termRejectTarget.code || termRejectTarget.id}
              </p>
              <label htmlFor="term-reject-reason" className="mt-4 block text-xs font-medium text-nk-text">
                Alasan Penolakan (Opsional)
              </label>
              <textarea
                id="term-reject-reason"
                rows={3}
                value={termRejectReason}
                onChange={(e) => setTermRejectReason(e.target.value)}
                placeholder="Contoh: Sesuai kesepakatan kontrak, pemberitahuan minimal 14 hari sebelumnya."
                className="mt-1.5 w-full resize-none rounded-lg border border-nk-border bg-nk-surface px-3 py-2 text-xs text-nk-text outline-none focus:border-nk-accent"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTermRejectTarget(null)}
                  className="rounded-md border border-nk-border px-3 py-1.5 text-xs font-medium text-nk-text hover:bg-nk-warm"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={actionLoading === termRejectTarget.id}
                  onClick={() => handleConfirmTermination(termRejectTarget.id, "REJECT", termRejectReason)}
                  className="flex items-center gap-1.5 rounded-md bg-[#9C3B32] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {actionLoading === termRejectTarget.id && <Loader2 className="size-3 animate-spin" />}
                  Konfirmasi Tolak
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* modal batalkan booking sebelum bayar */}
      <Dialog open={cancelTarget !== null} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-sm">
          {cancelTarget && (
            <>
              <h2 className="pr-8 text-lg font-medium text-nk-text">Batalkan Booking Belum Dibayar</h2>
              <p className="mt-1 text-xs text-nk-text-muted">
                {cancelTarget.applicantName} · {cancelTarget.propertyName} ({cancelTarget.roomNumber})
              </p>
              <label htmlFor="owner-cancel-reason" className="mt-4 block text-xs font-medium text-nk-text">
                Alasan Pembatalan (Opsional)
              </label>
              <textarea
                id="owner-cancel-reason"
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Contoh: Batas waktu pembayaran telah lewat / kamar dialihkan."
                className="mt-1.5 w-full resize-none rounded-lg border border-nk-border bg-nk-surface px-3 py-2 text-xs text-nk-text outline-none focus:border-nk-accent"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="rounded-md border border-nk-border px-3 py-1.5 text-xs font-medium text-nk-text hover:bg-nk-warm"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={actionLoading === cancelTarget.id}
                  onClick={handleOwnerCancelBooking}
                  className="flex items-center gap-1.5 rounded-md bg-[#9C3B32] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {actionLoading === cancelTarget.id && <Loader2 className="size-3 animate-spin" />}
                  Ya, Batalkan Booking
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}

