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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle, Receipt, RefreshCw } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import type { Invoice } from "@/lib/data/types";
import { formatIDR } from "@/lib/utils";

interface InvoiceApiDto {
  id: string;
  notes?: string | null;
  period?: string | null;
  amountSnapshot?: number | string | null;
  amount?: number | string | null;
  status?: string;
  dueDate?: string | null;
  paidAt?: string | null;
  tenantName?: string | null;
  tenant?: { fullName?: string | null } | null;
}

interface BookingTenantDto {
  id: string;
  status?: string;
  applicant?: { fullName?: string | null } | null;
  applicantName?: string | null;
  agreementId?: string | null;
  agreement?: { id?: string | null } | null;
  monthlyPriceSnapshot?: number | string | null;
}

interface TenantOption {
  id: string;
  name: string;
  agreementId?: string;
  monthlyPrice?: number;
}

async function fetchInvoicesPayload(isEn: boolean, signal?: AbortSignal): Promise<{
  rows: Invoice[];
  tenants: TenantOption[];
}> {
  const [invRes, bookRes] = await Promise.all([
    fetch("/api/invoices", { signal }),
    fetch("/api/bookings", { signal }),
  ]);

  if (!invRes.ok && !bookRes.ok) {
    throw new Error(isEn ? "Unable to load invoices" : "Gagal memuat data tagihan");
  }

  let rows: Invoice[] = [];
  if (invRes.ok) {
    const invJson = await invRes.json();
    if (Array.isArray(invJson?.data)) {
      rows = (invJson.data as InvoiceApiDto[]).map((item) => ({
        id: item.id,
        tenantName: item.tenant?.fullName || item.tenantName || (isEn ? "Tenant" : "Penyewa"),
        period: item.notes || item.period || (isEn ? "Current period" : "Periode Berjalan"),
        amount: Number(item.amountSnapshot || item.amount || 0),
        status: item.status === "PAID" ? "lunas" : "belum-lunas",
        dueDate: typeof item.dueDate === "string" ? item.dueDate.slice(0, 10) : "-",
        paidAt: typeof item.paidAt === "string" ? item.paidAt.slice(0, 10) : undefined,
      }));
    }
  }

  let tenants: TenantOption[] = [];
  if (bookRes.ok) {
    const bookJson = await bookRes.json();
    if (Array.isArray(bookJson?.data)) {
      tenants = (bookJson.data as BookingTenantDto[])
        .filter((b) => b.status === "ACTIVE")
        .map((b) => ({
          id: b.id,
          name: b.applicant?.fullName || b.applicantName || (isEn ? "Tenant" : "Penyewa"),
          agreementId: b.agreementId || b.agreement?.id || b.id,
          monthlyPrice: Number(b.monthlyPriceSnapshot || 0),
        }));
    }
  }

  return { rows, tenants };
}

function InvoicesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 divide-y divide-[#F1EFE9] rounded-xl border border-[#E5E4DE] bg-nk-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="p-5 space-y-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-24" />
          </div>
        ))}
      </div>
      <Skeleton className="h-10 w-64 rounded-lg" />
      <div className="hidden rounded-xl border border-[#E5E4DE] bg-nk-surface p-4 space-y-3 lg:block">
        {[1, 2, 3, 4].map((idx) => (
          <Skeleton key={idx} className="h-12 w-full" />
        ))}
      </div>
      <div className="space-y-3 lg:hidden">
        {[1, 2, 3].map((idx) => (
          <Skeleton key={idx} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export default function OwnerInvoicesPage() {
  const t = useTranslations("owner.invoices");
  const locale = useLocale();
  const isEn = locale === "en";

  const [filter, setFilter] = useState<"all" | "lunas" | "belum">("all");
  const [rows, setRows] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newInv, setNewInv] = useState({ tenant: "", period: "", amount: "" });
  const [tenantList, setTenantList] = useState<TenantOption[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetchInvoicesPayload(isEn, controller.signal)
      .then((res) => {
        setLoadError(false);
        setRows(res.rows);
        setTenantList(res.tenants);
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
    fetchInvoicesPayload(isEn)
      .then((res) => {
        setLoadError(false);
        setRows(res.rows);
        setTenantList(res.tenants);
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  const filtered = useMemo(() => {
    if (filter === "lunas") return rows.filter((r) => r.status === "lunas");
    if (filter === "belum") return rows.filter((r) => r.status !== "lunas");
    return rows;
  }, [filter, rows]);

  const unpaidRows = rows.filter((r) => r.status !== "lunas");
  const unpaidThisMonth = unpaidRows.length;
  const unpaidAmountSum = unpaidRows.reduce((acc, r) => acc + r.amount, 0);
  const arrears = unpaidRows.filter((r) => r.dueDate !== "-" && new Date(r.dueDate) < new Date()).length;

  const markPaid = async (id: string) => {
    try {
      const res = await fetch(`/api/invoices/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PAID" }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          err?.error?.message ||
            err?.message ||
            (isEn ? "Failed to update invoice status." : "Gagal memperbarui status invoice.")
        );
      }
      const todayIso = new Date().toISOString().slice(0, 10);
      setRows((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: "lunas" as const, paidAt: todayIso } : r))
      );
      toast.success(isEn ? "Invoice marked as paid." : "Status tagihan berhasil ditandai lunas.");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : isEn ? "An error occurred." : "Terjadi kesalahan."
      );
    }
  };

  const handleCreateInvoice = async () => {
    if (!newInv.tenant || !newInv.period || !newInv.amount) return;
    setIsSubmitting(true);
    const selected = tenantList.find((tn) => tn.name === newInv.tenant);
    const periodParts = newInv.period.split("-");
    const year = Number(periodParts[0]) || new Date().getFullYear();
    const month = Number(periodParts[1]) || new Date().getMonth() + 1;
    const pStart = `${year}-${String(month).padStart(2, "0")}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const pEnd = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    const dDate = `${year}-${String(month).padStart(2, "0")}-20`;

    try {
      if (
        selected?.agreementId &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selected.agreementId)
      ) {
        const res = await fetch("/api/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            agreementId: selected.agreementId,
            periodStart: pStart,
            periodEnd: pEnd,
            dueDate: dDate,
            amount: Number(newInv.amount),
            notes: isEn ? `Billing period ${newInv.period}` : `Tagihan periode ${newInv.period}`,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(
            err?.error?.message ||
              err?.message ||
              (isEn ? "Failed to create invoice." : "Gagal membuat invoice.")
          );
        }
        const created = await res.json();
        if (created?.data) {
          setRows((prev) => [
            {
              id: created.data.id,
              tenantName: newInv.tenant,
              period: newInv.period,
              amount: Number(newInv.amount),
              status: "belum-lunas",
              dueDate: dDate,
            },
            ...prev,
          ]);
        }
      } else {
        handleRetry();
      }
      toast.success(
        isEn
          ? `Invoice for ${newInv.tenant} created.`
          : `Tagihan untuk ${newInv.tenant} berhasil dibuat.`
      );
      setNewInv({ tenant: "", period: "", amount: "" });
      setCreateOpen(false);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to create invoice."
            : "Gagal membuat invoice."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabs = [
    { id: "all" as const, label: t("filterAll") },
    { id: "lunas" as const, label: t("statusLunas") },
    { id: "belum" as const, label: t("statusBelum") },
  ];

  const badge = (inv: Invoice) =>
    inv.status === "lunas" ? (
      <StatusBadge color="green">{t("statusLunas")}</StatusBadge>
    ) : (
      <StatusBadge color="yellow">{t("statusBelum")}</StatusBadge>
    );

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
                ? "Track monthly tenant rent bills, overdue accounts, and issue manual invoices."
                : "Pantau tagihan sewa bulanan penyewa, status tunggakan, dan buat tagihan manual."}
            </p>
          </div>
          <Button type="button" variant="primary" onClick={() => setCreateOpen(true)} className="w-full sm:w-auto">
            {t("create")}
          </Button>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {isEn ? "Unable to load invoices. Please try again." : "Gagal memuat data tagihan. Silakan coba lagi."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRetry} disabled={isRefreshing}>
              <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <InvoicesSkeleton />
        ) : (
          <>
            {/* Unified Summary Strip */}
            <section
              aria-label={isEn ? "Invoice summary" : "Ringkasan tagihan"}
              className="grid grid-cols-1 divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
            >
              <div className="p-5">
                <p className="text-xs font-medium text-nk-text-muted">
                  {isEn ? "Total Unpaid Value" : "Total Tagihan Belum Lunas"}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                  {formatIDR(unpaidAmountSum)}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-nk-text-muted">{t("summaryUnpaid")}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-[#33517C] tabular-nums">
                  {unpaidThisMonth}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-nk-text-muted">{t("summaryArrears")}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-[#9C3B32] tabular-nums">
                  {arrears}
                </p>
              </div>
            </section>

            {/* Filter Tabs */}
            <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
              <TabsList className="no-scrollbar flex h-auto w-fit max-w-full justify-start gap-1 overflow-x-auto rounded-lg border border-[#E5E4DE] bg-nk-surface p-1">
                {tabs.map((tab) => (
                  <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    className="whitespace-nowrap rounded-md px-3.5 py-2 text-sm font-normal transition-colors data-[state=active]:bg-nk-accent data-[state=active]:font-medium data-[state=active]:text-nk-text-inverse data-[state=inactive]:text-nk-text-muted hover:data-[state=inactive]:text-nk-text"
                  >
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            {/* Desktop Table */}
            <div className="hidden overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] lg:block">
              <Table className="w-full text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border text-left text-xs text-nk-text-muted">
                    <TableHead className="px-4 py-3 font-medium">{t("colTenant")}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{t("colPeriod")}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{t("colAmount")}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{t("colStatus")}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{t("colDue")}</TableHead>
                    <TableHead className="px-4 py-3 font-medium">{t("colAction")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-12 text-center">
                        <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-xs text-nk-text-muted">
                          <Receipt className="size-6 opacity-40" aria-hidden="true" />
                          <p>{isEn ? "No invoices yet." : "Belum ada tagihan."}</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((inv) => (
                      <TableRow key={inv.id} className="border-b border-[#F1EFE9] last:border-b-0">
                        <TableCell className="px-4 py-3 font-medium text-nk-text">{inv.tenantName}</TableCell>
                        <TableCell className="px-4 py-3 text-nk-text">{inv.period}</TableCell>
                        <TableCell className="px-4 py-3 font-medium tabular-nums text-nk-text">
                          {formatIDR(inv.amount)}
                        </TableCell>
                        <TableCell className="px-4 py-3">{badge(inv)}</TableCell>
                        <TableCell className="px-4 py-3 tabular-nums text-nk-text-muted">{inv.dueDate}</TableCell>
                        <TableCell className="px-4 py-3">
                          {inv.status === "lunas" ? (
                            <span className="text-xs tabular-nums text-nk-text-muted">
                              {inv.paidAt
                                ? t("paidOn", { date: inv.paidAt })
                                : isEn
                                  ? "Paid"
                                  : "Lunas"}
                            </span>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => markPaid(inv.id)}
                            >
                              {t("markPaid")}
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
                  {isEn ? "No invoices yet." : "Belum ada tagihan."}
                </div>
              ) : (
                filtered.map((inv) => (
                  <article
                    key={inv.id}
                    className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-nk-text">{inv.tenantName}</p>
                        <p className="mt-0.5 text-xs tabular-nums text-nk-text-muted">
                          {inv.period} · {formatIDR(inv.amount)}
                        </p>
                        <p className="mt-0.5 text-xs tabular-nums text-nk-text-muted">{inv.dueDate}</p>
                      </div>
                      {badge(inv)}
                    </div>
                    {inv.status !== "lunas" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => markPaid(inv.id)}
                        className="mt-3 w-full"
                      >
                        {t("markPaid")}
                      </Button>
                    )}
                  </article>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* Modal Buat Tagihan Manual */}
      <Dialog open={createOpen} onOpenChange={(o) => !o && setCreateOpen(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("create")}</DialogTitle>
            <DialogDescription className="text-xs">
              {isEn
                ? "Issue a manual monthly invoice for an active tenant."
                : "Buat tagihan sewa manual untuk penyewa yang sedang aktif."}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-tenant" className="text-xs font-medium text-nk-text">
                {t("tenant")}
              </Label>
              <Select
                value={newInv.tenant}
                onValueChange={(val) => {
                  const selected = tenantList.find((tn) => tn.name === val);
                  setNewInv((v) => ({
                    ...v,
                    tenant: val ?? "",
                    amount: selected?.monthlyPrice ? String(selected.monthlyPrice) : v.amount,
                  }));
                }}
                items={tenantList.map((tn) => ({ value: tn.name, label: tn.name }))}
              >
                <SelectTrigger id="inv-tenant" className="w-full bg-nk-surface">
                  <SelectValue
                    placeholder={
                      tenantList.length === 0
                        ? isEn
                          ? "No active tenants available"
                          : "Belum ada penyewa aktif"
                        : isEn
                          ? "Select tenant"
                          : "Pilih penyewa"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {tenantList.map((tn) => (
                    <SelectItem key={tn.id} value={tn.name}>
                      {tn.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-period" className="text-xs font-medium text-nk-text">
                {t("colPeriod")}
              </Label>
              <Input
                id="inv-period"
                type="month"
                value={newInv.period}
                onChange={(e) => setNewInv((v) => ({ ...v, period: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-amount" className="text-xs font-medium text-nk-text">
                {t("colAmount")}
              </Label>
              <Input
                id="inv-amount"
                type="number"
                min="0"
                value={newInv.amount}
                onChange={(e) => setNewInv((v) => ({ ...v, amount: e.target.value }))}
                placeholder="1500000"
              />
            </div>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateOpen(false)}
                disabled={isSubmitting}
              >
                {isEn ? "Cancel" : "Batal"}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!newInv.tenant || !newInv.period || !newInv.amount || isSubmitting}
                onClick={handleCreateInvoice}
              >
                {isSubmitting ? (isEn ? "Creating..." : "Membuat...") : t("create")}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
