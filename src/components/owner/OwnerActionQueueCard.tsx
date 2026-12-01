"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { CheckCircle2, MessageSquare, Wrench, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { formatIDR } from "@/lib/utils";
import { isActiveUnpaidInvoice } from "@/lib/owner-dashboard-metrics";
import type { InsightInvoiceInput } from "@/components/OwnerDashboardInsights";

export interface PendingBookingRow {
  id: string;
  code: string;
  applicantName: string;
  propertyName: string;
  roomType: string;
  roomNumber: string;
  createdAt: string;
}

/** Combined operational queue card: unread telemetry strip, pending booking confirmations, and unpaid invoices. */
export default function OwnerActionQueueCard({
  pending,
  invoices,
  unreadMessagesCount,
  maintenanceCount,
}: {
  pending: PendingBookingRow[];
  invoices: InsightInvoiceInput[];
  unreadMessagesCount: number;
  maintenanceCount: number;
}) {
  const t = useTranslations("owner");
  const tInsights = useTranslations("owner.insights");
  const router = useRouter();
  const locale = useLocale();
  const isEn = locale === "en";

  const unpaid = invoices
    .filter(isActiveUnpaidInvoice)
    .map((inv) => ({
      id: inv.code || inv.id,
      tenantName: inv.tenant?.fullName || inv.tenantName || (isEn ? "Tenant" : "Penyewa"),
      period: inv.notes || inv.period || (isEn ? "Current cycle" : "Periode Berjalan"),
      amount: Number(inv.amountSnapshot || inv.amount || 0),
      dueDate: typeof inv.dueDate === "string" ? inv.dueDate.slice(0, 10) : "",
    }));

  const unpaidTotal = unpaid.reduce((sum, inv) => sum + inv.amount, 0);

  const shortcuts = [
    {
      label: isEn ? "Requests" : "Antrean",
      count: pending.length,
      href: "/owner/bookings",
      icon: CalendarClock,
      toneClass: pending.length > 0 ? "text-[#8A6A1F]" : "text-nk-text-muted",
    },
    {
      label: isEn ? "Messages" : "Pesan",
      count: unreadMessagesCount,
      href: "/owner/messages",
      icon: MessageSquare,
      toneClass: unreadMessagesCount > 0 ? "text-[#33517C]" : "text-nk-text-muted",
    },
    {
      label: isEn ? "Repairs" : "Perawatan",
      count: maintenanceCount,
      href: "/owner/complaints",
      icon: Wrench,
      toneClass: maintenanceCount > 0 ? "text-[#9C3B32]" : "text-nk-text-muted",
    },
  ] as const;

  return (
    <div className="flex h-full flex-col rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <div className="flex items-start justify-between gap-2 border-b border-nk-border p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-nk-text">{t("bookingPending")}</h2>
            {pending.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-[#FBF3DC] px-2 py-0.5 text-[11px] font-semibold text-[#8A6A1F] tabular-nums">
                {pending.length}
              </span>
            )}
          </div>
          <p className="text-xs text-nk-text-muted">
            {isEn
              ? "Tenant approvals, chats, and overdue invoices"
              : "Persetujuan sewa, pesan, dan tagihan aktif"}
          </p>
        </div>
        <Link
          href="/owner/bookings"
          className="shrink-0 text-xs font-medium text-nk-accent underline underline-offset-4 hover:text-nk-accent-dark"
        >
          {t("seeAll")}
        </Link>
      </div>

      {/* Compact operational counters */}
      <div className="grid grid-cols-3 divide-x divide-[#F1EFE9] border-b border-[#F1EFE9] bg-nk-warm/25">
        {shortcuts.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="flex items-center justify-between px-2.5 py-2.5 transition-colors hover:bg-nk-warm/50 sm:px-3.5"
          >
            <span className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-nk-text-muted sm:gap-1.5">
              <item.icon className={`size-3.5 shrink-0 ${item.toneClass}`} aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="ml-1 shrink-0 text-sm font-semibold tabular-nums text-nk-text sm:ml-1.5">
              {item.count}
            </span>
          </Link>
        ))}
      </div>

      {/* Pending bookings */}
      <div className="flex flex-1 flex-col divide-y divide-[#F1EFE9]">
        {pending.length === 0 ? (
          <div className="flex flex-1 items-center justify-center gap-2 px-5 py-8 text-xs text-nk-text-muted">
            <CheckCircle2 className="size-4 shrink-0 text-[#2F6B3C]" aria-hidden="true" />
            <span>{t("noPending")}</span>
          </div>
        ) : (
          pending.slice(0, 3).map((b) => (
            <div
              key={b.id}
              className="flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-nk-warm/30 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[#F3DFD7] bg-[#FDF8F6] text-xs font-semibold text-nk-accent">
                  {b.applicantName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-nk-text">{b.applicantName}</p>
                  <p className="truncate text-[11px] text-nk-text-muted">
                    {b.propertyName} · {b.roomType} ({b.roomNumber})
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                <Button
                  type="button"
                  variant="success"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => router.push("/owner/bookings")}
                >
                  {t("approve")}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => router.push("/owner/bookings")}
                >
                  {t("reject")}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Unpaid Invoices block pinned cleanly to card bottom */}
      <div className="mt-auto border-t border-nk-border p-5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-nk-text">{tInsights("invoices")}</p>
            <p className="mt-0.5 text-xs text-nk-text-muted tabular-nums">
              {unpaid.length > 0 ? (
                <>
                  <span className="font-semibold text-[#9C3B32]">{formatIDR(unpaidTotal)}</span>
                  {" · "}
                  <span>{tInsights("invoiceCount", { count: unpaid.length })}</span>
                </>
              ) : (
                t("allInvoicesPaid")
              )}
            </p>
          </div>
          <Link
            href="/owner/invoices"
            className="shrink-0 text-xs font-medium text-nk-accent underline underline-offset-4 hover:text-nk-accent-dark"
          >
            {tInsights("seeInvoices")}
          </Link>
        </div>

        {unpaid.length > 0 && (
          <div className="mt-3 divide-y divide-[#F1EFE9] rounded-lg border border-[#F1EFE9] bg-nk-warm/20 px-3">
            {unpaid.slice(0, 2).map((invoice) => {
              const dueLabel = invoice.dueDate
                ? new Date(`${invoice.dueDate}T00:00:00Z`).toLocaleDateString(
                    locale === "id" ? "id-ID" : "en-GB",
                    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }
                  )
                : "-";
              return (
                <div key={invoice.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-nk-text">{invoice.tenantName}</p>
                    <p className="truncate text-[11px] text-nk-text-muted tabular-nums">
                      {invoice.id} · {tInsights("due", { date: dueLabel })}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-[#9C3B32] tabular-nums">
                    {formatIDR(invoice.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
