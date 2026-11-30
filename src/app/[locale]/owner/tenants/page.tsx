"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle, AlertTriangle, Loader2, RefreshCw, Users } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  TerminationRejectDialog,
  TerminationReviewDialog,
  confirmTerminationApi,
} from "@/components/TerminationReviewDialogs";
import { needsOwnerTerminationReview } from "@/lib/owner-bookings";
import type { Booking, Tenant } from "@/lib/data/types";
import { cn, formatIDR } from "@/lib/utils";
import { getLeaseExpirationInfo } from "@/server/lease-extension-policy";

interface OwnerTenantRow extends Tenant {
  terminationStatus?: string | null;
  terminationRequestedBy?: string | null;
  terminationReason?: string | null;
  terminationRefundAmount?: number | null;
}

function needsTenantRowTerminationReview(tn: OwnerTenantRow): boolean {
  return (
    Boolean(tn.bookingId) &&
    needsOwnerTerminationReview({
      status: "active",
      terminationStatus: tn.terminationStatus as Booking["terminationStatus"],
      terminationRequestedBy: tn.terminationRequestedBy as Booking["terminationRequestedBy"],
    })
  );
}

interface TenantInvoiceDto {
  id: string;
  tenantId?: string | null;
  tenant?: { fullName?: string | null; email?: string | null } | null;
  notes?: string | null;
  period?: string | null;
  amountSnapshot?: number | string | null;
  amount?: number | string | null;
  status?: string;
  dueDate?: string | null;
}

interface TenantBookingDto {
  id: string;
  status?: string;
  applicantId?: string | null;
  applicant?: { fullName?: string | null; phone?: string | null; email?: string | null } | null;
  applicantName?: string | null;
  property?: { slug?: string | null; name?: string | null } | null;
  roomType?: { name?: string | null } | null;
  roomUnit?: { number?: string | null } | null;
  monthlyPriceSnapshot?: number | string | null;
  startDate?: string | null;
  endDate?: string | null;
  durationMonths?: number | null;
  checkedInAt?: string | null;
  checkOutRequestedAt?: string | null;
  checkedOutAt?: string | null;
  terminationStatus?: string | null;
  terminationRequestedBy?: string | null;
  terminationReason?: string | null;
  terminationRefundAmount?: number | string | null;
}

interface TenantPropertyOption {
  slug: string;
  name: string;
}

async function fetchTenantsPayload(isEn: boolean, signal?: AbortSignal): Promise<{
  propsList: TenantPropertyOption[];
  invoices: TenantInvoiceDto[];
  bookings: TenantBookingDto[];
  tenantsList: OwnerTenantRow[];
}> {
  const [propRes, bookRes, invRes] = await Promise.all([
    fetch("/api/properties?mine=true", { signal }),
    fetch("/api/bookings", { signal }),
    fetch("/api/invoices", { signal }),
  ]);

  if (!propRes.ok && !bookRes.ok) {
    throw new Error(isEn ? "Failed to fetch tenant data" : "Gagal memuat data penyewa");
  }

  let propsList: TenantPropertyOption[] = [];
  if (propRes.ok) {
    const pJson = await propRes.json();
    if (Array.isArray(pJson?.data)) {
      propsList = (pJson.data as Array<{ slug: string; name: string }>).map((p) => ({
        slug: p.slug,
        name: p.name,
      }));
    }
  }

  let invoices: TenantInvoiceDto[] = [];
  if (invRes.ok) {
    const iJson = await invRes.json();
    if (Array.isArray(iJson?.data)) invoices = iJson.data as TenantInvoiceDto[];
  }

  let bookings: TenantBookingDto[] = [];
  let tenantsList: OwnerTenantRow[] = [];
  if (bookRes.ok) {
    const bJson = await bookRes.json();
    if (Array.isArray(bJson?.data)) {
      bookings = bJson.data as TenantBookingDto[];
      const active = bookings.filter((b) => b.status === "ACTIVE");
      tenantsList = active.map((b) => {
        const applicantEmail = b.applicant?.email || "";
        const tenantInvs = invoices.filter(
          (i) =>
            (b.applicantId && i.tenantId === b.applicantId) ||
            (applicantEmail && i.tenant?.email === applicantEmail)
        );
        const hasOverdue = tenantInvs.some(
          (i) => i.status !== "PAID" && i.dueDate && new Date(i.dueDate) < new Date()
        );
        const hasPending = tenantInvs.some((i) => i.status !== "PAID");

        const durationMonths = Number(b.durationMonths || 1);
        const expiration = getLeaseExpirationInfo({
          startDate: b.startDate || new Date(),
          durationMonths,
          status: b.status,
          checkedOutAt: b.checkedOutAt,
        });

        return {
          id: b.applicantId || b.id,
          name: b.applicant?.fullName || b.applicantName || (isEn ? "Tenant" : "Penyewa"),
          phone: b.applicant?.phone || "-",
          email: b.applicant?.email || "-",
          propertySlug: b.property?.slug || "",
          propertyName: b.property?.name || "Kost",
          roomNumber: b.roomUnit?.number || "-",
          monthlyRent: Number(b.monthlyPriceSnapshot || 0),
          startDate: typeof b.startDate === "string" ? b.startDate.slice(0, 10) : "-",
          joinedAt: typeof b.startDate === "string" ? b.startDate.slice(0, 10) : "-",
          endDate: expiration.endDate.toISOString().slice(0, 10),
          durationMonths,
          leaseExpiringStatus: expiration.expiringStatus,
          leaseDaysRemaining: expiration.daysRemaining,
          paymentStatus: hasOverdue ? "menunggak" : hasPending ? "belum-bayar" : "lunas",
          bookingId: b.id,
          checkedInAt: b.checkedInAt || null,
          checkOutRequestedAt: b.checkOutRequestedAt || null,
          checkedOutAt: b.checkedOutAt || null,
          terminationStatus: b.terminationStatus || "NONE",
          terminationRequestedBy: b.terminationRequestedBy || null,
          terminationReason: b.terminationReason || null,
          terminationRefundAmount: b.terminationRefundAmount ? Number(b.terminationRefundAmount) : null,
        };
      });
    }
  }

  return { propsList, invoices, bookings, tenantsList };
}

function TenantsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 divide-y divide-[#F1EFE9] rounded-xl border border-[#E5E4DE] bg-nk-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="p-5 space-y-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>
      <div className="hidden rounded-xl border border-[#E5E4DE] bg-nk-surface p-4 space-y-3 lg:block">
        {[1, 2, 3, 4].map((idx) => (
          <Skeleton key={idx} className="h-12 w-full" />
        ))}
      </div>
      <div className="space-y-3 lg:hidden">
        {[1, 2, 3].map((idx) => (
          <Skeleton key={idx} className="h-28 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export default function OwnerTenantsPage() {
  const t = useTranslations("owner.tenants");
  const ti = useTranslations("owner.invoices");
  const locale = useLocale();
  const isEn = locale === "en";
  const router = useRouter();

  const [propsList, setPropsList] = useState<TenantPropertyOption[]>([]);
  const [tenantsList, setTenantsList] = useState<OwnerTenantRow[]>([]);
  const [allInvoices, setAllInvoices] = useState<TenantInvoiceDto[]>([]);
  const [allBookings, setAllBookings] = useState<TenantBookingDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [leaseFilter, setLeaseFilter] = useState<"all" | "h30" | "h7">("all");
  const [detail, setDetail] = useState<OwnerTenantRow | null>(null);
  const [termActionLoading, setTermActionLoading] = useState<string | null>(null);
  const [termReviewTarget, setTermReviewTarget] = useState<OwnerTenantRow | null>(null);
  const [termRejectTarget, setTermRejectTarget] = useState<OwnerTenantRow | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchTenantsPayload(isEn, controller.signal)
      .then((res) => {
        setLoadError(false);
        setPropsList(res.propsList);
        setAllInvoices(res.invoices);
        setAllBookings(res.bookings);
        setTenantsList(res.tenantsList);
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

  const handleRetry = () => {
    setIsRefreshing(true);
    fetchTenantsPayload(isEn)
      .then((res) => {
        setLoadError(false);
        setPropsList(res.propsList);
        setAllInvoices(res.invoices);
        setAllBookings(res.bookings);
        setTenantsList(res.tenantsList);
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  const handleConfirmTermination = async (
    bookingId: string,
    action: "APPROVE" | "REJECT",
    rejectionReason?: string
  ) => {
    setTermActionLoading(bookingId);
    try {
      await confirmTerminationApi(bookingId, action, rejectionReason);
      toast.success(
        action === "APPROVE"
          ? isEn
            ? "Early termination approved! Room is available again and refund was credited to tenant wallet."
            : "Penghentian sewa disetujui! Kamar kembali tersedia dan refund dikreditkan ke dompet penyewa."
          : isEn
            ? "Early termination request rejected."
            : "Permohonan berhenti sewa ditolak."
      );
      setDetail(null);
      setTermReviewTarget(null);
      setTermRejectTarget(null);
      handleRetry();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : isEn ? "An error occurred" : "Terjadi kesalahan");
    } finally {
      setTermActionLoading(null);
    }
  };

  const pendingTerminationTenants = useMemo(
    () => tenantsList.filter(needsTenantRowTerminationReview),
    [tenantsList]
  );

  const expiringH30Count = useMemo(
    () => tenantsList.filter((tn) => tn.leaseExpiringStatus === "EXPIRING_H30").length,
    [tenantsList]
  );
  const expiringH7Count = useMemo(
    () =>
      tenantsList.filter(
        (tn) => tn.leaseExpiringStatus === "EXPIRING_H7" || tn.leaseExpiringStatus === "EXPIRED"
      ).length,
    [tenantsList]
  );

  const filtered = useMemo(() => {
    return tenantsList.filter((tn) => {
      const matchProp = filter === "all" || tn.propertySlug === filter;
      if (!matchProp) return false;
      if (leaseFilter === "h7") {
        return tn.leaseExpiringStatus === "EXPIRING_H7" || tn.leaseExpiringStatus === "EXPIRED";
      }
      if (leaseFilter === "h30") {
        return tn.leaseExpiringStatus === "EXPIRING_H30";
      }
      return true;
    });
  }, [filter, leaseFilter, tenantsList]);

  const payBadge = (status: Tenant["paymentStatus"]) => {
    switch (status) {
      case "lunas":
        return <StatusBadge color="green">{t("payLunas")}</StatusBadge>;
      case "belum-bayar":
        return <StatusBadge color="yellow">{t("payBelum")}</StatusBadge>;
      default:
        return <StatusBadge color="red">{t("payMenunggak")}</StatusBadge>;
    }
  };

  const getTenantInvoices = (tn: Tenant) =>
    allInvoices
      .filter(
        (inv) =>
          inv.tenantId === tn.id ||
          (tn.email && inv.tenant?.email === tn.email) ||
          (inv.tenant?.fullName && inv.tenant.fullName.toLowerCase() === tn.name.toLowerCase())
      )
      .map((inv) => ({
        id: inv.id,
        period: inv.notes || inv.period || (isEn ? "Current period" : "Periode Berjalan"),
        amount: Number(inv.amountSnapshot || inv.amount || 0),
        status: inv.status === "PAID" ? ("lunas" as const) : ("belum" as const),
      }));

  const getTenantAgreements = (tn: Tenant) =>
    allBookings
      .filter(
        (b) =>
          b.applicantId === tn.id ||
          b.id === tn.id ||
          (tn.email && b.applicant?.email === tn.email)
      )
      .map((b) => ({
        property: b.property?.name || tn.propertyName,
        room: b.roomUnit?.number
          ? `${isEn ? "Room" : "Kamar"} ${b.roomUnit.number}`
          : b.roomType?.name || tn.roomNumber,
        period: `${typeof b.startDate === "string" ? b.startDate.slice(0, 10) : "-"} – ${typeof b.endDate === "string" ? b.endDate.slice(0, 10) : "-"}`,
        rent: Number(b.monthlyPriceSnapshot || tn.monthlyRent || 0),
      }));

  const propertyFilterItems = [
    { value: "all", label: t("filterAll") },
    ...propsList.map((p) => ({ value: p.slug, label: p.name })),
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
                ? "Monitor active leases, check-in status, and monthly rent payments."
                : "Pantau masa sewa, status hunian, dan penagihan penyewa kost aktif."}
            </p>
          </div>
          <div className="w-full sm:w-56">
            <Select
              value={filter}
              onValueChange={(v) => setFilter(v ?? "all")}
              items={propertyFilterItems}
            >
              <SelectTrigger aria-label={t("filterAll")} className="w-full bg-nk-surface">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {propertyFilterItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {isEn ? "Unable to load active tenants." : "Gagal memuat daftar penyewa aktif."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRetry} disabled={isRefreshing}>
              <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <TenantsSkeleton />
        ) : (
          <>
            {pendingTerminationTenants.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAD9A8] bg-[#FBF3DC] px-4 py-3 text-xs text-[#6B4E14]">
                <div className="flex items-start gap-2.5 sm:items-center">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#8A6A1F] sm:mt-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#5C410C]">
                      {isEn
                        ? `${pendingTerminationTenants.length} tenant(s) awaiting early stop confirmation`
                        : `${pendingTerminationTenants.length} penyewa menunggu persetujuan berhenti kos`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#7A5D1E]">
                      {pendingTerminationTenants
                        .slice(0, 2)
                        .map((tn) => `${tn.name} (${tn.roomNumber})`)
                        .join(", ")}
                      {pendingTerminationTenants.length > 2
                        ? ` +${pendingTerminationTenants.length - 2}`
                        : ""}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setTermReviewTarget(pendingTerminationTenants[0])}
                >
                  {isEn ? "Review Now" : "Tinjau Sekarang"}
                </Button>
              </div>
            )}

            {/* Interactive Lease Status Filter Strip */}
            <section
              aria-label={isEn ? "Filter by lease expiration" : "Filter masa sewa"}
              className="grid grid-cols-1 divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
            >
              <button
                type="button"
                onClick={() => setLeaseFilter("all")}
                aria-pressed={leaseFilter === "all"}
                className={cn(
                  "flex flex-col items-start p-5 text-left transition-colors cursor-pointer",
                  leaseFilter === "all" ? "bg-[#FDF8F6]" : "hover:bg-nk-warm/30"
                )}
              >
                <span className="text-xs font-medium text-nk-text-muted">
                  {isEn ? "All Active Tenants" : "Total Penyewa Aktif"}
                </span>
                <span className="mt-2 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                  {tenantsList.length}
                </span>
                <span className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Ongoing contracts" : "Semua sewa berjalan"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLeaseFilter((prev) => (prev === "h30" ? "all" : "h30"))}
                aria-pressed={leaseFilter === "h30"}
                className={cn(
                  "flex flex-col items-start p-5 text-left transition-colors cursor-pointer",
                  leaseFilter === "h30" ? "bg-[#FBF3DC]/60" : "hover:bg-nk-warm/30"
                )}
              >
                <span className="text-xs font-medium text-[#8A6A1F]">
                  {isEn ? "Expiring Within 30 Days" : "Jatuh Tempo H-30"}
                </span>
                <span className="mt-2 text-2xl font-semibold tracking-tight text-[#8A6A1F] tabular-nums">
                  {expiringH30Count}
                </span>
                <span className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Lease ends ≤ 30 days" : "Masa sewa habis ≤ 30 hari"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLeaseFilter((prev) => (prev === "h7" ? "all" : "h7"))}
                aria-pressed={leaseFilter === "h7"}
                className={cn(
                  "flex flex-col items-start p-5 text-left transition-colors cursor-pointer",
                  leaseFilter === "h7" ? "bg-[#FAEAE8]/70" : "hover:bg-nk-warm/30"
                )}
              >
                <span className="text-xs font-medium text-[#9C3B32]">
                  {isEn ? "Critical H-7 / Due" : "Kritis H-7 / Jatuh Tempo"}
                </span>
                <span className="mt-2 text-2xl font-semibold tracking-tight text-[#9C3B32] tabular-nums">
                  {expiringH7Count}
                </span>
                <span className="mt-1 text-xs text-nk-text-muted">
                  {isEn ? "Needs renewal or checkout" : "Perlu perpanjangan / checkout"}
                </span>
              </button>
            </section>

            {/* Desktop Table */}
            <div className="hidden overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] lg:block">
              <Table className="w-full text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border text-left text-xs text-nk-text-muted">
                    <TableHead className="px-4 py-3 font-medium">{t("colTenant")}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{t("colProperty")}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{isEn ? "Lease Period" : "Masa Sewa"}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{isEn ? "Stay Status" : "Status Hunian"}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{t("colPayment")}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{t("colAction")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-12 text-center">
                        <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-xs text-nk-text-muted">
                          <Users className="size-6 opacity-40" aria-hidden="true" />
                          <p>
                            {leaseFilter !== "all"
                              ? isEn
                                ? "No tenants match this lease status filter."
                                : "Tidak ada penyewa pada kategori status masa sewa ini."
                              : isEn
                                ? "No active tenants yet."
                                : "Belum ada tenant aktif."}
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((tn) => (
                      <TableRow
                        key={tn.bookingId || `${tn.id}-${tn.propertySlug}-${tn.roomNumber}`}
                        className="border-b border-[#F1EFE9] last:border-b-0"
                      >
                        <TableCell className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#F3DFD7] bg-[#FDF8F6] text-xs font-semibold text-nk-accent">
                              {tn.name.trim().charAt(0).toUpperCase()}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-nk-text">{tn.name}</span>
                              <span className="block truncate text-xs tabular-nums text-nk-text-muted">{tn.phone}</span>
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3 text-nk-text">
                          {tn.propertyName}
                          <span className="block text-xs tabular-nums text-nk-text-muted">
                            {isEn ? `Room ${tn.roomNumber}` : `Kamar ${tn.roomNumber}`}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          {tn.leaseExpiringStatus === "EXPIRING_H7" || tn.leaseExpiringStatus === "EXPIRED" ? (
                            <div className="flex flex-col gap-0.5">
                              <StatusBadge color="red" className="tabular-nums">
                                {tn.leaseDaysRemaining !== undefined && tn.leaseDaysRemaining <= 0
                                  ? isEn ? "Due" : "Jatuh Tempo"
                                  : isEn ? `Critical H-${tn.leaseDaysRemaining}` : `Kritis H-${tn.leaseDaysRemaining}`}
                              </StatusBadge>
                              <span className="text-[11px] tabular-nums text-nk-text-muted">{tn.endDate}</span>
                            </div>
                          ) : tn.leaseExpiringStatus === "EXPIRING_H30" ? (
                            <div className="flex flex-col gap-0.5">
                              <StatusBadge color="yellow" className="tabular-nums">
                                H-{tn.leaseDaysRemaining}
                              </StatusBadge>
                              <span className="text-[11px] tabular-nums text-nk-text-muted">{tn.endDate}</span>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-0.5">
                              <span className="text-xs font-medium tabular-nums text-nk-text">{tn.endDate || "-"}</span>
                              <span className="text-[11px] tabular-nums text-nk-text-muted">
                                {tn.leaseDaysRemaining !== undefined
                                  ? isEn
                                    ? `${tn.leaseDaysRemaining} days left`
                                    : `${tn.leaseDaysRemaining} hari lagi`
                                  : ""}
                              </span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          {tn.checkedOutAt ? (
                            <StatusBadge color="gray">{isEn ? "Checked Out" : "Selesai Out"}</StatusBadge>
                          ) : tn.terminationStatus === "REQUESTED" ? (
                            <StatusBadge color="yellow">
                              {tn.terminationRequestedBy === "TENANT"
                                ? isEn ? "Early Stop Req." : "Minta Berhenti"
                                : isEn ? "Awaiting Tenant" : "Tunggu Berhenti"}
                            </StatusBadge>
                          ) : tn.checkOutRequestedAt ? (
                            <StatusBadge color="yellow">{isEn ? "Check-out Req." : "Pengajuan Out"}</StatusBadge>
                          ) : tn.checkedInAt ? (
                            <StatusBadge color="green">{isEn ? "Checked In" : "Check-in"}</StatusBadge>
                          ) : (
                            <StatusBadge color="blue">{isEn ? "Not Checked In" : "Belum In"}</StatusBadge>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3">{payBadge(tn.paymentStatus)}</TableCell>
                        <TableCell className="px-4 py-3">
                          {needsTenantRowTerminationReview(tn) ? (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setTermReviewTarget(tn)}
                            >
                              {isEn ? "Review Stop Req." : "Tinjau Berhenti Sewa"}
                            </Button>
                          ) : (
                            <Button type="button" variant="outline" size="sm" onClick={() => setDetail(tn)}>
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

            {/* Mobile Cards */}
            <div className="flex flex-col gap-3 lg:hidden">
              {filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-nk-border bg-nk-surface/60 p-10 text-center text-xs text-nk-text-muted">
                  {leaseFilter !== "all"
                    ? isEn
                      ? "No tenants match this filter."
                      : "Tidak ada penyewa pada kategori status masa sewa ini."
                    : isEn
                      ? "No active tenants yet."
                      : "Belum ada tenant aktif."}
                </div>
              ) : (
                filtered.map((tn) => (
                  <article
                    key={tn.bookingId || `${tn.id}-${tn.propertySlug}-${tn.roomNumber}`}
                    className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#F3DFD7] bg-[#FDF8F6] text-xs font-semibold text-nk-accent">
                          {tn.name.trim().charAt(0).toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-nk-text">{tn.name}</span>
                          <span className="block truncate text-xs text-nk-text-muted">
                            {tn.propertyName} · {tn.roomNumber}
                          </span>
                        </span>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {payBadge(tn.paymentStatus)}
                        {tn.leaseExpiringStatus === "EXPIRING_H7" || tn.leaseExpiringStatus === "EXPIRED" ? (
                          <StatusBadge color="red" className="tabular-nums">
                            {tn.leaseDaysRemaining !== undefined && tn.leaseDaysRemaining <= 0
                              ? isEn ? "Due" : "Jatuh Tempo"
                              : `H-${tn.leaseDaysRemaining}`}
                          </StatusBadge>
                        ) : tn.leaseExpiringStatus === "EXPIRING_H30" ? (
                          <StatusBadge color="yellow" className="tabular-nums">
                            H-{tn.leaseDaysRemaining}
                          </StatusBadge>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant={needsTenantRowTerminationReview(tn) ? "primary" : "outline"}
                      size="sm"
                      onClick={() =>
                        needsTenantRowTerminationReview(tn) ? setTermReviewTarget(tn) : setDetail(tn)
                      }
                      className="mt-3 w-full"
                    >
                      {needsTenantRowTerminationReview(tn)
                        ? isEn
                          ? "Review Stop Req."
                          : "Tinjau Berhenti Sewa"
                        : t("viewDetail")}
                    </Button>
                  </article>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* Modal Detail Tenant */}
      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>{t("detailTitle")}</DialogTitle>
                <DialogDescription className="text-xs">
                  {detail.propertyName} · {isEn ? `Room ${detail.roomNumber}` : `Kamar ${detail.roomNumber}`}
                </DialogDescription>
              </DialogHeader>

              <h3 className="mb-2 mt-4 text-sm font-semibold text-nk-text">{t("contact")}</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-nk-text-muted">{t("colTenant")}</dt>
                <dd className="text-right font-medium text-nk-text">{detail.name}</dd>
                <dt className="text-nk-text-muted">{isEn ? "Phone" : "Telepon"}</dt>
                <dd className="text-right tabular-nums text-nk-text">{detail.phone}</dd>
                <dt className="text-nk-text-muted">Email</dt>
                <dd className="truncate text-right text-nk-text">{detail.email}</dd>
                <dt className="text-nk-text-muted">{t("joined")}</dt>
                <dd className="text-right tabular-nums text-nk-text">{detail.joinedAt}</dd>
              </dl>

              <h3 className="mb-2 mt-5 text-sm font-semibold text-nk-text">
                {isEn ? "Lease Term & Deposit Rollover" : "Masa Sewa & Rollover Deposit"}
              </h3>
              <div className="space-y-1.5 rounded-lg border border-nk-border bg-nk-section/50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-nk-text-muted">{isEn ? "Lease End Date:" : "Jatuh Tempo Masa Sewa:"}</span>
                  <span className="font-semibold tabular-nums text-nk-text">{detail.endDate || "-"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-nk-text-muted">{isEn ? "Days Remaining:" : "Sisa Durasi:"}</span>
                  <span className="font-semibold tabular-nums text-nk-text">
                    {detail.leaseDaysRemaining !== undefined
                      ? isEn
                        ? `${detail.leaseDaysRemaining} days`
                        : `${detail.leaseDaysRemaining} hari`
                      : "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-nk-text-muted">{isEn ? "Contract Status:" : "Status Kontrak:"}</span>
                  {detail.leaseExpiringStatus === "EXPIRING_H7" || detail.leaseExpiringStatus === "EXPIRED" ? (
                    <span className="font-semibold text-[#9C3B32]">
                      {isEn ? "Critical (H-7 / Due)" : "Kritis (H-7 / Jatuh Tempo)"}
                    </span>
                  ) : detail.leaseExpiringStatus === "EXPIRING_H30" ? (
                    <span className="font-semibold text-[#8A6A1F]">
                      {isEn ? "Expiring Soon (H-30)" : "Mendekati Berakhir (H-30)"}
                    </span>
                  ) : (
                    <span className="font-medium text-[#2F6B3C]">
                      {isEn ? "Active" : "Aktif Normal"}
                    </span>
                  )}
                </div>
                <div className="border-t border-nk-border pt-1.5 text-[11px] text-nk-text-muted">
                  {isEn
                    ? "Security deposit automatically rolls over without extra fees upon lease extension."
                    : "Uang jaminan (deposit) otomatis bergulir tanpa biaya baru saat penyewa memperpanjang sewa."}
                </div>
              </div>

              <h3 className="mb-2 mt-5 text-sm font-semibold text-nk-text">{t("agreements")}</h3>
              <ul className="flex flex-col gap-2">
                {getTenantAgreements(detail).map((ra, i) => (
                  <li
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-nk-border px-3 py-2 text-xs sm:text-sm"
                  >
                    <span className="text-nk-text">{ra.property} · {ra.room}</span>
                    <span className="tabular-nums text-nk-text-muted">{ra.period}</span>
                    <span className="font-medium tabular-nums text-nk-text">{formatIDR(ra.rent)}</span>
                  </li>
                ))}
                {getTenantAgreements(detail).length === 0 && (
                  <li className="text-sm text-nk-text-muted">-</li>
                )}
              </ul>

              <h3 className="mb-2 mt-5 text-sm font-semibold text-nk-text">{t("invoices")}</h3>
              <ul className="flex flex-col gap-2">
                {getTenantInvoices(detail).map((inv) => (
                  <li
                    key={inv.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-nk-border px-3 py-2 text-xs sm:text-sm"
                  >
                    <span className="truncate text-nk-text">{inv.period}</span>
                    <span className="font-medium tabular-nums text-nk-text">{formatIDR(inv.amount)}</span>
                    {inv.status === "lunas" ? (
                      <StatusBadge color="green">{ti("statusLunas")}</StatusBadge>
                    ) : (
                      <StatusBadge color="yellow">{ti("statusBelum")}</StatusBadge>
                    )}
                  </li>
                ))}
                {getTenantInvoices(detail).length === 0 && (
                  <li className="text-sm text-nk-text-muted">-</li>
                )}
              </ul>

              <h3 className="mb-2 mt-5 text-sm font-semibold text-nk-text">
                {isEn ? "Arrival & Check-In Status" : "Status Hunian & Check-In"}
              </h3>
              <div className="space-y-1.5 rounded-lg border border-nk-border bg-nk-section/50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-nk-text-muted">{isEn ? "Occupancy:" : "Kedatangan:"}</span>
                  {detail.checkedOutAt ? (
                    <span className="font-medium text-nk-text-muted">
                      {isEn ? "Checked Out" : "Sudah Check-out"}
                    </span>
                  ) : detail.terminationStatus === "REQUESTED" ? (
                    <span className="font-medium text-[#8A6A1F]">
                      {detail.terminationRequestedBy === "TENANT"
                        ? isEn
                          ? "Tenant Requested Early Termination"
                          : "Penyewa Mengajukan Berhenti Sewa Dini"
                        : isEn
                          ? "Awaiting Tenant Termination Confirmation"
                          : "Menunggu Persetujuan Berhenti Sewa Penyewa"}
                    </span>
                  ) : detail.checkOutRequestedAt ? (
                    <span className="font-medium text-[#8A6A1F]">
                      {isEn ? "Check-out Requested" : "Pengajuan Check-out Diproses"}
                    </span>
                  ) : detail.checkedInAt ? (
                    <span className="font-medium text-[#2F6B3C]">
                      {isEn ? "Checked In" : "Sudah Check-in"}
                    </span>
                  ) : (
                    <span className="font-medium text-[#33517C]">
                      {isEn ? "Not Checked In" : "Belum Check-in"}
                    </span>
                  )}
                </div>
                {detail.terminationStatus === "REQUESTED" && detail.terminationReason && (
                  <p className="border-t border-nk-border pt-1.5 text-nk-text-muted">
                    {isEn ? "Termination reason:" : "Alasan berhenti sewa:"} {detail.terminationReason}
                  </p>
                )}
              </div>

              {needsTenantRowTerminationReview(detail) && detail.bookingId && (
                  <div className="mt-4 rounded-xl border border-[#EAD9A8] bg-[#FBF3DC] p-3.5 text-xs">
                    <p className="font-semibold text-[#8A6A1F]">
                      {isEn
                        ? "Tenant Requested Early Lease Termination"
                        : "Penyewa Mengajukan Permohonan Berhenti Sewa"}
                    </p>
                    <p className="mt-1 text-nk-text-muted">
                      {isEn ? "Estimated prorated refund + deposit: " : "Estimasi refund prorata + deposit: "}
                      <span className="font-semibold tabular-nums text-[#2F6B3C]">
                        {formatIDR(detail.terminationRefundAmount || 0)}
                      </span>
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="success"
                        size="sm"
                        disabled={termActionLoading === detail.bookingId}
                        onClick={() => handleConfirmTermination(detail.bookingId!, "APPROVE")}
                      >
                        {termActionLoading === detail.bookingId && (
                          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        )}
                        {isEn ? "Approve Termination" : "Setujui Berhenti Sewa"}
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={termActionLoading === detail.bookingId}
                        onClick={() => {
                          setTermRejectTarget(detail);
                        }}
                      >
                        {isEn ? "Reject" : "Tolak"}
                      </Button>
                    </div>
                  </div>
                )}

              <div className="mt-4 flex flex-col gap-2">
                {detail.bookingId && !detail.checkedInAt && (
                  <Button
                    type="button"
                    variant="success"
                    onClick={() => router.push("/owner/bookings")}
                    className="w-full"
                  >
                    {isEn ? "Manage Check-In in Bookings" : "Kelola Check-In di Menu Booking"}
                  </Button>
                )}

                {detail.bookingId && detail.checkedInAt && !detail.checkedOutAt && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.push("/owner/bookings")}
                    className="w-full"
                  >
                    {isEn ? "Manage Check-Out in Bookings" : "Kelola Check-Out di Menu Booking"}
                  </Button>
                )}

                <Button
                  type="button"
                  variant="primary"
                  onClick={() => router.push("/owner/messages")}
                  className="w-full"
                >
                  {t("sendMessage")}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {termReviewTarget && termReviewTarget.bookingId && (
        <TerminationReviewDialog
          open
          onOpenChange={(o) => !o && setTermReviewTarget(null)}
          isEn={isEn}
          rolePerspective="owner"
          subtitle={`${termReviewTarget.name} · ${termReviewTarget.propertyName} (${termReviewTarget.roomNumber})`}
          reason={termReviewTarget.terminationReason}
          refundAmount={termReviewTarget.terminationRefundAmount}
          isLoading={termActionLoading === termReviewTarget.bookingId}
          onApprove={() => handleConfirmTermination(termReviewTarget.bookingId!, "APPROVE")}
          onOpenReject={() => {
            const target = termReviewTarget;
            setTermReviewTarget(null);
            setTermRejectTarget(target);
          }}
        />
      )}

      {termRejectTarget && termRejectTarget.bookingId && (
        <TerminationRejectDialog
          open
          onOpenChange={(o) => !o && setTermRejectTarget(null)}
          isEn={isEn}
          subtitle={`${termRejectTarget.name} · ${termRejectTarget.propertyName} (${termRejectTarget.roomNumber})`}
          placeholder={
            isEn
              ? "e.g. Minimum 14 days prior notice required."
              : "Contoh: Sesuai kesepakatan kontrak, pemberitahuan minimal 14 hari sebelumnya."
          }
          isLoading={termActionLoading === termRejectTarget.bookingId}
          onConfirm={(reason) => handleConfirmTermination(termRejectTarget.bookingId!, "REJECT", reason)}
        />
      )}
    </DashboardShell>
  );
}
