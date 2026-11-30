"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale } from "next-intl";
import { AlertCircle, ExternalLink, RefreshCw, Star } from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { DashboardFilterDropdown, DashboardSearchInput } from "@/components/dashboard/ListToolbar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { fetchOwnerProperties, type OwnerPropertyOption } from "@/lib/owner-bookings";
import {
  computeReviewStats,
  fetchOwnerReviews,
  filterOwnerReviews,
  type OwnerReviewItem,
} from "@/lib/owner-reviews";
import { cn } from "@/lib/utils";

function StarRow({ rating }: { rating: number }) {
  const filled = Math.round(rating);
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} / 5`}>
      {[1, 2, 3, 4, 5].map((idx) => (
        <Star
          key={idx}
          className={cn(
            "size-3.5",
            idx <= filled ? "fill-[#C2633B] text-[#C2633B]" : "fill-transparent text-[#D6D3CE]"
          )}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

function ReviewsSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 lg:col-span-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-3 h-10 w-24" />
          <Skeleton className="mt-3 h-4 w-44" />
        </div>
        <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 lg:col-span-7 space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 space-y-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  );
}

export default function OwnerReviewsPage() {
  const locale = useLocale();
  const isEn = locale === "en";

  const [reviews, setReviews] = useState<OwnerReviewItem[]>([]);
  const [properties, setProperties] = useState<OwnerPropertyOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [propertyFilter, setPropertyFilter] = useState("all");
  const [ratingFilter, setRatingFilter] = useState("all");
  const [search, setSearch] = useState("");

  const loadAll = useCallback((signal?: AbortSignal) => {
    return Promise.all([
      fetchOwnerReviews(signal),
      fetchOwnerProperties(signal),
    ]);
  }, []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadAll()
      .then(([revList, propList]) => {
        setLoadError(false);
        setReviews(revList);
        setProperties(propList);
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal)
      .then(([revList, propList]) => {
        setLoadError(false);
        setReviews(revList);
        setProperties(propList);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [loadAll]);

  const scopedReviews = useMemo(
    () => filterOwnerReviews(reviews, propertyFilter, "all", ""),
    [reviews, propertyFilter]
  );
  const stats = useMemo(() => computeReviewStats(scopedReviews), [scopedReviews]);
  const filtered = useMemo(
    () => filterOwnerReviews(reviews, propertyFilter, ratingFilter, search),
    [reviews, propertyFilter, ratingFilter, search]
  );

  const propertyItems = useMemo(
    () => [
      { value: "all", label: isEn ? "All Properties" : "Semua Kos" },
      ...properties.map((p) => ({ value: p.id, label: p.name })),
    ],
    [properties, isEn]
  );

  const ratingFilterOptions = [
    { id: "all", label: isEn ? "All Ratings" : "Semua Rating", count: stats.total },
    ...stats.distribution.map((row) => ({
      id: String(row.stars),
      label: isEn ? `${row.stars} Stars` : `${row.stars} Bintang`,
      count: row.count,
    })),
  ];

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleDateString(isEn ? "en-GB" : "id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <DashboardShell role="owner">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-nk-text">
              {isEn ? "Reviews & Ratings" : "Ulasan & Rating"}
            </h1>
            <p className="mt-1 text-sm text-nk-text-muted">
              {isEn
                ? "Monitor resident feedback and rating distribution across your properties."
                : "Pantau penilaian penghuni dan sebaran bintang di setiap properti kos Anda."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw className={cn("size-3.5", isRefreshing && "animate-spin")} aria-hidden="true" />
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
              {isEn ? "Unable to load reviews." : "Gagal memuat data ulasan properti."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRefresh}>
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <ReviewsSkeleton />
        ) : (
          <>
            {/* Asymmetric rating summary + 5-star distribution */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="flex flex-col justify-between rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04)] lg:col-span-5">
                <div>
                  <p className="text-xs font-medium text-nk-text-muted">
                    {isEn ? "Overall Satisfaction" : "Rata-rata Rating Properti"}
                  </p>
                  <div className="mt-3 flex items-baseline gap-2.5">
                    <span className="text-4xl font-semibold tracking-tight text-nk-text tabular-nums">
                      {stats.averageRating > 0 ? stats.averageRating.toFixed(1) : "0.0"}
                    </span>
                    <span className="text-sm text-nk-text-muted tabular-nums">/ 5.0</span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <StarRow rating={stats.averageRating} />
                    <span className="text-xs text-nk-text-muted tabular-nums">
                      {isEn ? `${stats.total} verified review(s)` : `${stats.total} ulasan terverifikasi`}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#F1EFE9] pt-4 text-xs text-nk-text-muted">
                  <span>{isEn ? "5-star reviews" : "Ulasan bintang 5"}</span>
                  <span className="font-semibold text-nk-text tabular-nums">
                    {stats.fiveStarCount}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04)] lg:col-span-7">
                <p className="text-xs font-medium text-nk-text-muted">
                  {isEn ? "Rating Distribution (Click to Filter)" : "Sebaran Bintang (Klik untuk Filter)"}
                </p>
                <div className="mt-4 space-y-2.5">
                  {stats.distribution.map((row) => {
                    const selectedStar = ratingFilter === String(row.stars);
                    return (
                      <button
                        key={row.stars}
                        type="button"
                        onClick={() =>
                          setRatingFilter((prev) => (prev === String(row.stars) ? "all" : String(row.stars)))
                        }
                        aria-pressed={selectedStar}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg px-2 py-1 text-left transition-colors cursor-pointer",
                          selectedStar ? "bg-[#FDF8F6]" : "hover:bg-nk-warm/40"
                        )}
                      >
                        <span className="w-16 shrink-0 text-xs font-medium text-nk-text tabular-nums">
                          {isEn ? `${row.stars} star` : `${row.stars} bintang`}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F1EFE9]">
                          <div
                            className="h-full rounded-full bg-[#C2633B] transition-[width] duration-200"
                            style={{ width: `${row.percent}%` }}
                          />
                        </div>
                        <span className="w-16 shrink-0 text-right text-xs text-nk-text-muted tabular-nums">
                          {row.count} ({row.percent}%)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Reviews List */}
            <section className="overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
              <div className="flex flex-col gap-3 border-b border-[#F1EFE9] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-nk-text">
                    {isEn ? "Resident Reviews" : "Daftar Ulasan Penghuni"}
                  </h2>
                  <p className="mt-0.5 text-xs text-nk-text-muted tabular-nums">
                    {isEn
                      ? `Showing ${filtered.length} of ${reviews.length} reviews`
                      : `Menampilkan ${filtered.length} dari ${reviews.length} ulasan`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <DashboardSearchInput
                    value={search}
                    onChange={setSearch}
                    placeholder={isEn ? "Search comment or resident..." : "Cari isi ulasan atau nama penghuni..."}
                    className="w-full sm:w-64"
                  />
                  <div className="w-44">
                    <Select
                      value={propertyFilter}
                      onValueChange={(v) => setPropertyFilter(v ?? "all")}
                      items={propertyItems}
                    >
                      <SelectTrigger aria-label={isEn ? "Filter property" : "Filter properti"} className="h-9 bg-nk-surface text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {propertyItems.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <DashboardFilterDropdown
                    options={ratingFilterOptions}
                    value={ratingFilter}
                    onChange={setRatingFilter}
                    ariaLabel={isEn ? "Filter by rating" : "Filter rating bintang"}
                  />
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <div className="flex size-11 items-center justify-center rounded-full border border-[#E5E4DE] bg-[#FAF9F7] text-nk-text-muted">
                    <Star className="size-5" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-nk-text">
                    {search || propertyFilter !== "all" || ratingFilter !== "all"
                      ? isEn
                        ? "No reviews match your filters"
                        : "Tidak ada ulasan sesuai filter ini"
                      : isEn
                        ? "No resident reviews yet"
                        : "Belum ada ulasan dari penghuni"}
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-nk-text-muted">
                    {isEn
                      ? "Published reviews from tenants staying at your properties will appear here automatically."
                      : "Ulasan yang ditulis penghuni setelah tinggal di kos Anda akan otomatis ditampilkan di halaman ini."}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#F1EFE9]">
                  {filtered.map((rev) => {
                    const reviewerName = rev.author?.fullName || (isEn ? "Resident" : "Penghuni");
                    const initial = reviewerName.trim().charAt(0).toUpperCase();
                    return (
                      <article key={rev.id} className="flex flex-col gap-3 px-5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#F3DFD7] bg-[#FDF8F6] text-xs font-semibold text-nk-accent">
                              {initial}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-nk-text">{reviewerName}</p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-nk-text-muted">
                                <span className="tabular-nums">{formatDate(rev.createdAt)}</span>
                                {rev.property?.slug && (
                                  <>
                                    <span>·</span>
                                    <Link
                                      href={`/kost/${rev.property.slug}`}
                                      className="inline-flex items-center gap-1 font-medium text-nk-accent hover:underline"
                                    >
                                      {rev.property.name}
                                      <ExternalLink className="size-3" aria-hidden="true" />
                                    </Link>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <StarRow rating={rev.rating} />
                        </div>
                        <p className="max-w-2xl text-sm leading-relaxed text-nk-text">{rev.body}</p>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
