"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, CalendarCheck, CreditCard, Heart, Star } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/components/SessionProvider";
import { useDbFavorites } from "@/lib/favoritesClient";
import { buildDashboardActivities } from "@/lib/dashboardActivity";
import {
  ActiveBookingPanel,
  ActiveKostCard,
  FavoritesPanel,
  PaymentsPanel,
  RecommendationsPanel,
  ReviewsPanel,
} from "@/components/dashboard/UserPanels";
import ActivityList from "@/components/dashboard/ActivityList";
import UserDashboardShell from "@/components/dashboard/UserDashboardShell";

/**
 * Dashboard user biasa - "aktivitas saya mencari dan mendapatkan kos".
 * Seluruh statistik, status pembayaran, favorit, ulasan, dan aktivitas berasal
 * langsung dari API database PostgreSQL.
 */
export default function UserDashboardPage() {
  const t = useTranslations("userDash");
  const locale = useLocale();
  const { user } = useSession();
  const favStore = useDbFavorites(Boolean(user));

  const firstName = (user?.name ?? "Pengguna").split(" ")[0];
  const [rawBookings, setRawBookings] = useState<any[]>([]);
  const [rawInvoices, setRawInvoices] = useState<any[]>([]);
  const [rawReviews, setRawReviews] = useState<any[]>([]);

  useEffect(() => {
    Promise.allSettled([
      fetch("/api/bookings").then((res) => (res.ok ? res.json() : null)),
      fetch("/api/invoices").then((res) => (res.ok ? res.json() : null)),
      fetch("/api/reviews").then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([bkRes, invRes, revRes]) => {
        if (bkRes.status === "fulfilled" && bkRes.value) {
          const bkData = Array.isArray(bkRes.value?.data)
            ? bkRes.value.data
            : Array.isArray(bkRes.value?.data?.items)
              ? bkRes.value.data.items
              : [];
          setRawBookings(bkData);
        }
        if (invRes.status === "fulfilled" && Array.isArray(invRes.value?.data)) {
          setRawInvoices(invRes.value.data);
        }
        if (revRes.status === "fulfilled" && Array.isArray(revRes.value?.data)) {
          setRawReviews(revRes.value.data);
        }
      })
      .catch(() => {});
  }, []);

  const totalBookings = rawBookings.length;
  const openBookings = rawBookings.filter((b: any) =>
    ["PENDING", "APPROVED_AWAITING_PAYMENT"].includes(b.status)
  ).length;

  const pendingPay = rawInvoices.filter(
    (inv: any) => inv.status !== "PAID" && inv.status !== "CANCELLED"
  ).length;
  const reviewCount = rawReviews.length;
  const hasAnyBooking = totalBookings > 0;

  const activities = useMemo(
    () =>
      buildDashboardActivities({
        bookings: rawBookings,
        invoices: rawInvoices,
        favorites: favStore.items.map((f) => ({ slug: f.slug, name: f.name })),
        reviews: rawReviews,
      }),
    [rawBookings, rawInvoices, favStore.items, rawReviews]
  );

  const stats = [
    {
      key: "bookings",
      icon: CalendarCheck,
      value: String(totalBookings),
      sub: t("statBookingsSub", { count: openBookings }),
      tint: "bg-[#E8EFF8]",
      iconTint: "bg-[#D3E0F0] text-[#33517C]",
      href: "/dashboard/bookings",
    },
    {
      key: "favorites",
      icon: Heart,
      value: String(favStore.slugs.length),
      sub: t("statFavoritesSub"),
      tint: "bg-[#FBF3DC]",
      iconTint: "bg-[#F3E3B8] text-[#8A6A1F]",
      href: "/dashboard/favorites",
    },
    {
      key: "pending",
      icon: CreditCard,
      value: String(pendingPay),
      sub: pendingPay > 0 ? t("statPendingSubOpen") : t("statPendingSubClear"),
      tint: pendingPay > 0 ? "bg-[#FAEAE8]" : "bg-[#E9F4EC]",
      iconTint:
        pendingPay > 0
          ? "bg-[#F3D7D3] text-[#9C3B32]"
          : "bg-[#CFE8D6] text-[#2F6B3C]",
      href: "/dashboard/payments",
    },
    {
      key: "reviews",
      icon: Star,
      value: String(reviewCount),
      sub: t("statReviewsSub"),
      tint: "bg-[#F3EDE6]",
      iconTint: "bg-nk-accent-subtle text-nk-accent",
      href: "/dashboard/reviews",
    },
  ] as const;

  return (
    <UserDashboardShell title={t("title")} greeting={t("welcome", { name: firstName })}>
      {/* ringkasan aktivitas */}
      <div className="mb-10 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((s) => (
          <Link
            key={s.key}
            href={s.href}
            className={`flex flex-col gap-1 overflow-hidden rounded-xl ring-1 ring-foreground/10 transition-colors hover:ring-nk-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent ${s.tint}`}
          >
            <p className="px-4 pb-1 pt-3 text-sm font-semibold text-nk-text">{t(`stat.${s.key}`)}</p>
            <div className="flex flex-1 flex-col rounded-lg bg-nk-surface p-4 ring-1 ring-foreground/10">
              <div className="flex items-center gap-3">
                <div className={`flex size-10 shrink-0 items-center justify-center rounded-full ${s.iconTint}`}>
                  <s.icon className="size-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                    {s.value}
                  </p>
                  <p className="truncate text-xs text-nk-text-muted">{s.sub}</p>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* kos aktif (jika sudah jadi tenant) */}
      <div className="mb-6">
        <ActiveKostCard />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* kolom kiri: booking aktif + pembayaran + review */}
        <div className="flex flex-col gap-6 lg:col-span-2">
          <ActiveBookingPanel compact />
          <PaymentsPanel limit={3} />
          <div className="grid gap-6 xl:grid-cols-2">
            <FavoritesPanel limit={3} />
            <ReviewsPanel limit={2} />
          </div>
          {!hasAnyBooking && <RecommendationsPanel />}
        </div>

        {/* kolom kanan: aktivitas + rekomendasi */}
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-1 overflow-hidden rounded-xl ring-1 ring-foreground/10 bg-nk-section">
            <div className="flex items-center justify-between px-4 pb-1 pt-3">
              <h2 className="text-sm font-semibold text-nk-text">{t("activity.title")}</h2>
              <span className="text-xs text-nk-text-muted tabular-nums">{activities.length}</span>
            </div>
            <div className="flex-1 rounded-lg bg-nk-surface px-4 ring-1 ring-foreground/10">
              <ActivityList limit={6} items={activities} />
            </div>
          </section>

          {hasAnyBooking && <RecommendationsPanel />}

          {/* jelajahi kos - CTA tetap tersedia walau sedang menempati kos */}
          <section className="flex flex-col gap-1 overflow-hidden rounded-xl ring-1 ring-foreground/10 bg-[#F3EDE6]">
            <h2 className="px-4 pb-1 pt-3 text-sm font-semibold text-nk-text">{t("explore.title")}</h2>
            <div className="flex flex-1 flex-col gap-3 rounded-lg bg-nk-surface p-4 ring-1 ring-foreground/10">
              <p className="text-sm text-nk-text-muted">
                {t("explore.body", { count: reviewCount })}
              </p>
              <Link
                href="/kost"
                className="inline-flex items-center justify-center gap-1.5 bg-nk-accent px-4 py-2.5 text-sm font-medium text-nk-text-inverse transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
              >
                {t("explore.cta")}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      </div>

      <p className="mt-8 text-xs text-nk-text-muted">
        {locale === "id"
          ? "Semua angka mengikuti data transaksi terbaru di akun Anda."
          : "All figures reflect live transaction records in your account."}
      </p>
    </UserDashboardShell>
  );
}
