"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bell, CalendarCheck, CreditCard, Heart, MessageSquare, RotateCcw, Star } from "lucide-react";
import {
  buildDashboardActivities,
  timeAgoKey,
  type ActivityItem,
  type ActivityType,
} from "@/lib/dashboardActivity";
import { cn } from "@/lib/utils";

const ICONS: Record<ActivityType, React.ComponentType<{ className?: string }>> = {
  booking: CalendarCheck,
  payment: CreditCard,
  favorite: Heart,
  review: Star,
  status: Bell,
  refund: RotateCcw,
  info: MessageSquare,
};

const ICON_TINT: Record<ActivityType, string> = {
  booking: "bg-[#E8EFF8] text-[#33517C]",
  payment: "bg-[#E9F4EC] text-[#2F6B3C]",
  favorite: "bg-[#FBF3DC] text-[#8A6A1F]",
  review: "bg-[#F3EDE6] text-nk-accent",
  status: "bg-[#E8EFF8] text-[#33517C]",
  refund: "bg-[#FAEAE8] text-[#9C3B32]",
  info: "bg-nk-section text-nk-text-muted",
};

/** Riwayat aktivitas real user dari database - urutan terbaru di atas. */
export default function ActivityList({
  limit,
  items: providedItems,
}: {
  limit?: number;
  items?: ActivityItem[];
}) {
  const t = useTranslations("userDash.activity");
  const locale = useLocale();
  const [fetchedItems, setFetchedItems] = useState<ActivityItem[]>([]);

  useEffect(() => {
    if (providedItems !== undefined) return;
    let active = true;
    Promise.allSettled([
      fetch("/api/bookings").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/invoices").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/favorites").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/reviews").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([bkRes, invRes, favRes, revRes]) => {
        if (!active) return;
        const next = buildDashboardActivities({
          bookings: bkRes.status === "fulfilled" && Array.isArray(bkRes.value?.data) ? bkRes.value.data : [],
          invoices: invRes.status === "fulfilled" && Array.isArray(invRes.value?.data) ? invRes.value.data : [],
          favorites: favRes.status === "fulfilled" && Array.isArray(favRes.value?.data) ? favRes.value.data : [],
          reviews: revRes.status === "fulfilled" && Array.isArray(revRes.value?.data) ? revRes.value.data : [],
        });
        setFetchedItems(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [providedItems]);

  const items = providedItems ?? fetchedItems;
  const shown = limit ? items.slice(0, limit) : items;
  const now = new Date();

  if (shown.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-nk-text-muted">
        {locale === "id" ? "Belum ada aktivitas terbaru." : "No recent activity yet."}
      </p>
    );
  }

  return (
    <ul className="flex flex-col">
      {shown.map((a) => {
        const Icon = ICONS[a.type];
        const rel = timeAgoKey(a.at, now);
        return (
          <li key={a.id} className="flex items-start gap-3 border-b border-nk-border py-3 last:border-b-0">
            <span
              className={cn(
                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                ICON_TINT[a.type]
              )}
              aria-hidden="true"
            >
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-nk-text">
                {locale === "id" ? a.titleId : a.titleEn}
              </p>
              <p className="truncate text-xs text-nk-text-muted">{a.subject}</p>
            </div>
            <span className="shrink-0 whitespace-nowrap pt-1 text-xs text-nk-text-muted">
              {rel.count === undefined ? t(rel.key) : t(rel.key, { count: rel.count })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
