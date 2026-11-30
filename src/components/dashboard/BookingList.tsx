"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import type { Booking, BookingStatus } from "@/lib/data/types";
import { formatIDR, cn } from "@/lib/utils";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getKosImage } from "@/lib/kosImages";
import { needsTenantTerminationReview } from "@/lib/owner-bookings";
import {
  TerminationRejectDialog,
  TerminationReviewDialog,
  confirmTerminationApi,
} from "@/components/TerminationReviewDialogs";
import { toast } from "@/hooks/use-toast";
import {
  Calendar,
  CreditCard,
  DoorOpen,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  ExternalLink,
  MessageCircle,
  Search,
  Building2,
  ArrowRight,
  KeyRound,
  Loader2,
  User,
  Phone,
  Mail,
} from "lucide-react";

interface ApplicantBookingDto {
  id: string;
  code?: string | null;
  status: string;
  startDate?: string | null;
  createdAt?: string | null;
  approvedAt?: string | null;
  updatedAt?: string | null;
  propertyId?: string | null;
  property?: { slug?: string | null; name?: string | null; city?: string | null } | null;
  roomTypeId?: string | null;
  roomType?: { name?: string | null; pricePerMonth?: number | string | null } | null;
  roomUnitId?: string | null;
  roomUnit?: { number?: string | null } | null;
  applicant?: { fullName?: string | null; phone?: string | null; email?: string | null } | null;
  depositSnapshot?: number | string | null;
  monthlyPriceSnapshot?: number | string | null;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  terminationStatus?: string | null;
  terminationRequestedBy?: string | null;
  terminationReason?: string | null;
  terminationRefundAmount?: number | string | null;
}

function useCountdown(deadlineMin: number) {
  const [left, setLeft] = useState(deadlineMin * 60);
  useEffect(() => {
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function mapDbBooking(b: ApplicantBookingDto): Booking {
  const statusMap: Record<string, BookingStatus> = {
    PENDING: "pending",
    APPROVED_AWAITING_PAYMENT: "approved-awaiting-payment",
    ACTIVE: "active",
    REJECTED: "rejected",
    EXPIRED: "expired",
    CANCELLED: "cancelled",
    COMPLETED: "active",
  };

  return {
    id: b.code || b.id,
    code: b.code || undefined,
    propertySlug: b.property?.slug || b.propertyId || "",
    propertyName: b.property?.name || "Kost",
    city: b.property?.city || "Indonesia",
    roomType: b.roomType?.name || "Kamar",
    roomId: b.roomUnitId || b.roomTypeId || "",
    roomNumber: b.roomUnit?.number || "-",
    startDate: typeof b.startDate === "string" ? b.startDate.slice(0, 10) : "",
    status: statusMap[b.status] || "pending",
    applicantName: b.applicant?.fullName || "",
    applicantPhone: b.applicant?.phone || "",
    applicantEmail: b.applicant?.email || "",
    createdAt: typeof b.createdAt === "string" ? b.createdAt : new Date().toISOString(),
    payDeadlineMin: 1440,
    usesDp: Boolean(b.depositSnapshot),
    monthlyPrice: Number(b.monthlyPriceSnapshot || b.roomType?.pricePerMonth || 0),
    checkedInAt: b.checkedInAt || null,
    checkedOutAt: b.checkedOutAt || null,
    terminationStatus: b.terminationStatus || "NONE",
    terminationRequestedBy: b.terminationRequestedBy || null,
    terminationReason: b.terminationReason || null,
    terminationRefundAmount: b.terminationRefundAmount ? Number(b.terminationRefundAmount) : null,
    timeline: [
      { at: typeof b.createdAt === "string" ? b.createdAt.slice(0, 10) : "", stage: "diajukan" },
      ...(b.status === "APPROVED_AWAITING_PAYMENT" || b.status === "ACTIVE"
        ? [{ at: typeof b.approvedAt === "string" ? b.approvedAt.slice(0, 10) : "", stage: "disetujui" as const }]
        : []),
      ...(b.status === "ACTIVE"
        ? [{ at: typeof b.updatedAt === "string" ? b.updatedAt.slice(0, 10) : "", stage: "lunas" as const }]
        : []),
    ],
    payments: [],
  };
}

export default function BookingList() {
  const locale = useLocale();
  const router = useRouter();

  const [items, setItems] = useState<Booking[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [tab, setTab] = useState<"all" | "pending" | "awaiting" | "active" | "history">("all");
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [termReviewTarget, setTermReviewTarget] = useState<Booking | null>(null);
  const [termRejectTarget, setTermRejectTarget] = useState<Booking | null>(null);
  const [isConfirmingTerm, setIsConfirmingTerm] = useState(false);

  const isEn = locale === "en";

  const refreshApplicantBookings = () => {
    fetch("/api/bookings?as=applicant")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const rawList = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.data?.items)
          ? json.data.items
          : null;
        if (rawList) {
          setItems(rawList.map(mapDbBooking));
        }
      })
      .catch(() => {});
  };

  const handleConfirmTermination = async (
    bookingId: string,
    action: "APPROVE" | "REJECT",
    rejectionReason?: string
  ) => {
    if (isConfirmingTerm) return;
    setIsConfirmingTerm(true);
    try {
      await confirmTerminationApi(bookingId, action, rejectionReason);
      toast.success(
        action === "APPROVE"
          ? isEn
            ? "Early termination approved! Prorated refund has been credited to your wallet."
            : "Penghentian sewa disetujui! Dana refund telah masuk ke Saldo Dompet Anda."
          : isEn
            ? "Termination request rejected."
            : "Permohonan penghentian sewa ditolak."
      );
      setTermReviewTarget(null);
      setTermRejectTarget(null);
      setSelectedBooking(null);
      refreshApplicantBookings();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEn ? "An error occurred" : "Terjadi kesalahan");
    } finally {
      setIsConfirmingTerm(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!cancelTarget || isCancelling) return;
    setIsCancelling(true);
    try {
      const res = await fetch(`/api/bookings/${cancelTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "CANCELLED",
          ...(cancelReason.trim() ? { note: cancelReason.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || json?.message || "Gagal membatalkan booking");
      }
      setItems((prev) =>
        prev.map((b) =>
          b.id === cancelTarget.id
            ? { ...b, status: "cancelled", statusNote: cancelReason.trim() || b.statusNote }
            : b
        )
      );
      toast.success(`Pengajuan #${cancelTarget.id} berhasil dibatalkan.`);
      setCancelTarget(null);
      setCancelReason("");
      setSelectedBooking(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal membatalkan pengajuan.");
    } finally {
      setIsCancelling(false);
    }
  };

  const pendingTerminationBookings = useMemo(
    () => items.filter(needsTenantTerminationReview),
    [items]
  );

  useEffect(() => {
    refreshApplicantBookings();
  }, []);

  const counts = useMemo(() => {
    return {
      all: items.length,
      pending: items.filter((b) => b.status === "pending").length,
      awaiting: items.filter((b) => b.status === "approved-awaiting-payment").length,
      active: items.filter((b) => b.status === "active").length,
      history: items.filter((b) => ["rejected", "expired", "cancelled"].includes(b.status)).length,
    };
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((b) => {
      // Tab filter
      if (tab === "pending" && b.status !== "pending") return false;
      if (tab === "awaiting" && b.status !== "approved-awaiting-payment") return false;
      if (tab === "active" && b.status !== "active") return false;
      if (tab === "history" && !["rejected", "expired", "cancelled"].includes(b.status)) return false;

      // Search filter
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          b.propertyName.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          b.city.toLowerCase().includes(q) ||
          b.roomType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, tab, search]);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedId(code);
      toast.success("Kode booking berhasil disalin.");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error("Gagal menyalin kode booking.");
    }
  };

  const statCards = [
    {
      key: "all" as const,
      label: "Total Pengajuan",
      value: counts.all,
      sub: "Semua pesanan",
      tint: "bg-[#E8EFF8]",
      iconTint: "bg-[#D3E0F0] text-[#33517C]",
      icon: Building2,
    },
    {
      key: "pending" as const,
      label: "Menunggu Persetujuan",
      value: counts.pending,
      sub: "Menunggu pemilik",
      tint: "bg-[#FBF3DC]",
      iconTint: "bg-[#F3E3B8] text-[#8A6A1F]",
      icon: Clock,
    },
    {
      key: "awaiting" as const,
      label: "Menunggu Bayar",
      value: counts.awaiting,
      sub: "Perlu diselesaikan",
      tint: "bg-[#E8EFF8]",
      iconTint: "bg-[#D3E0F0] text-[#24508A]",
      icon: CreditCard,
    },
    {
      key: "active" as const,
      label: "Sewa Aktif (Lunas)",
      value: counts.active,
      sub: "Terverifikasi lunas",
      tint: "bg-[#E9F4EC]",
      iconTint: "bg-[#CFE8D6] text-[#2F6B3C]",
      icon: CheckCircle2,
    },
    {
      key: "history" as const,
      label: "Riwayat Selesai",
      value: counts.history,
      sub: "Selesai / Dibatalkan",
      tint: "bg-[#F3EDE6]",
      iconTint: "bg-nk-accent-subtle text-nk-accent",
      icon: Calendar,
    },
  ];

  return (
    <div className="w-full space-y-6">
      {pendingTerminationBookings.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAD9A8] bg-[#FBF3DC] px-4 py-3 text-xs text-[#8A6A1F]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {isEn
                  ? `${pendingTerminationBookings.length} early lease termination request(s) from the kost owner await your approval`
                  : `${pendingTerminationBookings.length} permohonan berhenti sewa dari pemilik kos menunggu persetujuan Anda`}
              </p>
              <p className="mt-0.5 opacity-90">
                {pendingTerminationBookings
                  .slice(0, 2)
                  .map((b) => `${b.propertyName} (#${b.code || b.id})`)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setTermReviewTarget(pendingTerminationBookings[0])}
          >
            {isEn ? "Review & Approve" : "Tinjau & Setujui"}
          </Button>
        </div>
      )}

      {/* Stats Cards Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {statCards.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setTab(s.key)}
            className={cn(
              "flex flex-col gap-1 overflow-hidden rounded-xl text-left ring-1 ring-foreground/10 transition-all hover:ring-nk-accent/40",
              s.tint,
              tab === s.key ? "ring-2 ring-nk-accent" : ""
            )}
          >
            <p className="px-4 pb-1 pt-3 text-xs font-semibold text-nk-text">{s.label}</p>
            <div className="flex flex-1 flex-col rounded-lg bg-nk-surface p-4 ring-1 ring-foreground/10">
              <div className="flex items-center gap-3">
                <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", s.iconTint)}>
                  <s.icon className="size-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                    {s.value}
                  </p>
                  <p className="truncate text-[11px] text-nk-text-muted">{s.sub}</p>
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-nk-border bg-nk-section/50 p-1">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              tab === "all"
                ? "bg-nk-surface text-nk-text shadow-sm"
                : "text-nk-text-muted hover:text-nk-text"
            )}
          >
            <span>Semua</span>
            <span className="rounded-full bg-nk-border px-1.5 py-0.5 text-[10px] font-semibold text-nk-text-muted">
              {counts.all}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("pending")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              tab === "pending"
                ? "bg-[#FBF3DC] text-[#8A6A1F] shadow-sm font-semibold"
                : "text-nk-text-muted hover:text-nk-text"
            )}
          >
            <span>Menunggu Persetujuan</span>
            {counts.pending > 0 && (
              <span className="rounded-full bg-[#F3E3B8] px-1.5 py-0.5 text-[10px] font-bold text-[#8A6A1F]">
                {counts.pending}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("awaiting")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              tab === "awaiting"
                ? "bg-[#E8EFF8] text-[#24508A] shadow-sm font-semibold"
                : "text-nk-text-muted hover:text-nk-text"
            )}
          >
            <span>Menunggu Bayar</span>
            {counts.awaiting > 0 && (
              <span className="rounded-full bg-[#D3E0F0] px-1.5 py-0.5 text-[10px] font-bold text-[#24508A]">
                {counts.awaiting}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("active")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              tab === "active"
                ? "bg-[#E9F4EC] text-[#2F6B3C] shadow-sm font-semibold"
                : "text-nk-text-muted hover:text-nk-text"
            )}
          >
            <span>Sewa Aktif (Lunas)</span>
            {counts.active > 0 && (
              <span className="rounded-full bg-[#CFE8D6] px-1.5 py-0.5 text-[10px] font-bold text-[#2F6B3C]">
                {counts.active}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              tab === "history"
                ? "bg-nk-surface text-nk-text shadow-sm font-semibold"
                : "text-nk-text-muted hover:text-nk-text"
            )}
          >
            <span>Riwayat</span>
            <span className="rounded-full bg-nk-border px-1.5 py-0.5 text-[10px] font-semibold text-nk-text-muted">
              {counts.history}
            </span>
          </button>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-nk-text-muted" />
          <input
            type="text"
            placeholder="Cari kos atau kode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-lg border border-nk-border bg-nk-surface pl-9 pr-3 text-xs text-nk-text outline-none placeholder:text-nk-text-muted focus:border-nk-accent"
          />
        </div>
      </div>

      {/* Booking List Container */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-nk-border bg-nk-surface/50 px-6 py-16 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-nk-warm text-nk-accent">
            <Building2 className="size-7" />
          </div>
          <h3 className="mt-4 text-base font-medium text-nk-text">Tidak ada pengajuan sewa</h3>
          <p className="mt-1.5 max-w-sm text-xs text-nk-text-muted">
            {search
              ? "Tidak ditemukan pengajuan sewa yang cocok dengan pencarian Anda."
              : "Anda belum memiliki pengajuan sewa dalam kategori ini. Temukan kos terverifikasi impian Anda sekarang."}
          </p>
          <Link
            href="/kost"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-nk-accent px-5 py-2.5 text-xs font-medium text-nk-text-inverse transition-opacity hover:opacity-90 active:scale-[0.99]"
          >
            <span>Jelajahi Kos Terverifikasi</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((booking) => (
            <BookingCardItem
              key={booking.id}
              booking={booking}
              onDetail={setSelectedBooking}
              onReviewTermination={setTermReviewTarget}
              onCancel={(b) => {
                setCancelTarget(b);
                setCancelReason("");
              }}
              copiedId={copiedId}
              onCopyId={copyCode}
            />
          ))}
        </div>
      )}

      {/* Detail Modal Dialog */}
      <Dialog open={Boolean(selectedBooking)} onOpenChange={(open) => !open && setSelectedBooking(null)}>
        {selectedBooking && (
          <DialogContent className="max-w-lg p-0 overflow-hidden sm:rounded-2xl">
            <DialogHeader className="border-b border-nk-border bg-nk-section/40 p-5">
              <div className="flex items-center justify-between">
                <span className="rounded-md border border-nk-border bg-nk-surface px-2.5 py-1 font-mono text-xs font-semibold text-nk-text">
                  #{selectedBooking.id}
                </span>
                <StatusBadge color={getStatusBadgeColor(selectedBooking.status)}>
                  {getStatusLabel(selectedBooking.status)}
                </StatusBadge>
              </div>
              <DialogTitle className="mt-2 text-lg font-semibold text-nk-text">
                {selectedBooking.propertyName}
              </DialogTitle>
              <p className="text-xs text-nk-text-muted flex items-center gap-1.5 mt-0.5">
                <MapPin className="size-3.5" />
                {selectedBooking.city}
              </p>
            </DialogHeader>

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {/* Stepper Timeline */}
              <div>
                <p className="text-xs font-medium text-nk-text-muted mb-3">Status Pengajuan</p>
                <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-nk-border">
                  <div className="relative">
                    <span className="absolute -left-6 top-0.5 flex size-4 items-center justify-center rounded-full bg-nk-accent text-white ring-4 ring-nk-bg">
                      <Check className="size-2.5" />
                    </span>
                    <p className="text-xs font-semibold text-nk-text">Pengajuan Diajukan</p>
                    <p className="text-[11px] text-nk-text-muted">
                      {selectedBooking.createdAt ? new Date(selectedBooking.createdAt).toLocaleString("id-ID", { dateStyle: "medium" }) : "-"}
                    </p>
                  </div>
                  <div className="relative">
                    <span className={cn(
                      "absolute -left-6 top-0.5 flex size-4 items-center justify-center rounded-full ring-4 ring-nk-bg",
                      selectedBooking.status !== "pending" && selectedBooking.status !== "rejected" && selectedBooking.status !== "cancelled"
                        ? "bg-nk-accent text-white"
                        : "bg-nk-border text-nk-text-muted"
                    )}>
                      <Check className="size-2.5" />
                    </span>
                    <p className="text-xs font-semibold text-nk-text">Disetujui Pemilik Kos</p>
                    <p className="text-[11px] text-nk-text-muted">
                      {selectedBooking.status === "pending"
                        ? "Menunggu konfirmasi pemilik kos"
                        : selectedBooking.status === "rejected"
                        ? "Pengajuan ditolak oleh pemilik"
                        : "Permintaan Anda telah disetujui"}
                    </p>
                  </div>
                  <div className="relative">
                    <span className={cn(
                      "absolute -left-6 top-0.5 flex size-4 items-center justify-center rounded-full ring-4 ring-nk-bg",
                      selectedBooking.status === "active"
                        ? "bg-emerald-600 text-white"
                        : selectedBooking.status === "approved-awaiting-payment"
                        ? "bg-amber-500 text-white animate-pulse"
                        : "bg-nk-border text-nk-text-muted"
                    )}>
                      <Check className="size-2.5" />
                    </span>
                    <p className="text-xs font-semibold text-nk-text">Pembayaran Sewa</p>
                    <p className="text-[11px] text-nk-text-muted">
                      {selectedBooking.status === "active"
                        ? "Pembayaran lunas terverifikasi"
                        : selectedBooking.status === "approved-awaiting-payment"
                        ? "Menunggu pembayaran via Midtrans"
                        : "Menunggu tahap persetujuan"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Rincian Kamar & Biaya */}
              <div className="rounded-xl border border-nk-border bg-nk-section/30 p-4 space-y-3">
                <p className="text-xs font-semibold text-nk-text">Rincian Kamar & Periode</p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-nk-text-muted block">Tipe Kamar:</span>
                    <span className="font-medium text-nk-text">{selectedBooking.roomType}</span>
                  </div>
                  <div>
                    <span className="text-nk-text-muted block">Nomor Kamar:</span>
                    <span className="font-medium text-nk-text">No. {selectedBooking.roomNumber}</span>
                  </div>
                  <div>
                    <span className="text-nk-text-muted block">Tanggal Mulai:</span>
                    <span className="font-medium text-nk-text">{selectedBooking.startDate || "-"}</span>
                  </div>
                  <div>
                    <span className="text-nk-text-muted block">Harga Sewa:</span>
                    <span className="font-medium text-nk-text">{formatIDR(selectedBooking.monthlyPrice)} / bln</span>
                  </div>
                </div>
              </div>

              {/* Rincian Pemohon */}
              <div className="rounded-xl border border-nk-border bg-nk-surface p-4 space-y-2 text-xs">
                <p className="font-semibold text-nk-text">Data Pemesan</p>
                <div className="flex items-center gap-2 text-nk-text-muted">
                  <User className="size-3.5" />
                  <span className="text-nk-text font-medium">{selectedBooking.applicantName || "Penyewa"}</span>
                </div>
                {selectedBooking.applicantPhone && (
                  <div className="flex items-center gap-2 text-nk-text-muted">
                    <Phone className="size-3.5" />
                    <span>{selectedBooking.applicantPhone}</span>
                  </div>
                )}
                {selectedBooking.applicantEmail && (
                  <div className="flex items-center gap-2 text-nk-text-muted">
                    <Mail className="size-3.5" />
                    <span>{selectedBooking.applicantEmail}</span>
                  </div>
                )}
              </div>

              {/* Actions in Dialog */}
              {selectedBooking.terminationStatus === "REQUESTED" && (
                <div className="rounded-xl border border-[#EAD9A8] bg-[#FBF3DC] p-3.5 text-xs">
                  {selectedBooking.terminationRequestedBy === "OWNER" ? (
                    <>
                      <p className="font-semibold text-[#8A6A1F]">
                        {isEn
                          ? "Owner Requested Early Lease Termination"
                          : "Pemilik Kos Mengajukan Berhenti Sewa Lebih Awal"}
                      </p>
                      <p className="mt-1 text-nk-text-muted">
                        {isEn ? "Reason:" : "Alasan:"} {selectedBooking.terminationReason || "-"}
                      </p>
                      <p className="mt-1 font-medium text-nk-text">
                        {isEn ? "Estimated prorated refund + deposit:" : "Estimasi refund prorata + deposit:"}{" "}
                        <span className="font-semibold tabular-nums text-[#2F6B3C]">
                          {formatIDR(selectedBooking.terminationRefundAmount || 0)}
                        </span>
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="success"
                          size="sm"
                          disabled={isConfirmingTerm}
                          onClick={() => handleConfirmTermination(selectedBooking.id, "APPROVE")}
                        >
                          {isConfirmingTerm && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                          {isEn ? "Approve & Receive Refund" : "Setujui & Terima Refund"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isConfirmingTerm}
                          onClick={() => {
                            setTermRejectTarget(selectedBooking);
                          }}
                        >
                          {isEn ? "Reject" : "Tolak"}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold text-[#8A6A1F]">
                        {isEn
                          ? "Early Stop Request Awaiting Owner Approval"
                          : "Permohonan Berhenti Sewa Menunggu Konfirmasi Pemilik"}
                      </p>
                      <p className="mt-1 text-nk-text-muted">
                        {isEn ? "Reason:" : "Alasan:"} {selectedBooking.terminationReason || "-"}
                      </p>
                    </>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2">
                {selectedBooking.status === "approved-awaiting-payment" && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBooking(null);
                      router.push(`/dashboard/bookings/${selectedBooking.id}/pay`);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-nk-accent px-4 py-3 text-sm font-medium text-nk-text-inverse transition-opacity hover:opacity-90 active:scale-[0.99]"
                  >
                    <CreditCard className="size-4" />
                    <span>Lanjutkan Pembayaran Sekarang</span>
                  </button>
                )}
                {selectedBooking.status === "active" && !selectedBooking.checkedInAt && !selectedBooking.checkedOutAt && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = selectedBooking.id;
                      setSelectedBooking(null);
                      router.push(`/tenant/contract?action=checkin&bookingId=${targetId}`);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-emerald-700 active:scale-[0.99]"
                  >
                    <KeyRound className="size-4" />
                    <span>Check-in Sekarang</span>
                  </button>
                )}
                {selectedBooking.status === "active" && selectedBooking.checkedInAt && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBooking(null);
                      router.push("/tenant/contract");
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-nk-accent px-4 py-3 text-sm font-medium text-nk-text-inverse transition-opacity hover:opacity-90 active:scale-[0.99]"
                  >
                    <ArrowRight className="size-4" />
                    <span>Buka Kontrak & Status Hunian</span>
                  </button>
                )}
                {(selectedBooking.status === "pending" || selectedBooking.status === "approved-awaiting-payment") && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelTarget(selectedBooking);
                      setCancelReason("");
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8]/60 px-4 py-2.5 text-xs font-semibold text-[#9C3B32] transition-colors hover:bg-[#FAEAE8]"
                  >
                    <XCircle className="size-3.5" />
                    <span>Batalkan Pengajuan Sewa</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="w-full rounded-lg border border-nk-border px-4 py-2.5 text-xs font-medium text-nk-text transition-colors hover:bg-nk-warm"
                >
                  Tutup Rincian
                </button>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Cancel Booking Confirmation Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        {cancelTarget && (
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Batalkan Pengajuan Sewa</DialogTitle>
            </DialogHeader>
            <p className="text-xs text-nk-text-muted">
              Anda yakin ingin membatalkan booking{" "}
              <span className="font-mono font-semibold text-nk-text">#{cancelTarget.id}</span> untuk{" "}
              <strong className="text-nk-text">{cancelTarget.propertyName}</strong>? Pemilik kos akan menerima notifikasi pembatalan ini.
            </p>
            <div className="mt-2">
              <label htmlFor="seeker-cancel-reason" className="mb-1 block text-xs font-medium text-nk-text">
                Alasan Pembatalan (Opsional)
              </label>
              <textarea
                id="seeker-cancel-reason"
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Contoh: Berubah jadwal atau memilih lokasi lain."
                className="w-full resize-none rounded-lg border border-nk-border bg-nk-surface px-3 py-2 text-xs text-nk-text outline-none focus:border-nk-accent"
              />
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setCancelTarget(null)}
                className="rounded-lg border border-nk-border px-3 py-1.5 text-xs font-medium text-nk-text hover:bg-nk-warm"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleCancelBooking}
                className="rounded-lg bg-[#9C3B32] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {isCancelling ? "Membatalkan..." : "Ya, Batalkan"}
              </button>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {termReviewTarget && (
        <TerminationReviewDialog
          open
          onOpenChange={(open) => !open && setTermReviewTarget(null)}
          isEn={isEn}
          rolePerspective="tenant"
          subtitle={`${termReviewTarget.propertyName} · #${termReviewTarget.code || termReviewTarget.id}`}
          reason={termReviewTarget.terminationReason}
          refundAmount={termReviewTarget.terminationRefundAmount}
          isLoading={isConfirmingTerm}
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
          onOpenChange={(open) => !open && setTermRejectTarget(null)}
          isEn={isEn}
          subtitle={`${termRejectTarget.propertyName} · #${termRejectTarget.code || termRejectTarget.id}`}
          placeholder={
            isEn
              ? "e.g. I would like to complete the agreed lease period."
              : "Contoh: Saya ingin menyelesaikan masa sewa sesuai kesepakatan awal."
          }
          isLoading={isConfirmingTerm}
          onConfirm={(reason) => handleConfirmTermination(termRejectTarget.id, "REJECT", reason)}
        />
      )}
    </div>
  );
}

function BookingCardItem({
  booking,
  onDetail,
  onReviewTermination,
  onCancel,
  copiedId,
  onCopyId,
}: {
  booking: Booking;
  onDetail: (b: Booking) => void;
  onReviewTermination: (b: Booking) => void;
  onCancel: (b: Booking) => void;
  copiedId: string | null;
  onCopyId: (id: string) => void;
}) {
  const router = useRouter();
  const countdown = useCountdown(booking.status === "approved-awaiting-payment" ? 1472 : 1080);
  const isAwaiting = booking.status === "approved-awaiting-payment";

  return (
    <article
      className={cn(
        "group relative flex flex-col gap-4 overflow-hidden rounded-xl border bg-nk-surface p-5 transition-all",
        isAwaiting
          ? "border-[#F3E3B8] ring-1 ring-[#F3E3B8]"
          : "border-nk-border hover:border-nk-accent/30"
      )}
    >
      {/* Header Info */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-nk-section sm:size-20">
            <img
              src={getKosImage(booking.propertySlug, "main")}
              alt={booking.propertyName}
              className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <span className="absolute bottom-1 left-1 rounded bg-nk-dark/75 px-1.5 py-0.5 text-[9px] font-medium text-white backdrop-blur-xs">
              {booking.city}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Link
                href={`/kost/${booking.propertySlug}`}
                className="group/link inline-flex items-center gap-1.5 text-base font-semibold text-nk-text hover:text-nk-accent"
              >
                <span className="truncate">{booking.propertyName}</span>
                <ExternalLink className="size-3 text-nk-text-muted group-hover/link:text-nk-accent" />
              </Link>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-nk-text-muted">
              <DoorOpen className="size-3.5 shrink-0" />
              <span>
                {booking.roomType} · No. {booking.roomNumber}
              </span>
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-nk-text">
              {formatIDR(booking.monthlyPrice)}{" "}
              <span className="text-xs font-normal text-nk-text-muted">/ bulan</span>
            </p>
          </div>
        </div>

        {/* Booking ID & Mulai tanggal */}
        <div className="flex shrink-0 flex-row items-center justify-between gap-1.5 sm:flex-col sm:items-end">
          <button
            type="button"
            onClick={() => onCopyId(booking.id)}
            title="Salin ID Booking"
            className="inline-flex items-center gap-1.5 rounded-md border border-nk-border bg-nk-section/60 px-2.5 py-1 font-mono text-xs font-semibold text-nk-text hover:bg-nk-warm"
          >
            <span>#{booking.id}</span>
            {copiedId === booking.id ? (
              <Check className="size-3 text-emerald-600" />
            ) : (
              <Copy className="size-3 text-nk-text-muted" />
            )}
          </button>
          <span className="inline-flex items-center gap-1 text-[11px] text-nk-text-muted">
            <Calendar className="size-3" />
            Mulai {booking.startDate || "Fleksibel"}
          </span>
        </div>
      </div>

      {/* Dual status boxes */}
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-nk-border bg-nk-bg p-3">
          <dt className="text-xs text-nk-text-muted">Status Pengajuan</dt>
          <dd className="mt-1.5">
            <StatusBadge color={getStatusBadgeColor(booking.status)}>
              {booking.status === "approved-awaiting-payment" ? "Disetujui Pemilik Kos" : getStatusLabel(booking.status)}
            </StatusBadge>
          </dd>
        </div>
        <div className="rounded-lg border border-nk-border bg-nk-bg p-3">
          <dt className="text-xs text-nk-text-muted">Status Pembayaran & Hunian</dt>
          <dd className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {booking.status === "active" ? (
              <>
                <StatusBadge color="green">Lunas</StatusBadge>
                {booking.checkedOutAt ? (
                  <StatusBadge color="gray">Sudah Check-out</StatusBadge>
                ) : booking.checkedInAt ? (
                  <StatusBadge color="green">Sudah Check-in</StatusBadge>
                ) : (
                  <StatusBadge color="blue">Belum Check-in</StatusBadge>
                )}
                {booking.terminationStatus === "REQUESTED" && (
                  <StatusBadge color="yellow">
                    {booking.terminationRequestedBy === "OWNER"
                      ? "Pemilik Minta Berhenti"
                      : "Minta Berhenti (Tunggu Pemilik)"}
                  </StatusBadge>
                )}
              </>
            ) : booking.status === "approved-awaiting-payment" ? (
              <StatusBadge color="yellow">Menunggu Pembayaran</StatusBadge>
            ) : booking.status === "pending" ? (
              <StatusBadge color="gray">Menunggu Persetujuan Kos</StatusBadge>
            ) : (
              <StatusBadge color="gray">Dibatalkan</StatusBadge>
            )}
          </dd>
        </div>
      </dl>

      {/* Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-nk-border pt-3">
        {isAwaiting ? (
          <div className="flex items-center gap-1.5 font-mono text-xs font-medium text-[#8A6A1F]">
            <Clock className="size-3.5 animate-pulse text-[#8A6A1F]" />
            <span>
              Selesaikan pembayaran: <strong>{countdown}</strong>
            </span>
          </div>
        ) : (
          <p className="text-xs text-nk-text-muted">
            Dibuat pada{" "}
            {booking.createdAt
              ? new Date(booking.createdAt).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "-"}
          </p>
        )}

        <div className="ml-auto flex items-center gap-2">
          {(booking.status === "pending" || isAwaiting) && (
            <button
              type="button"
              onClick={() => onCancel(booking)}
              className="rounded-lg border border-[#EBC4C0] bg-nk-surface px-3 py-1.5 text-xs font-medium text-[#9C3B32] transition-colors hover:bg-[#FAEAE8] active:scale-[0.99]"
            >
              Batalkan
            </button>
          )}

          <button
            type="button"
            onClick={() => onDetail(booking)}
            className="rounded-lg border border-nk-border bg-nk-surface px-3 py-1.5 text-xs font-medium text-nk-text transition-colors hover:bg-nk-warm active:scale-[0.99]"
          >
            Lihat Rincian
          </button>

          {isAwaiting && (
            <button
              type="button"
              onClick={() => router.push(`/dashboard/bookings/${booking.id}/pay`)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-nk-accent px-3.5 py-1.5 text-xs font-medium text-nk-text-inverse transition-opacity hover:opacity-90 active:scale-[0.99]"
            >
              <CreditCard className="size-3.5" />
              <span>Bayar Sekarang</span>
            </button>
          )}

          {needsTenantTerminationReview(booking) && (
            <button
              type="button"
              onClick={() => onReviewTermination(booking)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F6B3C] px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.99]"
            >
              <span>Setujui Berhenti Sewa</span>
            </button>
          )}

          {booking.status === "active" && !booking.checkedInAt && !booking.checkedOutAt && (
            <button
              type="button"
              onClick={() => router.push(`/tenant/contract?action=checkin&bookingId=${booking.id}`)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700 active:scale-[0.99]"
            >
              <KeyRound className="size-3.5" />
              <span>Check-in Sekarang</span>
            </button>
          )}

          {booking.status === "active" && booking.checkedInAt && (
            <button
              type="button"
              onClick={() => router.push("/tenant/contract")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <ArrowRight className="size-3.5" />
              <span>Lihat Kontrak</span>
            </button>
          )}

          <a
            href={`https://wa.me/6281122334455?text=Halo%20Pemilik%20${encodeURIComponent(
              booking.propertyName
            )},%20saya%20ingin%20menanyakan%20status%20booking%20saya%20%23${booking.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex size-7 items-center justify-center rounded-lg border border-nk-border bg-nk-surface text-nk-text-muted transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
            title="Hubungi Pengelola via WhatsApp"
          >
            <MessageCircle className="size-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
}

function getStatusBadgeColor(status: BookingStatus): "yellow" | "blue" | "green" | "red" | "gray" {
  switch (status) {
    case "pending":
      return "yellow";
    case "approved-awaiting-payment":
      return "blue";
    case "active":
      return "green";
    case "rejected":
    case "expired":
      return "red";
    default:
      return "gray";
  }
}

function getStatusLabel(status: BookingStatus): string {
  switch (status) {
    case "pending":
      return "Menunggu Persetujuan";
    case "approved-awaiting-payment":
      return "Disetujui (Menunggu Bayar)";
    case "active":
      return "Aktif / Lunas";
    case "rejected":
      return "Ditolak";
    case "expired":
      return "Kedaluwarsa";
    case "cancelled":
      return "Dibatalkan";
    default:
      return status;
  }
}

export function CompactBookingList({ limit = 3 }: { limit?: number }) {
  const router = useRouter();
  const [items, setItems] = useState<Booking[]>([]);

  useEffect(() => {
    fetch("/api/bookings?as=applicant")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const rawList = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.data?.items)
          ? json.data.items
          : null;
        if (rawList) {
          const dbItems = rawList.map(mapDbBooking);
          setItems(dbItems.slice(0, limit));
        }
      })
      .catch(() => {});
  }, [limit]);

  return (
    <div className="divide-y divide-nk-border">
      {items.map((b) => (
        <div key={b.id} className="flex items-center justify-between p-4">
          <div>
            <p className="text-sm font-semibold text-nk-text">{b.propertyName}</p>
            <p className="text-xs text-nk-text-muted">{b.roomType} · {b.city}</p>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/dashboard/bookings`)}
            className="text-xs font-medium text-nk-accent hover:underline"
          >
            Lihat
          </button>
        </div>
      ))}
    </div>
  );
}
