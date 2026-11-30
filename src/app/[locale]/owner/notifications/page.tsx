"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, Bell, CheckCheck, RefreshCw } from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  at: string;
  type: "booking" | "payment" | "subscription";
  read?: boolean;
}

interface RawNotifDto {
  id: string;
  title: string;
  body: string;
  at?: string;
  createdAt?: string;
  type?: string;
  read?: boolean;
  readAt?: string | null;
}

async function fetchOwnerNotifications(isEn: boolean, signal?: AbortSignal): Promise<NotificationItem[]> {
  const res = await fetch("/api/notifications", { signal });
  if (!res.ok) {
    throw new Error(isEn ? "Unable to load notifications." : "Gagal memuat notifikasi.");
  }
  const json = await res.json();
  if (!json?.data || !Array.isArray(json.data)) return [];
  return (json.data as RawNotifDto[]).map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    at:
      typeof n.at === "string"
        ? n.at
        : typeof n.createdAt === "string"
          ? n.createdAt
          : new Date().toISOString(),
    type: (n.type ? n.type.toLowerCase() : "booking") as NotificationItem["type"],
    read: typeof n.read === "boolean" ? n.read : Boolean(n.readAt),
  }));
}

function NotificationsSkeleton() {
  return (
    <div className="divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface">
      {[1, 2, 3, 4, 5].map((idx) => (
        <div key={idx} className="flex items-start gap-4 p-4">
          <Skeleton className="mt-1.5 size-2.5 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-3.5 w-full max-w-md" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function OwnerNotificationsPage() {
  const t = useTranslations("owner.notif");
  const locale = useLocale();
  const isEn = locale === "en";
  const [list, setList] = useState<NotificationItem[]>([]);
  const [read, setRead] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnerNotifications(isEn, controller.signal)
      .then((mapped) => {
        setLoadError(false);
        setList(mapped);
        setRead(mapped.filter((m) => m.read).map((m) => m.id));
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

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchOwnerNotifications(isEn)
      .then((mapped) => {
        setLoadError(false);
        setList(mapped);
        setRead(mapped.filter((m) => m.read).map((m) => m.id));
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  const unread = list.filter((n) => !read.includes(n.id) && !n.read);

  const typeMeta: Record<string, { label: string; color: "blue" | "green" | "yellow" | "gray" }> = {
    booking: { label: t("typeBooking"), color: "yellow" },
    payment: { label: t("typePayment"), color: "green" },
    subscription: { label: t("typeSubscription"), color: "blue" },
  };

  const handleMarkAllRead = () => {
    setRead(list.map((n) => n.id));
    fetch("/api/notifications", { method: "PATCH" }).catch(() => {});
  };

  const handleMarkSingleRead = (id: string) => {
    setRead((prev) => (prev.includes(id) ? prev : [...prev, id]));
    fetch(`/api/notifications/${id}`, { method: "PATCH" }).catch(() => {});
  };

  return (
    <DashboardShell role="owner">
      <div className="space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
              {t("title")}
            </h1>
            <p className="mt-1 text-sm text-nk-text-muted tabular-nums">
              {unread.length > 0
                ? isEn
                  ? `${unread.length} unread notification${unread.length > 1 ? "s" : ""}`
                  : `${unread.length} notifikasi belum dibaca`
                : isEn
                  ? "All caught up with bookings, payments, and account updates."
                  : "Semua pembaruan booking, pembayaran, dan akun sudah terbaca."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {unread.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={handleMarkAllRead}>
                <CheckCheck className="size-3.5" aria-hidden="true" />
                {t("markAll")}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
            >
              <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {isEn ? "Refresh" : "Segarkan"}
            </Button>
          </div>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {isEn ? "Unable to load notifications." : "Gagal memuat daftar notifikasi."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRefresh} disabled={isRefreshing}>
              <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <NotificationsSkeleton />
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-nk-border bg-nk-surface/60 px-6 py-16 text-center">
            <div className="mb-3 flex size-12 items-center justify-center rounded-xl border border-nk-border bg-nk-surface text-nk-text-muted">
              <Bell className="size-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-nk-text">{t("empty")}</p>
            <p className="mt-1 max-w-xs text-xs text-nk-text-muted">
              {isEn
                ? "Incoming booking alerts and payout confirmations will appear here."
                : "Notifikasi pengajuan booking dan konfirmasi pencairan dana akan muncul di sini."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            {list.map((n) => {
              const isRead = read.includes(n.id) || Boolean(n.read);
              const badge = typeMeta[n.type] ?? { label: n.type, color: "gray" as const };
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleMarkSingleRead(n.id)}
                  className={`flex w-full items-start gap-4 p-4 text-left transition-colors cursor-pointer hover:bg-nk-warm/40 ${
                    !isRead ? "bg-[#FDF8F6]/60" : ""
                  }`}
                >
                  <span
                    className={`mt-2 size-2 shrink-0 rounded-full ${
                      isRead ? "bg-nk-border" : "bg-nk-accent"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={`text-sm ${isRead ? "text-nk-text-muted" : "font-semibold text-nk-text"}`}>
                        {n.title}
                      </span>
                      <StatusBadge color={badge.color} className="text-[10px]">
                        {badge.label}
                      </StatusBadge>
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-nk-text-muted">{n.body}</span>
                    <span className="mt-1.5 block text-[11px] tabular-nums text-nk-text-muted/80">
                      {new Date(n.at).toLocaleString(isEn ? "en-GB" : "id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
