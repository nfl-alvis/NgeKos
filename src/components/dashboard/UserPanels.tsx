"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Check, Heart, KeyRound, Star } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { StatusBadge } from "@/components/StatusBadge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useSession } from "@/components/SessionProvider";
import type { Booking, BookingStatus } from "@/lib/data/types";
import { toggleDbFavorite, useDbFavorites } from "@/lib/favoritesClient";
import { useTenantSession } from "@/hooks/useTenantSession";
import { cn, formatIDR } from "@/lib/utils";
import { DashSection } from "@/components/dashboard/DashSection";
import { getKosImage } from "@/lib/kosImages";
import { toast } from "@/hooks/use-toast";

export interface UserPaymentItem {
  id: string;
  bookingId: string;
  propertyName: string;
  amount: number;
  status: "pending" | "paid" | "failed" | "refunding" | "refunded";
  at: string;
}

export interface UserReviewItem {
  id: string;
  propertyId?: string;
  propertySlug: string;
  propertyName: string;
  authorName: string;
  mine: boolean;
  rating: number;
  at: string;
  editable: boolean;
  body: string;
}

interface ReviewablePropertyItem {
  id: string;
  slug: string;
  name: string;
}

interface ApiRecommendProperty {
  id: string;
  slug: string;
  name: string;
  city: string;
  district: string;
  minPrice: number;
  rating: number;
}

/** tanggal jatuh tempo bayar = createdAt + payDeadlineMin */
function payDeadline(b: Booking) {
  const start = new Date(b.createdAt).getTime();
  return new Date(start + b.payDeadlineMin * 60_000);
}

/* ===== 1. Booking aktif - panel paling penting di /dashboard ===== */

export function ActiveBookingPanel({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("userDash.booking");
  const locale = useLocale();
  const router = useRouter();

  const [items, setItems] = useState<Booking[]>([]);

  useEffect(() => {
    fetch("/api/bookings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const raw = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.data?.items)
          ? json.data.items
          : null;
        if (raw) {
          const statusMap: Record<string, BookingStatus> = {
            PENDING: "pending",
            APPROVED_AWAITING_PAYMENT: "approved-awaiting-payment",
            ACTIVE: "active",
            REJECTED: "rejected",
            EXPIRED: "expired",
            CANCELLED: "cancelled",
            COMPLETED: "active",
          };
          const mapped: Booking[] = raw.map((b: any) => ({
            id: b.code || b.id,
            propertySlug: b.property?.slug || b.propertyId || "",
            propertyName: b.property?.name || "Kost",
            city: b.property?.city || "",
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
            timeline: [],
            payments: [],
          }));
          setItems(mapped);
        }
      })
      .catch(() => {});
  }, []);

  const open = items
    .filter((b) => b.status === "pending" || b.status === "approved-awaiting-payment")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const list = compact ? open.slice(0, 2) : open;

  if (list.length === 0) {
    return (
      <DashSection title={t("title")} bodyClass="p-6">
        <p className="text-sm text-nk-text-muted">{t("empty")}</p>
        <Link
          href="/kost"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-nk-accent hover:underline"
        >
          {t("explore")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </DashSection>
    );
  }

  return (
    <DashSection
      title={t("title")}
      right={
        <Link href="/dashboard/bookings" className="text-xs font-medium text-nk-accent hover:underline">
          {t("seeAll")}
        </Link>
      }
      bodyClass="divide-y divide-nk-border"
    >
      {list.map((b) => {
        const isPaid = b.status === "active";
        const isAwaitingPayment = b.status === "approved-awaiting-payment";
        const deadline = payDeadline(b);
        const fmt = (d: Date) =>
          d.toLocaleDateString(locale === "id" ? "id-ID" : "en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
          });
        return (
          <article key={b.id} className="flex flex-col gap-4 p-4">
            <div className="flex items-start gap-3">
              <Image
                src={getKosImage(b.propertySlug, "main")}
                alt=""
                width={48}
                height={48}
                className="size-12 shrink-0 rounded-md object-cover"
              />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-semibold text-nk-text">{b.propertyName}</h3>
                <p className="truncate text-xs text-nk-text-muted">
                  {b.roomType} · {t("room", { room: b.roomNumber })}
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-nk-text">
                  {formatIDR(b.monthlyPrice)}
                </p>
              </div>
              <span className="shrink-0 font-mono text-xs text-nk-text-muted">{b.id}</span>
            </div>

            {/* dua status berdampingan: proses booking + proses bayar */}
            <dl className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-nk-border bg-nk-bg p-3">
                <dt className="text-xs text-nk-text-muted">{t("bookingStatus")}</dt>
                <dd className="mt-1.5">
                  <StatusBadge color={b.status === "pending" ? "yellow" : "blue"}>
                    {b.status === "pending" ? t("statusPendingBooking") : t("statusAwaitOwner")}
                  </StatusBadge>
                </dd>
              </div>
              <div className="rounded-lg border border-nk-border bg-nk-bg p-3">
                <dt className="text-xs text-nk-text-muted">{t("paymentStatus")}</dt>
                <dd className="mt-1.5">
                  {b.status === "pending" ? (
                    <StatusBadge color="gray">{t("statusAwaitOwner")}</StatusBadge>
                  ) : isPaid ? (
                    <StatusBadge color="green">{t("statusPaid")}</StatusBadge>
                  ) : (
                    <StatusBadge color="yellow">{t("statusUnpaid")}</StatusBadge>
                  )}
                </dd>
              </div>
            </dl>

            {isAwaitingPayment && (
              <p className="text-xs text-nk-text-muted">
                {t("payBefore")}{" "}
                <span className="font-medium text-[#9C3B32]">
                  {fmt(deadline)}, {deadline.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {isAwaitingPayment && (
                <button
                  type="button"
                  onClick={() => router.push(`/dashboard/bookings/${b.id}/pay`)}
                  className="inline-flex items-center justify-center bg-nk-accent px-4 py-2 text-sm font-medium text-nk-text-inverse transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent active:scale-[0.99]"
                >
                  {t("payNow")}
                </button>
              )}
              <Link
                href="/dashboard/bookings"
                className="inline-flex items-center justify-center border border-nk-border bg-nk-surface px-4 py-2 text-sm text-nk-text transition-colors hover:bg-nk-warm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent active:scale-[0.99]"
              >
                {t("detail")}
              </Link>
            </div>
          </article>
        );
      })}
    </DashSection>
  );
}

/* ===== 2. Status pembayaran ===== */

const PAY_COLOR = {
  pending: "yellow",
  paid: "green",
  failed: "red",
  refunding: "red",
  refunded: "gray",
} as const;

export function PaymentsPanel({ limit }: { limit?: number }) {
  const t = useTranslations("userDash.payments");
  const locale = useLocale();
  const router = useRouter();
  const [dbPayments, setDbPayments] = useState<UserPaymentItem[]>([]);

  useEffect(() => {
    fetch("/api/invoices")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data && Array.isArray(json.data) && json.data.length > 0) {
          const mapped: UserPaymentItem[] = json.data.map((inv: any) => ({
            id: inv.id,
            bookingId: inv.agreement?.booking?.code || inv.code || inv.id,
            propertyName: inv.property?.name || inv.propertyName || "Kost",
            amount: Number(inv.amount || inv.amountSnapshot || 0),
            status: inv.status === "PAID" ? "paid" : "pending",
            at: typeof inv.dueDate === "string" ? inv.dueDate : new Date().toISOString(),
          }));
          setDbPayments(mapped);
        }
      })
      .catch(() => {});
  }, []);

  const combined = dbPayments;
  const rows = limit ? combined.slice(0, limit) : combined;
  const pending = combined.find((p) => p.status === "pending");

  return (
    <DashSection
      title={t("title")}
      right={
        <Link href="/dashboard/payments" className="text-xs font-medium text-nk-accent hover:underline">
          {t("seeAll")}
        </Link>
      }
      bodyClass="divide-y divide-nk-border"
    >
      {rows.map((p) => (
        <div key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-nk-text">{p.propertyName}</p>
            <p className="truncate text-xs text-nk-text-muted">
              {p.bookingId} ·{" "}
              {new Date(p.at).toLocaleDateString(locale === "id" ? "id-ID" : "en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              })}
            </p>
            {p.status === "refunding" && (
              <p className="mt-1 text-xs text-[#9C3B32]">{t("refundingNote")}</p>
            )}
            {p.status === "paid" && (
              <p className="mt-1 text-xs text-nk-text-muted">{t("awaitOwnerNote")}</p>
            )}
          </div>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-nk-text">{formatIDR(p.amount)}</p>
          <div className="flex shrink-0 items-center gap-2 sm:w-40 sm:justify-end">
            <StatusBadge color={PAY_COLOR[p.status]}>{t(`status.${p.status}`)}</StatusBadge>
            {p.status === "pending" && (
              <button
                type="button"
                onClick={() => router.push("/tenant/bills")}
                className="text-xs font-medium text-nk-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
              >
                {t("payNow")}
              </button>
            )}
          </div>
        </div>
      ))}
      {!limit && rows.length === 0 && <p className="p-6 text-sm text-nk-text-muted">{t("empty")}</p>}
      {limit && pending === undefined && (
        <p className="p-4 text-xs text-nk-text-muted">{t("allSet")}</p>
      )}
    </DashSection>
  );
}

/* ===== 3. Favorit ===== */

export function FavoritesPanel({ limit, full = false }: { limit?: number; full?: boolean }) {
  const t = useTranslations("userDash.favorites");
  const favStore = useDbFavorites(true);

  const handleRemove = async (slug: string, id: string) => {
    try {
      await toggleDbFavorite(slug, id);
      toast.success("Dihapus dari daftar favorit.");
    } catch {
      toast.error("Gagal memperbarui daftar favorit.");
    }
  };

  const items = limit ? favStore.items.slice(0, limit) : favStore.items;

  if (items.length === 0) {
    return (
      <DashSection title={t("title")} bodyClass="p-6">
        <p className="text-sm text-nk-text-muted">{t("empty")}</p>
        <Link href="/kost" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-nk-accent hover:underline">
          {t("explore")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </DashSection>
    );
  }

  return (
    <DashSection
      title={t("title")}
      right={
        !full ? (
          <Link href="/dashboard/favorites" className="text-xs font-medium text-nk-accent hover:underline">
            {t("seeAll")}
          </Link>
        ) : undefined
      }
      bodyClass={full ? "p-4" : "divide-y divide-nk-border"}
    >
      {full ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => (
            <article key={p.slug} className="flex flex-col overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
              <Link href={`/kost/${p.slug}`} className="relative block aspect-[16/9] bg-nk-section">
                <Image src={getKosImage(p.slug, "main")} alt={p.name} fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover" />
              </Link>
              <div className="flex flex-1 flex-col gap-1 p-3">
                <p className="truncate text-sm font-medium text-nk-text">{p.name}</p>
                <p className="text-xs tabular-nums text-nk-text-muted">
                  {formatIDR(p.minPrice)} {t("perMonth")}
                </p>
                <p className="flex items-center gap-1 text-xs">
                  <Star className="size-3.5 fill-nk-star text-nk-star" aria-hidden="true" />
                  <span className="font-medium text-nk-star">{p.rating.toFixed(1)}</span>
                </p>
                <button
                  type="button"
                  onClick={() => void handleRemove(p.slug, p.id)}
                  className="mt-2 inline-flex items-center justify-center gap-1.5 border border-nk-border px-3 py-1.5 text-xs text-nk-text transition-colors hover:bg-nk-warm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
                >
                  <Heart className="size-3.5 fill-nk-accent text-nk-accent" aria-hidden="true" />
                  {t("remove")}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        items.map((p) => (
          <div key={p.slug} className="flex items-center gap-3 p-4">
            <Image
              src={getKosImage(p.slug, "main")}
              alt=""
              width={44}
              height={44}
              className="size-11 shrink-0 rounded-md object-cover"
            />
            <div className="min-w-0 flex-1">
              <Link href={`/kost/${p.slug}`} className="block truncate text-sm font-medium text-nk-text hover:text-nk-accent">
                {p.name}
              </Link>
              <p className="truncate text-xs text-nk-text-muted">
                {formatIDR(p.minPrice)} {t("perMonth")}
              </p>
            </div>
            <p className="flex shrink-0 items-center gap-1 text-xs">
              <Star className="size-3.5 fill-nk-star text-nk-star" aria-hidden="true" />
              <span className="font-medium text-nk-star tabular-nums">{p.rating.toFixed(1)}</span>
            </p>
            <button
              type="button"
              onClick={() => void handleRemove(p.slug, p.id)}
              aria-label={t("remove")}
              className="shrink-0 rounded-md p-1.5 text-nk-text-muted transition-colors hover:bg-nk-warm hover:text-[#9C3B32] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
            >
              <Heart className="size-4 fill-current" aria-hidden="true" />
            </button>
          </div>
        ))
      )}
    </DashSection>
  );
}

/* ===== 4. Kos aktif - shortcut ke dashboard tenant ===== */

export function ActiveKostCard() {
  const t = useTranslations("userDash.activeKost");
  const { tenant } = useTenantSession();

  if (!tenant.hasActiveBooking) {
    return null;
  }

  const needsCheckIn = !tenant.checkedInAt && !tenant.checkedOutAt;

  return (
    <section className="flex flex-col gap-1 overflow-hidden rounded-xl ring-1 ring-foreground/10 bg-[#E9F4EC]">
      <div className="flex items-center justify-between px-4 pb-1 pt-3">
        <h2 className="text-sm font-semibold text-nk-text">{t("title")}</h2>
        <div className="flex items-center gap-2">
          {needsCheckIn && <StatusBadge color="blue">Menunggu Check-in</StatusBadge>}
          <StatusBadge color="green">{t("status")}</StatusBadge>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 rounded-lg bg-nk-surface p-4 ring-1 ring-foreground/10 sm:flex-row sm:items-center">
        <Image
          src={getKosImage(tenant.propertySlug, "main")}
          alt=""
          width={64}
          height={64}
          className="size-16 shrink-0 rounded-lg object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-nk-text">{tenant.propertyName}</p>
          <p className="mt-0.5 text-xs text-nk-text-muted">
            {t("room", { room: tenant.roomNumber })} · {tenant.roomType}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted">{tenant.propertyAddress}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {needsCheckIn && (
            <Link
              href={`/tenant/contract?action=checkin${tenant.id ? `&bookingId=${tenant.id}` : ""}`}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <KeyRound className="size-4" aria-hidden="true" />
              Check-in Sekarang
            </Link>
          )}
          <Link
            href="/tenant/dashboard"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 bg-nk-accent px-4 py-2.5 text-sm font-medium text-nk-text-inverse transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
          >
            {t("cta")}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ===== 5. Review saya ===== */

export function ReviewsPanel({ limit }: { limit?: number }) {
  const t = useTranslations("userDash.reviews");
  const { user } = useSession();
  const [reviews, setReviews] = useState<UserReviewItem[]>([]);
  const [reviewableProps, setReviewableProps] = useState<ReviewablePropertyItem[]>([]);
  const [editing, setEditing] = useState<UserReviewItem | null>(null);
  const [body, setBody] = useState("");
  const [rating, setRating] = useState(5);
  const [saving, setSaving] = useState(false);

  const loadReviews = useCallback(async () => {
    try {
      const [revRes, bookRes] = await Promise.all([
        fetch("/api/reviews"),
        fetch("/api/bookings?as=applicant"),
      ]);

      const revJson = revRes.ok ? await revRes.json() : null;
      const rawRevs = Array.isArray(revJson?.data) ? revJson.data : [];
      const mappedRevs: UserReviewItem[] = rawRevs.map((r: any) => ({
        id: r.id,
        propertyId: r.propertyId || r.property?.id,
        propertySlug: r.property?.slug || "",
        propertyName: r.property?.name || "Kost",
        authorName: r.author?.fullName || user?.name || "Saya",
        mine: true,
        rating: Number(r.rating || 5),
        at: typeof r.createdAt === "string" ? r.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
        editable: true,
        body: r.body || "",
      }));
      setReviews(mappedRevs);

      const bookJson = bookRes.ok ? await bookRes.json() : null;
      const rawBookings = Array.isArray(bookJson?.data) ? bookJson.data : [];
      const reviewedPropIds = new Set(mappedRevs.map((rv) => rv.propertyId).filter(Boolean));
      const eligible = new Map<string, ReviewablePropertyItem>();
      for (const b of rawBookings) {
        if (b.status !== "ACTIVE" && b.status !== "COMPLETED") continue;
        const propId = b.property?.id || b.propertyId;
        const propSlug = b.property?.slug || "";
        const propName = b.property?.name || "Kost";
        if (propId && !reviewedPropIds.has(propId) && !eligible.has(propId)) {
          eligible.set(propId, { id: propId, slug: propSlug, name: propName });
        }
      }
      setReviewableProps([...eligible.values()]);
    } catch {
      // Keep current state cleanly on transient failure
    }
  }, [user?.name]);

  useEffect(() => {
    let cancelled = false;
    const timer = Promise.resolve().then(() => {
      if (!cancelled) void loadReviews();
    });
    void timer;
    return () => {
      cancelled = true;
    };
  }, [loadReviews]);

  const shown = limit ? reviews.slice(0, limit) : reviews;

  const openEdit = (r: UserReviewItem) => {
    setEditing(r);
    setBody(r.body);
    setRating(r.rating);
  };

  const commit = async () => {
    if (!editing || saving) return;
    setSaving(true);
    try {
      const isNew = editing.id.startsWith("ur-new-") || !editing.id;
      const url = isNew ? "/api/reviews" : `/api/reviews/${editing.id}`;
      const method = isNew ? "POST" : "PATCH";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          body: body.trim(),
          ...(editing.propertySlug ? { propertySlug: editing.propertySlug } : {}),
          ...(editing.propertyId ? { propertyId: editing.propertyId } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message || "Gagal menyimpan ulasan.");
      }
      await loadReviews();
      setEditing(null);
      toast.success(t("saved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan ulasan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashSection
      title={t("title")}
      right={
        <Link href="/dashboard/reviews" className="text-xs font-medium text-nk-accent hover:underline">
          {t("seeAll")}
        </Link>
      }
      bodyClass="divide-y divide-nk-border"
    >
      {shown.length === 0 && reviewableProps.length === 0 && (
        <p className="p-6 text-sm text-nk-text-muted">{t("empty")}</p>
      )}
      {shown.map((r) => (
        <div key={r.id} className="flex flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-nk-text">{r.propertyName}</p>
              <p className="flex items-center gap-1 text-xs text-nk-text-muted">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={cn("size-3", i < r.rating ? "fill-nk-star text-nk-star" : "text-nk-border")}
                    aria-hidden="true"
                  />
                ))}
              </p>
            </div>
            {r.editable ? (
              <button
                type="button"
                onClick={() => openEdit(r)}
                className="shrink-0 border border-nk-border px-3 py-1.5 text-xs text-nk-text transition-colors hover:bg-nk-warm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
              >
                {t("edit")}
              </button>
            ) : (
              <StatusBadge color="gray">{t("closed")}</StatusBadge>
            )}
          </div>
          <p className="line-clamp-2 text-sm text-nk-text-muted">{r.body}</p>
        </div>
      ))}

      {/* kos yang sudah pernah disewa aktif/selesai dan belum direview */}
      {reviewableProps.map((prop) => (
        <div key={prop.id} className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-nk-text">{prop.name}</p>
            <p className="text-xs text-nk-text-muted">{t("writePrompt")}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditing({
                id: `ur-new-${prop.id}`,
                propertyId: prop.id,
                propertySlug: prop.slug,
                propertyName: prop.name,
                authorName: user?.name || "Saya",
                mine: true,
                rating: 5,
                at: new Date().toISOString().slice(0, 10),
                editable: true,
                body: "",
              });
              setBody("");
              setRating(5);
            }}
            className="shrink-0 bg-nk-accent px-3 py-1.5 text-xs font-medium text-nk-text-inverse transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
          >
            {t("write")}
          </button>
        </div>
      ))}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <h2 className="pr-8 text-lg font-medium text-nk-text">{t("dialogTitle")}</h2>
          <p className="mt-1 text-sm text-nk-text-muted">{editing?.propertyName}</p>
          <div className="mt-5">
            <Label className="text-sm text-nk-text">{t("ratingLabel")}</Label>
            <div className="mt-2 flex gap-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setRating(i + 1)}
                  aria-label={`${i + 1}`}
                  className="rounded-md p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent"
                >
                  <Star className={cn("size-6", i < rating ? "fill-nk-star text-nk-star" : "text-nk-border")} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            <Label htmlFor="review-body" className="text-sm text-nk-text">
              {t("bodyLabel")}
            </Label>
            <Textarea
              id="review-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              className="mt-2"
              placeholder={t("bodyPlaceholder")}
            />
          </div>
          <button
            type="button"
            onClick={() => void commit()}
            disabled={saving || body.trim().length < 10}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 bg-nk-accent px-5 py-3 text-sm font-medium text-nk-text-inverse transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="size-4" aria-hidden="true" />
            {saving ? "..." : t("submit")}
          </button>
        </DialogContent>
      </Dialog>
    </DashSection>
  );
}

/* ===== 6. Rekomendasi kos ===== */

export function RecommendationsPanel() {
  const t = useTranslations("userDash.recommend");
  const favStore = useDbFavorites(true);
  const [catalog, setCatalog] = useState<ApiRecommendProperty[]>([]);
  const [bookedSlugs, setBookedSlugs] = useState<string[]>([]);

  useEffect(() => {
    Promise.allSettled([
      fetch("/api/properties?limit=12&sort=rating").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/bookings?as=applicant").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([propRes, bkRes]) => {
        if (propRes.status === "fulfilled" && Array.isArray(propRes.value?.data?.items)) {
          setCatalog(propRes.value.data.items);
        } else if (propRes.status === "fulfilled" && Array.isArray(propRes.value?.data)) {
          setCatalog(propRes.value.data);
        }
        if (bkRes.status === "fulfilled" && Array.isArray(bkRes.value?.data)) {
          const slugs = bkRes.value.data
            .map((b: any) => b.property?.slug)
            .filter(Boolean);
          setBookedSlugs(slugs);
        }
      })
      .catch(() => {});
  }, []);

  const targetCity = favStore.items[0]?.city ?? catalog[0]?.city ?? "Malang";
  const list = catalog
    .filter((p) => !favStore.slugs.includes(p.slug) && !bookedSlugs.includes(p.slug))
    .sort((a, b) => Number(b.city === targetCity) - Number(a.city === targetCity) || b.rating - a.rating)
    .slice(0, 4);

  return (
    <DashSection
      title={t("title")}
      right={<span className="text-xs text-nk-text-muted">{t("forCity", { city: targetCity })}</span>}
      bodyClass="divide-y divide-nk-border"
    >
      {list.length === 0 && <p className="p-6 text-sm text-nk-text-muted">{t("empty")}</p>}
      {list.map((p) => (
        <div key={p.slug} className="flex items-center gap-3 p-4">
          <Image
            src={getKosImage(p.slug, "main")}
            alt=""
            width={44}
            height={44}
            className="size-11 shrink-0 rounded-md object-cover"
          />
          <div className="min-w-0 flex-1">
            <Link href={`/kost/${p.slug}`} className="block truncate text-sm font-medium text-nk-text hover:text-nk-accent">
              {p.name}
            </Link>
            <p className="truncate text-xs text-nk-text-muted">
              {p.district}, {p.city} · {formatIDR(p.minPrice)} {t("perMonth")}
            </p>
          </div>
          <p className="flex shrink-0 items-center gap-1 text-xs">
            <Star className="size-3.5 fill-nk-star text-nk-star" aria-hidden="true" />
            <span className="font-medium text-nk-star tabular-nums">{p.rating.toFixed(1)}</span>
          </p>
          <button
            type="button"
            onClick={() => void toggleDbFavorite(p.slug, p.id)}
            aria-label={t("save")}
            className={cn(
              "shrink-0 rounded-md p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nk-accent",
              favStore.slugs.includes(p.slug) ? "text-nk-accent" : "text-nk-text-muted hover:bg-nk-warm hover:text-nk-accent"
            )}
          >
            <Heart className={cn("size-4", favStore.slugs.includes(p.slug) && "fill-current")} aria-hidden="true" />
          </button>
        </div>
      ))}
    </DashSection>
  );
}
